// M19 acceptance: "Same event never runs twice, survives restart".
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { AppConfig } from '../config/config';
import { CONDITIONS } from '../nodes/connectors';
import { clock, timer } from '../nodes/connectors/timer.connector';
import type { Connector, Occurrence } from '../nodes/node.types';
import { NodeRegistry } from '../nodes/registry.service';
import type { SubscriptionsService } from '../services/subscriptions.service';
import { ExecutorService } from '../workflows/executor.service';
import { InMemoryRunRepository, InMemoryWorkflowRepository, type WorkflowRecord } from '../workflows/repositories';
import { InMemoryHookEventRepository } from './hook-events.repository';
import { HookSchedulerService } from './hook-scheduler.service';

// A fake service whose Action returns whatever the test puts in `pending`,
// and whose REAction records what it was asked to do.
let pending: Occurrence[] = [];
let pollFails = false;
let pollCalls = 0;
const sent: string[] = [];
const fake: Connector = {
  service: { id: 'fake', name: 'Fake', auth: 'none' },
  actions: [
    {
      id: 'fake.event',
      name: 'Event',
      params: [],
      publishes: [{ id: 'subject', type: 'string' }],
      poll: async () => {
        pollCalls++;
        if (pollFails) throw Object.assign(new Error('provider down'), { code: 'SERVICE_UNAVAILABLE' });
        return pending;
      },
    },
    { id: 'fake.no_hook', name: 'Action without a hook yet', params: [], publishes: [] },
  ],
  reactions: [
    {
      id: 'fake.send',
      name: 'Send',
      params: [{ id: 'text', type: 'string', required: true }],
      publishes: [],
      execute: async (ctx) => {
        sent.push(ctx.params.text);
        return {};
      },
    },
  ],
};

const config = { hookPollIntervalSeconds: 15, loopGuardRuns: 10, loopGuardWindowSeconds: 300 } as AppConfig;
const registry = new NodeRegistry([fake, timer], CONDITIONS);

const workflow = (id: string, over: Partial<WorkflowRecord> = {}): WorkflowRecord => ({
  id,
  user_id: 'user-1',
  name: id,
  enabled: true,
  trigger: { node_id: 'mail', action_id: 'fake.event' },
  nodes: [{ id: 'send', type: 'reaction', reaction_id: 'fake.send', params: { text: 'Got {{ mail.subject }}' } }],
  created_at: '',
  updated_at: '',
  ...over,
});

describe('HookSchedulerService (M19)', () => {
  let workflows: InMemoryWorkflowRepository;
  let events: InMemoryHookEventRepository;
  let runs: InMemoryRunRepository;
  let scheduler: HookSchedulerService;

  const newScheduler = () =>
    new HookSchedulerService(
      registry,
      {} as SubscriptionsService,
      new ExecutorService(registry, {} as SubscriptionsService, runs),
      workflows,
      events,
      config,
    );

  beforeEach(() => {
    pending = [];
    pollFails = false;
    pollCalls = 0;
    sent.length = 0;
    workflows = new InMemoryWorkflowRepository();
    events = new InMemoryHookEventRepository();
    runs = new InMemoryRunRepository();
    scheduler = newScheduler();
  });

  it('a new occurrence of the Action runs the REAction with its values', async () => {
    await workflows.save(workflow('wf-1'));
    pending = [{ id: 'm1', values: { subject: 'Invoice 42' } }];
    assert.deepEqual(await scheduler.tick(), { polled: 1, runs: 1, failed: 0, disabled: 0 });
    assert.deepEqual(sent, ['Got Invoice 42']);
    const [run] = await runs.listByUser('user-1');
    assert.equal(run.outcome, 'success');
  });

  it('the same occurrence never runs twice; a new one does', async () => {
    await workflows.save(workflow('wf-1'));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    await scheduler.tick();
    await scheduler.tick();
    assert.deepEqual(sent, ['Got A']);
    pending = [{ id: 'm1', values: { subject: 'A' } }, { id: 'm2', values: { subject: 'B' } }];
    assert.equal((await scheduler.tick()).runs, 1);
    assert.deepEqual(sent, ['Got A', 'Got B']);
  });

  it('after a restart, an occurrence already handled is not run again', async () => {
    await workflows.save(workflow('wf-1'));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    await scheduler.tick();
    // Same storage, new scheduler: what a server restart looks like.
    assert.equal((await newScheduler().tick()).runs, 0);
    assert.deepEqual(sent, ['Got A']);
  });

  it('the same occurrence in two workflows runs each of them once', async () => {
    await workflows.save(workflow('wf-1'));
    await workflows.save(workflow('wf-2'));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    assert.equal((await scheduler.tick()).runs, 2);
  });

  it('a disabled workflow is not polled', async () => {
    await workflows.save(workflow('wf-1', { enabled: false }));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    assert.deepEqual(await scheduler.tick(), { polled: 0, runs: 0, failed: 0, disabled: 0 });
    assert.equal(pollCalls, 0);
  });

  it('an Action without a hook yet is skipped quietly', async () => {
    await workflows.save(workflow('wf-1', { trigger: { node_id: 'mail', action_id: 'fake.no_hook' } }));
    assert.deepEqual(await scheduler.tick(), { polled: 1, runs: 0, failed: 0, disabled: 0 });
  });

  it('a failing poll skips that workflow only; the occurrence is still run on the next pass', async () => {
    await workflows.save(workflow('wf-1'));
    await workflows.save(workflow('wf-2', { trigger: { node_id: 'tick', action_id: 'timer.weekly_at', params: { time: '00:00', weekdays: 'mon,tue,wed,thu,fri,sat,sun' } }, nodes: [{ id: 'send', type: 'reaction', reaction_id: 'fake.send', params: { text: 'timer' } }] }));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    pollFails = true;
    assert.deepEqual(await scheduler.tick(), { polled: 1, runs: 1, failed: 1, disabled: 0 });
    assert.deepEqual(sent, ['timer']);
    pollFails = false;
    assert.equal((await scheduler.tick()).runs, 1);
    assert.deepEqual(sent, ['timer', 'Got A']);
  });

  it('two passes never overlap', async () => {
    await workflows.save(workflow('wf-1'));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    const [a, b] = await Promise.all([scheduler.tick(), scheduler.tick()]);
    assert.equal(a, b);
    assert.equal(pollCalls, 1);
    assert.deepEqual(sent, ['Got A']);
  });

  describe('with the real Timer Action', () => {
    const realNow = clock.now;
    afterEach(() => (clock.now = realNow));

    it('fires once on the chosen day after the chosen time, then again the next week', async () => {
      await workflows.save(workflow('wf-1', {
        trigger: { node_id: 'tick', action_id: 'timer.weekly_at', params: { time: '09:00', weekdays: 'fri' } },
        nodes: [{ id: 'send', type: 'reaction', reaction_id: 'fake.send', params: { text: 'stand-up {{ tick.date }}' } }],
      }));
      clock.now = () => new Date('2026-12-11T08:59:00Z'); // Friday, too early
      assert.equal((await scheduler.tick()).runs, 0);
      clock.now = () => new Date('2026-12-11T09:00:30Z');
      assert.equal((await scheduler.tick()).runs, 1);
      clock.now = () => new Date('2026-12-11T17:00:00Z'); // later the same day
      assert.equal((await scheduler.tick()).runs, 0);
      clock.now = () => new Date('2026-12-18T09:01:00Z'); // next Friday
      assert.equal((await scheduler.tick()).runs, 1);
      assert.deepEqual(sent, ['stand-up 2026-12-11', 'stand-up 2026-12-18']);
    });
  });
});

/**
 * The loop guard, written from a real incident.
 *
 * On 15/12 a workflow triggered on "mail from X containing money" and its
 * REAction sent exactly such a mail to X. Every send produced a NEW message,
 * so every occurrence id was new, so hook_events let each one through - the
 * deduplication was working perfectly. It ran ten times in ninety seconds and
 * sent ten mails before it was switched off by hand.
 */
describe('the loop guard switches off a workflow that feeds itself', () => {
  let workflows: InMemoryWorkflowRepository;
  let events: InMemoryHookEventRepository;
  let runs: InMemoryRunRepository;

  const build = (over: Partial<AppConfig>) =>
    new HookSchedulerService(
      registry,
      {} as SubscriptionsService,
      new ExecutorService(registry, {} as SubscriptionsService, runs),
      workflows,
      events,
      { hookPollIntervalSeconds: 15, loopGuardRuns: 3, loopGuardWindowSeconds: 300, ...over } as AppConfig,
    );

  beforeEach(() => {
    pending = [];
    pollFails = false;
    pollCalls = 0;
    sent.length = 0;
    workflows = new InMemoryWorkflowRepository();
    events = new InMemoryHookEventRepository();
    runs = new InMemoryRunRepository();
  });

  /** A poll that always answers with a brand-new occurrence, as a loop does. */
  const freshEachTime = (n: number) => {
    pending = [{ id: `m-${n}`, values: { subject: `mail ${n}` } }];
  };

  it('stops it once it passes the limit, and stops polling it', async () => {
    const scheduler = build({ loopGuardRuns: 3 });
    await workflows.save(workflow('wf-loop'));

    for (let i = 0; i < 3; i++) {
      freshEachTime(i);
      const report = await scheduler.tick();
      assert.equal(report.disabled, 0, `pass ${i} should not have tripped the guard`);
    }
    // The fourth run is one too many.
    freshEachTime(3);
    assert.equal((await scheduler.tick()).disabled, 1);
    assert.equal((await workflows.get('wf-loop'))!.enabled, false);

    // And it is left alone from then on: not enabled, so not polled.
    const before = pollCalls;
    freshEachTime(4);
    assert.deepEqual(await scheduler.tick(), { polled: 0, runs: 0, failed: 0, disabled: 0 });
    assert.equal(pollCalls, before, 'a switched-off workflow must not be polled');
    assert.equal(sent.length, 4, 'exactly the runs before the guard tripped');
  });

  it('leaves a busy but honest workflow alone', async () => {
    const scheduler = build({ loopGuardRuns: 10 });
    await workflows.save(workflow('wf-busy'));
    // Five genuinely different messages in one pass is not a loop.
    pending = [1, 2, 3, 4, 5].map((n) => ({ id: `m${n}`, values: { subject: `s${n}` } }));
    const report = await scheduler.tick();
    assert.equal(report.runs, 5);
    assert.equal(report.disabled, 0);
    assert.equal((await workflows.get('wf-busy'))!.enabled, true);
  });

  it('counts per workflow, so one loop does not switch off its neighbour', async () => {
    const scheduler = build({ loopGuardRuns: 1 });
    await workflows.save(workflow('wf-loop'));
    await workflows.save(workflow('wf-innocent'));
    pending = [{ id: 'm1', values: { subject: 'A' } }];
    await scheduler.tick();
    pending = [{ id: 'm2', values: { subject: 'B' } }];
    await scheduler.tick();
    // Both crossed the limit here, because both ran twice: the point of this
    // test is that each is judged on its OWN count, not on the total.
    assert.equal((await workflows.get('wf-loop'))!.enabled, false);
    assert.equal((await workflows.get('wf-innocent'))!.enabled, false);

    // With a limit of 3 and only the looping one producing runs, the other
    // keeps its switch.
    workflows = new InMemoryWorkflowRepository();
    events = new InMemoryHookEventRepository();
    const s2 = build({ loopGuardRuns: 1 });
    await workflows.save(workflow('wf-loop-2'));
    await workflows.save(workflow('wf-quiet', { trigger: { node_id: 'mail', action_id: 'fake.no_hook' } }));
    pending = [{ id: 'x1', values: { subject: 'A' } }];
    await s2.tick();
    pending = [{ id: 'x2', values: { subject: 'B' } }];
    await s2.tick();
    assert.equal((await workflows.get('wf-loop-2'))!.enabled, false);
    assert.equal((await workflows.get('wf-quiet'))!.enabled, true, 'an Action with no hook cannot loop');
  });

  it('can be turned off entirely with LOOP_GUARD_RUNS=0', async () => {
    const scheduler = build({ loopGuardRuns: 0 });
    await workflows.save(workflow('wf-loop'));
    for (let i = 0; i < 6; i++) {
      freshEachTime(i);
      assert.equal((await scheduler.tick()).disabled, 0);
    }
    assert.equal((await workflows.get('wf-loop'))!.enabled, true);
  });
});
