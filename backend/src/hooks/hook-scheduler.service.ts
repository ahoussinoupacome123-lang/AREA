// M19 — the hook scheduler. Owner: Alexis.
//
// What makes an Action start a run with no client open. Every
// HOOK_POLL_INTERVAL_SECONDS, for each enabled workflow:
//
//   1. ask the trigger's Action for its occurrences (`poll`, written by each
//      connector: ENG-EXT);
//   2. keep the ones this workflow has never seen (`hook_events`);
//   3. hand each new one to the executor, which runs the nodes.
//
// Guarantees:
//  - an occurrence triggers at most one run (contract §8.3): it is recorded
//    BEFORE the run starts, and the record survives restarts. If the server
//    dies between the two, that occurrence is lost rather than run twice;
//  - one failing workflow (provider down, service not connected) is logged
//    and skipped; the others are still polled;
//  - two passes never overlap: a slow pass makes the next one wait, it does
//    not start a second poll of the same workflows.

import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/config';
import type { NodeContext } from '../nodes/node.types';
import { NodeRegistry } from '../nodes/registry.service';
import { SubscriptionsService } from '../services/subscriptions.service';
import { ExecutorService } from '../workflows/executor.service';
import { WORKFLOW_REPOSITORY, type WorkflowRecord, type WorkflowRepository } from '../workflows/repositories';
import { HOOK_EVENT_REPOSITORY, type HookEventRepository } from './hook-events.repository';

export interface PassReport {
  /** Enabled workflows whose Action was asked. */
  polled: number;
  /** Runs started during the pass. */
  runs: number;
  /** Workflows skipped because their poll or run threw. */
  failed: number;
}

@Injectable()
export class HookSchedulerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Hooks');
  private timer?: NodeJS.Timeout;
  private pass?: Promise<PassReport>;

  constructor(
    private readonly registry: NodeRegistry,
    private readonly subscriptions: SubscriptionsService,
    private readonly executor: ExecutorService,
    @Inject(WORKFLOW_REPOSITORY) private readonly workflows: WorkflowRepository,
    @Inject(HOOK_EVENT_REPOSITORY) private readonly events: HookEventRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    const seconds = this.config.hookPollIntervalSeconds;
    this.timer = setInterval(() => void this.tick(), seconds * 1000);
    // Never the reason the process stays alive (tests, shutdown).
    this.timer.unref();
    this.logger.log(`Polling every enabled workflow every ${seconds}s`);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.pass; // let a run in progress finish and be recorded
  }

  /**
   * One pass over every enabled workflow. Public so tests do not wait for the
   * interval. A call while a pass is running returns that pass instead of
   * starting another.
   */
  tick(): Promise<PassReport> {
    this.pass ??= this.passOnce().finally(() => (this.pass = undefined));
    return this.pass;
  }

  private async passOnce(): Promise<PassReport> {
    const report: PassReport = { polled: 0, runs: 0, failed: 0 };
    let enabled: WorkflowRecord[];
    try {
      enabled = await this.workflows.listEnabled();
    } catch (e) {
      this.logger.error(`Cannot list the enabled workflows: ${(e as Error).message}`);
      return report;
    }
    for (const wf of enabled) {
      try {
        report.runs += await this.pollWorkflow(wf);
        report.polled++;
      } catch (e) {
        report.failed++;
        // The code only: never the error message, which could quote a
        // provider's answer, and never a token.
        const code = (e as { code?: string }).code ?? 'INTERNAL';
        this.logger.warn(`workflow ${wf.id} (${wf.trigger.action_id}) skipped this pass: ${code}`);
      }
    }
    return report;
  }

  /** Returns how many runs this workflow started. */
  private async pollWorkflow(wf: WorkflowRecord): Promise<number> {
    const action = this.registry.action(wf.trigger.action_id);
    // An Action whose hook is not written yet cannot fire: nothing to do.
    if (!action?.poll) return 0;

    const ctx: NodeContext = {
      userId: wf.user_id,
      workflowId: wf.id,
      nodeId: wf.trigger.node_id,
      params: { ...(wf.trigger.params ?? {}) },
      accessToken: () => this.subscriptions.accessToken(wf.user_id, action.serviceId),
    };
    let runs = 0;
    for (const occurrence of await action.poll(ctx)) {
      if (!(await this.events.record(wf.id, occurrence.id))) continue;
      this.logger.log(`workflow ${wf.id}: new ${action.id} occurrence ${occurrence.id}, starting a run`);
      await this.executor.run(wf, occurrence.values);
      runs++;
    }
    return runs;
  }
}
