// WorkflowRepository and RunRepository on PostgreSQL (M11):
// tables workflows + nodes, runs + run_nodes.
//
// The API's workflow (a trigger plus a nodes array) is stored as one row per
// node, the trigger included, in the order given (`position`). Each save runs
// in one transaction, and the links between nodes are checked at its end by
// deferred foreign keys: a half-saved workflow never exists.

import { Injectable } from '@nestjs/common';
import type { Node, TriggerNode } from '../workflows/workflow.dto';
import type {
  NodeRunRecord,
  RunRecord,
  RunRepository,
  WorkflowRecord,
  WorkflowRepository,
} from '../workflows/repositories';
import { Database, iso, type Queryable } from './database';

interface WorkflowRow {
  id: string;
  user_id: string;
  name: string;
  enabled: boolean;
  created_at: Date;
  updated_at: Date;
}
interface NodeRow {
  workflow_id: string;
  node_id: string;
  position: number;
  type: 'trigger' | 'condition' | 'reaction';
  component_id: string;
  params: Record<string, string>;
  next: string | null;
  on_true: string | null;
  on_false: string | null;
}

/** Rebuilds the API shape; absent fields are omitted, not null (api-contract §3). */
function toWorkflow(w: WorkflowRow, nodeRows: NodeRow[]): WorkflowRecord {
  const sorted = [...nodeRows].sort((a, b) => a.position - b.position);
  const t = sorted.find((n) => n.type === 'trigger');
  if (!t) throw new Error(`workflow ${w.id} has no trigger row`);
  const trigger: TriggerNode = { node_id: t.node_id, action_id: t.component_id, params: t.params };
  const nodes: Node[] = sorted
    .filter((n) => n.type !== 'trigger')
    .map((n) => ({
      id: n.node_id,
      type: n.type as 'reaction' | 'condition',
      ...(n.type === 'reaction' ? { reaction_id: n.component_id } : { expression: n.component_id }),
      params: n.params,
      ...(n.next ? { next: n.next } : {}),
      ...(n.on_true ? { on_true: n.on_true } : {}),
      ...(n.on_false ? { on_false: n.on_false } : {}),
    }));
  return {
    id: w.id,
    user_id: w.user_id,
    name: w.name,
    enabled: w.enabled,
    trigger,
    nodes,
    created_at: iso(w.created_at),
    updated_at: iso(w.updated_at),
  };
}

@Injectable()
export class PostgresWorkflowRepository implements WorkflowRepository {
  constructor(private readonly db: Database) {}

  private async withNodes(rows: WorkflowRow[]): Promise<WorkflowRecord[]> {
    if (rows.length === 0) return [];
    const { rows: nodes } = await this.db.query<NodeRow>(
      'SELECT * FROM nodes WHERE workflow_id = ANY($1::uuid[]) ORDER BY workflow_id, position',
      [rows.map((w) => w.id)],
    );
    return rows.map((w) => toWorkflow(w, nodes.filter((n) => n.workflow_id === w.id)));
  }

  async listByUser(userId: string) {
    const { rows } = await this.db.query<WorkflowRow>(
      'SELECT * FROM workflows WHERE user_id = $1 ORDER BY created_at, id',
      [userId],
    );
    return this.withNodes(rows);
  }

  async listEnabled() {
    const { rows } = await this.db.query<WorkflowRow>('SELECT * FROM workflows WHERE enabled ORDER BY created_at, id');
    return this.withNodes(rows);
  }

  async get(id: string) {
    const { rows } = await this.db.query<WorkflowRow>('SELECT * FROM workflows WHERE id = $1', [id]);
    return (await this.withNodes(rows))[0];
  }

  async save(wf: WorkflowRecord) {
    await this.db.transaction(async (tx) => {
      // The ownership of an existing workflow never changes through a save.
      const { rowCount } = await tx.query(
        `INSERT INTO workflows (id, user_id, name, enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name, enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at
         WHERE workflows.user_id = EXCLUDED.user_id`,
        [wf.id, wf.user_id, wf.name, wf.enabled, wf.created_at, wf.updated_at],
      );
      if (rowCount !== 1) throw new Error(`workflow ${wf.id} belongs to another user`);
      await tx.query('DELETE FROM nodes WHERE workflow_id = $1', [wf.id]);
      await insertNode(tx, wf.id, 0, {
        node_id: wf.trigger.node_id,
        type: 'trigger',
        component_id: wf.trigger.action_id,
        params: wf.trigger.params ?? {},
      });
      for (const [i, n] of wf.nodes.entries()) {
        await insertNode(tx, wf.id, i + 1, {
          node_id: n.id,
          type: n.type,
          component_id: (n.type === 'reaction' ? n.reaction_id : n.expression) ?? '',
          params: n.params ?? {},
          next: n.next,
          on_true: n.on_true,
          on_false: n.on_false,
        });
      }
    });
  }

  async delete(id: string) {
    // Nodes, runs and hook events go with it (ON DELETE CASCADE).
    await this.db.query('DELETE FROM workflows WHERE id = $1', [id]);
  }
}

async function insertNode(
  tx: Queryable,
  workflowId: string,
  position: number,
  n: { node_id: string; type: string; component_id: string; params: Record<string, string>; next?: string; on_true?: string; on_false?: string },
) {
  await tx.query(
    `INSERT INTO nodes (workflow_id, node_id, position, type, component_id, params, next, on_true, on_false)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [workflowId, n.node_id, position, n.type, n.component_id, JSON.stringify(n.params), n.next ?? null, n.on_true ?? null, n.on_false ?? null],
  );
}

interface RunRow {
  id: string;
  workflow_id: string;
  user_id: string;
  outcome: RunRecord['outcome'];
  started_at: Date;
  finished_at: Date | null;
}
interface RunNodeRow {
  run_id: string;
  node_id: string;
  position: number;
  outcome: NodeRunRecord['outcome'];
  error_code: string | null;
  attempts: number;
}

@Injectable()
export class PostgresRunRepository implements RunRepository {
  constructor(private readonly db: Database) {}

  private async withNodes(rows: RunRow[]): Promise<RunRecord[]> {
    if (rows.length === 0) return [];
    const { rows: nodes } = await this.db.query<RunNodeRow>(
      'SELECT * FROM run_nodes WHERE run_id = ANY($1::uuid[]) ORDER BY run_id, position',
      [rows.map((r) => r.id)],
    );
    return rows.map((r) => ({
      id: r.id,
      workflow_id: r.workflow_id,
      user_id: r.user_id,
      started_at: iso(r.started_at),
      finished_at: r.finished_at ? iso(r.finished_at) : null,
      outcome: r.outcome,
      nodes: nodes
        .filter((n) => n.run_id === r.id)
        .map((n) => ({
          node_id: n.node_id,
          outcome: n.outcome,
          ...(n.error_code ? { error_code: n.error_code } : {}),
          attempts: n.attempts,
        })),
    }));
  }

  /** Called when the run starts and again when it ends: an upsert. */
  async save(run: RunRecord) {
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO runs (id, workflow_id, user_id, outcome, started_at, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET outcome = EXCLUDED.outcome, finished_at = EXCLUDED.finished_at`,
        [run.id, run.workflow_id, run.user_id, run.outcome, run.started_at, run.finished_at],
      );
      await tx.query('DELETE FROM run_nodes WHERE run_id = $1', [run.id]);
      for (const [i, n] of run.nodes.entries()) {
        await tx.query(
          `INSERT INTO run_nodes (run_id, node_id, position, outcome, error_code, attempts)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [run.id, n.node_id, i, n.outcome, n.error_code ?? null, n.attempts],
        );
      }
    });
  }

  /** Newest first (api-contract §8.4). */
  async listByUser(userId: string, workflowId?: string) {
    const { rows } = await this.db.query<RunRow>(
      `SELECT * FROM runs WHERE user_id = $1 AND ($2::uuid IS NULL OR workflow_id = $2)
       ORDER BY started_at DESC, id DESC`,
      [userId, workflowId ?? null],
    );
    return this.withNodes(rows);
  }

  async lastFor(workflowId: string) {
    const { rows } = await this.db.query<RunRow>(
      'SELECT * FROM runs WHERE workflow_id = $1 ORDER BY started_at DESC, id DESC LIMIT 1',
      [workflowId],
    );
    return (await this.withNodes(rows))[0];
  }

  async deleteForWorkflow(workflowId: string) {
    await this.db.query('DELETE FROM runs WHERE workflow_id = $1', [workflowId]);
  }
}
