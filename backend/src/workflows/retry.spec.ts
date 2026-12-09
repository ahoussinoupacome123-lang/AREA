// M27 acceptance: "provoked failure retried then succeeds".
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NodeRegistry } from '../nodes/registry.service';
import { CONDITIONS } from '../nodes/connectors';
import { NodeNotImplementedError, type Connector } from '../nodes/node.types';
import { ErrorCode } from '../common/errors';
import { ProviderError } from '../nodes/connectors/provider-call';
import type { SubscriptionsService } from '../services/subscriptions.service';
import { ExecutorService } from './executor.service';
import { InMemoryRunRepository, type WorkflowRecord } from './repositories';
import { DEFAULT_RETRY, isRetryable, type RetryPolicy } from './retry';

/** Records what we waited for instead of waiting. */
const waits: number[] = [];
const fast: RetryPolicy = { ...DEFAULT_RETRY, sleep: async (ms) => void waits.push(ms) };

let calls = 0;
const flaky: Connector = {
  service: { id: 'flaky', name: 'Flaky', auth: 'none' },
  actions: [{ id: 'flaky.event', name: 'Event', params: [], publishes: [] }],
  reactions: [
    {
      // Fails twice with a rate limit, then succeeds: the provoked failure.
      id: 'flaky.twice',
      name: 'Fails twice',
      params: [],
      publishes: [{ id: 'ok', type: 'string' }],
      execute: async () => {
        if (++calls < 3) throw new ProviderError(ErrorCode.RATE_LIMITED, true, 'slow down', 429);
        return { ok: 'yes' };
      },
    },
    {
      id: 'flaky.always',
      name: 'Always rate-limited',
      params: [],
      publishes: [],
      execute: async () => {
        calls++;
        throw new ProviderError(ErrorCode.RATE_LIMITED, true, 'slow down', 429);
      },
    },
    {
      id: 'flaky.permanent',
      name: 'Permanently broken',
      params: [],
      publishes: [],
      execute: async () => {
        calls++;
        throw new ProviderError(ErrorCode.VALIDATION_FAILED, false, 'no such channel', 404);
      },
    },
    {
      id: 'flaky.unwritten',
      name: 'Not implemented',
      params: [],
      publishes: [],
      execute: async () => {
        calls++;
        throw new NodeNotImplementedError('flaky.unwritten');
      },
    },
  ],
};

const wf = (reactionId: string): WorkflowRecord => ({
  id: 'wf-1',
  user_id: 'user-1',
  name: 'w',
  enabled: true,
  trigger: { node_id: 'trigger', action_id: 'flaky.event' },
  nodes: [{ id: 'step', type: 'reaction', reaction_id: reactionId, params: {} }],
  created_at: '',
  updated_at: '',
});

describe('ENG-RETRY', () => {
  const registry = new NodeRegistry([flaky], CONDITIONS);
  const run = (reactionId: string) => {
    calls = 0;
    waits.length = 0;
    return new ExecutorService(registry, {} as SubscriptionsService, new InMemoryRunRepository(), fast).run(
      wf(reactionId),
      {},
    );
  };

  it('retries a rate-limited node and succeeds, recording the attempts', async () => {
    const r = await run('flaky.twice');
    assert.equal(r.outcome, 'success');
    assert.deepEqual(r.nodes, [{ node_id: 'step', outcome: 'success', attempts: 3 }]);
    assert.equal(calls, 3);
  });

  it('waits longer between each attempt', async () => {
    await run('flaky.twice');
    assert.deepEqual(waits, [1000, 2000]);
  });

  it('gives up after the last attempt and records the failure', async () => {
    const r = await run('flaky.always');
    assert.equal(r.outcome, 'failed');
    assert.deepEqual(r.nodes, [
      { node_id: 'step', outcome: 'failed', error_code: 'RATE_LIMITED', attempts: 3 },
    ]);
    assert.equal(calls, 3, 'exactly RetryPolicy.attempts calls, never more');
  });

  it('does not retry a request the provider rejected', async () => {
    const r = await run('flaky.permanent');
    assert.equal(r.outcome, 'failed');
    assert.deepEqual(r.nodes, [
      { node_id: 'step', outcome: 'failed', error_code: 'VALIDATION_FAILED', attempts: 1 },
    ]);
    assert.equal(calls, 1, 'retrying a rejected request would only burn the rate limit');
    assert.deepEqual(waits, []);
  });

  it('does not retry a node that is not implemented', async () => {
    const r = await run('flaky.unwritten');
    assert.deepEqual(r.nodes, [
      { node_id: 'step', outcome: 'failed', error_code: 'NOT_IMPLEMENTED', attempts: 1 },
    ]);
    assert.equal(calls, 1);
  });

  it('records one run, not one per attempt', async () => {
    const runs = new InMemoryRunRepository();
    calls = 0;
    await new ExecutorService(registry, {} as SubscriptionsService, runs, fast).run(wf('flaky.twice'), {});
    assert.equal((await runs.listByUser('user-1')).length, 1, 'a retry must not look like a new event');
  });

  it('treats a revoked grant as permanent, not transient', () => {
    assert.equal(isRetryable(new ProviderError(ErrorCode.SERVICE_NOT_CONNECTED, false, 'revoked', 401)), false);
    assert.equal(isRetryable(new ProviderError(ErrorCode.INTERNAL, true, 'bad gateway', 502)), true);
    assert.equal(isRetryable(new Error('a bug in our own code')), false);
  });
});
