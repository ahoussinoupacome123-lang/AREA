// M18 — the executor. Given a workflow and the values its trigger published,
// it walks the chain from nodes[0], substitutes `{{ }}` references as plain
// data, runs each node and records the run.
//
// Failure model (contract section 7, decided):
//  - a reference with no value fails the node with RUN_MISSING_VALUE, and the
//    run stops there with outcome `failed`; later nodes are not executed;
//  - a node that throws fails the same way, with its error code;
//  - an empty condition branch ends the run with outcome `success`.
// Retries (ENG-RETRY, M27): `runNode` attempts a node up to RetryPolicy.attempts
// times when, and only when, the failure is one that repeating could fix. The
// policy itself lives in retry.ts. Only the node is repeated - never the run,
// never the detection - so a retry cannot become a second run.

import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NodeRegistry } from '../nodes/registry.service';
import type { NodeContext } from '../nodes/node.types';
import { SubscriptionsService } from '../services/subscriptions.service';
import { substitute } from './references';
import { DEFAULT_RETRY, RETRY_POLICY, isRetryable, type RetryPolicy } from './retry';
import {
  RUN_REPOSITORY,
  type NodeRunRecord,
  type RunRecord,
  type RunRepository,
  type WorkflowRecord,
} from './repositories';
import type { Node } from './workflow.dto';

@Injectable()
export class ExecutorService {
  private readonly logger = new Logger('Executor');

  constructor(
    private readonly registry: NodeRegistry,
    private readonly subscriptions: SubscriptionsService,
    @Inject(RUN_REPOSITORY) private readonly runs: RunRepository,
    /**
     * Overridden in tests, so the suite does not actually wait seconds.
     * `@Optional` because the container has nothing to inject here: the
     * default is the policy we ship.
     */
    @Optional() @Inject(RETRY_POLICY) private readonly retry: RetryPolicy = DEFAULT_RETRY,
  ) {}

  /** Called by the hook scheduler (M19) for each new Action occurrence. */
  async run(wf: WorkflowRecord, triggerValues: Record<string, string>): Promise<RunRecord> {
    const run: RunRecord = {
      id: randomUUID(),
      workflow_id: wf.id,
      user_id: wf.user_id,
      started_at: new Date().toISOString(),
      finished_at: null,
      outcome: 'running',
      nodes: [],
    };
    await this.runs.save(run);

    // Every value published so far, by node id. The trigger's come first.
    const values = new Map<string, Record<string, string>>([[wf.trigger.node_id, { ...triggerValues }]]);
    const byId = new Map(wf.nodes.map((n) => [n.id, n]));

    let current: Node | undefined = wf.nodes[0];
    run.outcome = 'success';
    while (current) {
      const result = await this.runNode(wf, current, values);
      run.nodes.push(result.record);
      if (result.record.outcome === 'failed') {
        run.outcome = 'failed';
        break;
      }
      current = result.next ? byId.get(result.next) : undefined;
    }

    run.finished_at = new Date().toISOString();
    await this.runs.save(run);
    this.logger.log(`run ${run.id} of workflow ${wf.id}: ${run.outcome}`);
    return run;
  }

  /**
   * Runs one node, retrying it while the failure is one a repeat could fix.
   *
   * The loop is here rather than inside each connector so that every node type
   * gets the same guarantee, including the ones written after today, and so
   * that `attempts` is recorded in exactly one place.
   */
  private async runNode(
    wf: WorkflowRecord,
    node: Node,
    values: Map<string, Record<string, string>>,
  ): Promise<{ record: NodeRunRecord; next?: string }> {
    const record: NodeRunRecord = { node_id: node.id, outcome: 'success', attempts: 0 };
    for (;;) {
      record.attempts++;
      const result = await this.attemptNode(wf, node, values, record);
      if (result) return result;
      // A retry waits, then repeats the same node in the same run. The values
      // published by earlier nodes are untouched, so the retried attempt sees
      // exactly what the failed one saw.
      await this.retry.sleep(this.retry.delayMs(record.attempts));
    }
  }

  /** One attempt. Returns undefined when the caller should try again. */
  private async attemptNode(
    wf: WorkflowRecord,
    node: Node,
    values: Map<string, Record<string, string>>,
    record: NodeRunRecord,
  ): Promise<{ record: NodeRunRecord; next?: string } | undefined> {
    try {
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(node.params ?? {})) params[k] = substitute(v, values);

      if (node.type === 'condition') {
        const cond = this.registry.condition(node.expression!);
        if (!cond) throw Object.assign(new Error(`unknown expression ${node.expression}`), { code: 'INTERNAL' });
        const taken = cond.evaluate(params);
        values.set(node.id, {});
        return { record, next: taken ? node.on_true : node.on_false };
      }

      const reaction = this.registry.reaction(node.reaction_id!);
      if (!reaction) throw Object.assign(new Error(`unknown reaction ${node.reaction_id}`), { code: 'INTERNAL' });
      const ctx: NodeContext = {
        userId: wf.user_id,
        workflowId: wf.id,
        nodeId: node.id,
        params,
        accessToken: () => this.subscriptions.accessToken(wf.user_id, reaction.serviceId),
      };
      values.set(node.id, await reaction.execute(ctx));
      return { record, next: node.next };
    } catch (e) {
      if (record.attempts < this.retry.attempts && isRetryable(e)) {
        this.logger.warn(
          `node ${node.id} of workflow ${wf.id} failed (${errorCode(e)}), ` +
            `attempt ${record.attempts} of ${this.retry.attempts}`,
        );
        return undefined;
      }
      record.outcome = 'failed';
      record.error_code = errorCode(e);
      if (record.error_code === 'INTERNAL') this.logger.error(e instanceof Error ? e.stack : String(e));
      return { record };
    }
  }
}

function errorCode(e: unknown): string {
  if (typeof e === 'object' && e !== null) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Z][A-Z0-9_]*$/.test(code)) return code;
    const inner = (e as { getResponse?: () => unknown }).getResponse?.();
    const apiCode = (inner as { error?: { code?: string } } | undefined)?.error?.code;
    if (apiCode) return apiCode;
  }
  return 'INTERNAL';
}
