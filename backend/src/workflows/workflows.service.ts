import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApiError, ErrorCode } from '../common/errors';
import { NodeRegistry } from '../nodes/registry.service';
import { SubscriptionsService } from '../services/subscriptions.service';
import {
  RUN_REPOSITORY,
  WORKFLOW_REPOSITORY,
  type RunRecord,
  type RunRepository,
  type WorkflowRecord,
  type WorkflowRepository,
} from './repositories';
import type { Run, Workflow, WorkflowInput } from './workflow.dto';
import { WorkflowValidator } from './workflow.validator';

@Injectable()
export class WorkflowsService {
  constructor(
    @Inject(WORKFLOW_REPOSITORY) private readonly workflows: WorkflowRepository,
    @Inject(RUN_REPOSITORY) private readonly runs: RunRepository,
    private readonly validator: WorkflowValidator,
    private readonly registry: NodeRegistry,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async list(userId: string): Promise<Workflow[]> {
    return Promise.all((await this.workflows.listByUser(userId)).map((w) => this.view(w)));
  }

  async get(userId: string, id: string): Promise<Workflow> {
    return this.view(await this.owned(userId, id));
  }

  validate(input: WorkflowInput): void {
    this.validator.validate(input);
  }

  async create(userId: string, input: WorkflowInput): Promise<Workflow> {
    this.validator.validate(input);
    const now = new Date().toISOString();
    const record: WorkflowRecord = {
      id: randomUUID(),
      user_id: userId,
      name: input.name,
      enabled: false,
      trigger: input.trigger,
      nodes: input.nodes,
      created_at: now,
      updated_at: now,
    };
    if (input.enabled) await this.assertServicesConnected(record);
    record.enabled = !!input.enabled;
    await this.workflows.save(record);
    return this.view(record);
  }

  async replace(userId: string, id: string, input: WorkflowInput): Promise<Workflow> {
    const existing = await this.owned(userId, id);
    this.validator.validate(input);
    const record: WorkflowRecord = {
      ...existing,
      name: input.name,
      trigger: input.trigger,
      nodes: input.nodes,
      enabled: input.enabled ?? existing.enabled,
      updated_at: new Date().toISOString(),
    };
    if (record.enabled) await this.assertServicesConnected(record);
    await this.workflows.save(record);
    return this.view(record);
  }

  async setEnabled(userId: string, id: string, enabled: boolean): Promise<Workflow> {
    const record = await this.owned(userId, id);
    if (enabled) await this.assertServicesConnected(record);
    record.enabled = enabled;
    record.updated_at = new Date().toISOString();
    await this.workflows.save(record);
    return this.view(record);
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.owned(userId, id);
    await this.workflows.delete(id);
    await this.runs.deleteForWorkflow(id);
  }

  async listRuns(userId: string, workflowId?: string): Promise<Run[]> {
    if (workflowId) await this.owned(userId, workflowId);
    return (await this.runs.listByUser(userId, workflowId)).map(toRun);
  }

  /** Another user's workflow answers exactly like a missing one. */
  private async owned(userId: string, id: string): Promise<WorkflowRecord> {
    const w = await this.workflows.get(id);
    if (!w || w.user_id !== userId) throw new ApiError(ErrorCode.NOT_FOUND, 'No such workflow');
    return w;
  }

  /** An enabled workflow must be able to run with nobody watching. */
  private async assertServicesConnected(wf: WorkflowRecord): Promise<void> {
    const needed = new Set<string>([this.registry.action(wf.trigger.action_id)!.serviceId]);
    for (const n of wf.nodes) if (n.type === 'reaction') needed.add(this.registry.reaction(n.reaction_id!)!.serviceId);
    const missing: string[] = [];
    for (const s of needed) if (!(await this.subscriptions.isConnected(wf.user_id, s))) missing.push(s);
    if (missing.length) {
      throw new ApiError(ErrorCode.SERVICE_NOT_CONNECTED, 'Connect these services first', { services: missing });
    }
  }

  private async view(w: WorkflowRecord): Promise<Workflow> {
    const last = await this.runs.lastFor(w.id);
    const { user_id: _user, ...rest } = w;
    return { ...rest, ...(last ? { last_run: toRun(last) } : {}) };
  }
}

const toRun = ({ user_id: _user, ...r }: RunRecord): Run => r;
