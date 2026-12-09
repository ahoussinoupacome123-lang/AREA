// Storage interfaces for workflows and runs, with the in-memory stop-gap that
// lives until Alexis's PostgreSQL repositories (M10/M11) replace it in
// WorkflowsModule. Handlers never see SQL or Maps: only these interfaces.

import { Injectable } from '@nestjs/common';
import type { Node, TriggerNode } from './workflow.dto';

export interface WorkflowRecord {
  id: string;
  user_id: string;
  name: string;
  enabled: boolean;
  trigger: TriggerNode;
  nodes: Node[];
  created_at: string;
  updated_at: string;
}

export interface NodeRunRecord {
  node_id: string;
  outcome: 'success' | 'failed' | 'skipped';
  error_code?: string;
  attempts: number;
}

export interface RunRecord {
  id: string;
  workflow_id: string;
  user_id: string;
  started_at: string;
  finished_at: string | null;
  outcome: 'success' | 'failed' | 'rejected' | 'running';
  nodes: NodeRunRecord[];
}

export interface WorkflowRepository {
  /** The user's workflows, oldest first (stable order for cursors). */
  listByUser(userId: string): Promise<WorkflowRecord[]>;
  /** Every enabled workflow, for the hook scheduler (M19). */
  listEnabled(): Promise<WorkflowRecord[]>;
  get(id: string): Promise<WorkflowRecord | undefined>;
  save(wf: WorkflowRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface RunRepository {
  save(run: RunRecord): Promise<void>;
  /** Newest first. */
  listByUser(userId: string, workflowId?: string): Promise<RunRecord[]>;
  lastFor(workflowId: string): Promise<RunRecord | undefined>;
  deleteForWorkflow(workflowId: string): Promise<void>;
}

export const WORKFLOW_REPOSITORY = Symbol('WORKFLOW_REPOSITORY');
export const RUN_REPOSITORY = Symbol('RUN_REPOSITORY');

const clone = <T>(x: T): T => structuredClone(x);

@Injectable()
export class InMemoryWorkflowRepository implements WorkflowRepository {
  private readonly rows = new Map<string, WorkflowRecord>();

  async listByUser(userId: string) {
    return [...this.rows.values()].filter((w) => w.user_id === userId).map(clone);
  }
  async listEnabled() {
    return [...this.rows.values()].filter((w) => w.enabled).map(clone);
  }
  async get(id: string) {
    const w = this.rows.get(id);
    return w && clone(w);
  }
  async save(wf: WorkflowRecord) {
    this.rows.set(wf.id, clone(wf));
  }
  async delete(id: string) {
    this.rows.delete(id);
  }
}

@Injectable()
export class InMemoryRunRepository implements RunRepository {
  private rows: RunRecord[] = [];

  async save(run: RunRecord) {
    this.rows = [clone(run), ...this.rows.filter((r) => r.id !== run.id)];
  }
  async listByUser(userId: string, workflowId?: string) {
    return this.rows
      .filter((r) => r.user_id === userId && (!workflowId || r.workflow_id === workflowId))
      .map(clone);
  }
  async lastFor(workflowId: string) {
    const r = this.rows.find((x) => x.workflow_id === workflowId);
    return r && clone(r);
  }
  async deleteForWorkflow(workflowId: string) {
    this.rows = this.rows.filter((r) => r.workflow_id !== workflowId);
  }
}
