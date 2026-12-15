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
  /** Workflows switched off this pass because they were feeding themselves. */
  disabled: number;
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

  /**
   * When each workflow's recent runs were started, for the loop guard. In
   * memory on purpose: it only has to be fast enough to catch a runaway inside
   * one window, and the ACTION it takes - switching the workflow off - is
   * persisted. After a restart the count rebuilds and a loop still running is
   * caught again within one window.
   */
  private readonly recentRuns = new Map<string, number[]>();

  private async passOnce(): Promise<PassReport> {
    const report: PassReport = { polled: 0, runs: 0, failed: 0, disabled: 0 };
    let enabled: WorkflowRecord[];
    try {
      enabled = await this.workflows.listEnabled();
    } catch (e) {
      this.logger.error(`Cannot list the enabled workflows: ${(e as Error).message}`);
      return report;
    }
    for (const wf of enabled) {
      try {
        const started = await this.pollWorkflow(wf);
        report.runs += started;
        report.polled++;
        if (started > 0 && (await this.guardAgainstLoop(wf, started))) report.disabled++;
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

  /**
   * Switches off a workflow that is feeding itself.
   *
   * A workflow can be its own trigger: "when mail arrives from X about Y"
   * whose REAction sends exactly such a mail. Every send produces a new
   * message, so the occurrence id is new, so hook_events correctly lets it
   * through - the deduplication is working perfectly and the loop still runs
   * for ever. Nothing in the data tells that apart from a genuinely busy
   * mailbox, so the only honest signal is the rate.
   *
   * It switches the workflow OFF rather than quietly declining to poll it: a
   * workflow that reads "On" and is never polled is a lie told by the
   * interface, and the person needs to know their automation was stopped. The
   * reason goes to the log at error level, because a workflow has no field to
   * carry one - worth adding after the MVP.
   */
  private async guardAgainstLoop(wf: WorkflowRecord, started: number): Promise<boolean> {
    const limit = this.config.loopGuardRuns;
    // A missing or malformed limit means NO guard, never a guard that fires on
    // everything: the failure mode of this code is switching off someone's
    // working automation, so it errs towards doing nothing.
    if (!Number.isFinite(limit) || limit <= 0) return false;

    const windowMs = this.config.loopGuardWindowSeconds * 1000;
    const now = Date.now();
    const times = (this.recentRuns.get(wf.id) ?? []).filter((t) => now - t < windowMs);
    for (let i = 0; i < started; i++) times.push(now);
    this.recentRuns.set(wf.id, times);
    if (times.length <= limit) return false;

    this.recentRuns.delete(wf.id);
    try {
      await this.workflows.save({ ...wf, enabled: false });
    } catch (e) {
      // Could not switch it off: say so, and let the next pass try again,
      // rather than reporting a protection that did not happen.
      this.logger.error(`workflow ${wf.id} is looping and could NOT be switched off: ${(e as Error).message}`);
      return false;
    }
    this.logger.error(
      `workflow ${wf.id} (${wf.trigger.action_id}) started ${times.length} runs in under ` +
        `${this.config.loopGuardWindowSeconds}s and has been switched off. Its own REActions are ` +
        'almost certainly producing what its trigger matches.',
    );
    return true;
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
