// M18 acceptance: "unit tests on success and missing value".
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { NodeRegistry } from '../nodes/registry.service';
import { CONDITIONS } from '../nodes/connectors';
import { NodeNotImplementedError, type Connector } from '../nodes/node.types';
import type { SubscriptionsService } from '../services/subscriptions.service';
import { ExecutorService } from './executor.service';
import { InMemoryRunRepository, type WorkflowRecord } from './repositories';

const sent: Record<string, string>[] = [];
const test: Connector = {
  service: { id: 'test', name: 'Test', auth: 'none' },
  actions: [{ id: 'test.event', name: 'Event', params: [], publishes: [{ id: 'subject', type: 'string' }] }],
  reactions: [
    {
      id: 'test.store',
      name: 'Store',
      params: [{ id: 'name', type: 'string', required: true }],
      publishes: [{ id: 'url', type: 'string' }],
      execute: async (ctx) => ({ url: `https://files/${ctx.params.name}` }),
    },
    {
      id: 'test.send',
      name: 'Send',
      params: [{ id: 'text', type: 'string', required: true }],
      publishes: [],
      execute: async (ctx) => {
        sent.push(ctx.params);
        return {};
      },
    },
    {
      id: 'test.broken',
      name: 'Broken',
      params: [],
      publishes: [],
      execute: async () => {
        throw new NodeNotImplementedError('test.broken');
      },
    },
  ],
};

const wf = (nodes: WorkflowRecord['nodes']): WorkflowRecord => ({
  id: 'wf-1',
  user_id: 'user-1',
  name: 'w',
  enabled: true,
  trigger: { node_id: 'trigger', action_id: 'test.event' },
  nodes,
  created_at: '',
  updated_at: '',
});

describe('ExecutorService', () => {
  const registry = new NodeRegistry([test], CONDITIONS);
  let runs: InMemoryRunRepository;
  let executor: ExecutorService;

  beforeEach(() => {
    sent.length = 0;
    runs = new InMemoryRunRepository();
    executor = new ExecutorService(registry, {} as SubscriptionsService, runs);
  });

  const chain = wf([
    {
      id: 'cond',
      type: 'condition',
      expression: 'text.contains',
      params: { value: '{{ trigger.subject }}', needle: 'invoice' },
      on_true: 'store',
    },
    { id: 'store', type: 'reaction', reaction_id: 'test.store', params: { name: 'inv.pdf' }, next: 'send' },
    { id: 'send', type: 'reaction', reaction_id: 'test.send', params: { text: 'Saved {{ store.url }} ({{ trigger.subject }})' } },
  ]);

  it('walks the chain and passes published values as data', async () => {
    const run = await executor.run(chain, { subject: 'Your INVOICE' });
    assert.equal(run.outcome, 'success');
    assert.deepEqual(
      run.nodes.map((n) => [n.node_id, n.outcome]),
      [
        ['cond', 'success'],
        ['store', 'success'],
        ['send', 'success'],
      ],
    );
    assert.deepEqual(sent, [{ text: 'Saved https://files/inv.pdf (Your INVOICE)' }]);
    assert.equal((await runs.listByUser('user-1'))[0].id, run.id);
  });

  it('ends with success on an empty condition branch', async () => {
    const run = await executor.run(chain, { subject: 'Hello' });
    assert.equal(run.outcome, 'success');
    assert.deepEqual(run.nodes.map((n) => n.node_id), ['cond']);
    assert.deepEqual(sent, []);
  });

  it('fails the node and stops the run when a value is missing (RUN_MISSING_VALUE)', async () => {
    const run = await executor.run(chain, {}); // the trigger published no subject
    assert.equal(run.outcome, 'failed');
    assert.deepEqual(run.nodes, [{ node_id: 'cond', outcome: 'failed', error_code: 'RUN_MISSING_VALUE', attempts: 1 }]);
    assert.deepEqual(sent, []);
  });

  it('never evaluates a value: code in data stays text', async () => {
    const run = await executor.run(
      wf([{ id: 'send', type: 'reaction', reaction_id: 'test.send', params: { text: '{{ trigger.subject }}' } }]),
      { subject: '${process.exit(1)} {{ trigger.subject }}' },
    );
    assert.equal(run.outcome, 'success');
    // Substitution is single-pass: a reference inside a value is not expanded again.
    assert.deepEqual(sent, [{ text: '${process.exit(1)} {{ trigger.subject }}' }]);
  });

  it('records the error code of a node that throws, and stops', async () => {
    const run = await executor.run(
      wf([
        { id: 'broken', type: 'reaction', reaction_id: 'test.broken', next: 'send' },
        { id: 'send', type: 'reaction', reaction_id: 'test.send', params: { text: 'x' } },
      ]),
      {},
    );
    assert.equal(run.outcome, 'failed');
    assert.deepEqual(run.nodes, [{ node_id: 'broken', outcome: 'failed', error_code: 'NOT_IMPLEMENTED', attempts: 1 }]);
    assert.deepEqual(sent, []);
  });
});
