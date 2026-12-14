// HookEventRepository on PostgreSQL (M19): table hook_events, migration 001.

import { Injectable } from '@nestjs/common';
import type { HookEventRepository } from '../hooks/hook-events.repository';
import { Database } from './database';

@Injectable()
export class PostgresHookEventRepository implements HookEventRepository {
  constructor(private readonly db: Database) {}

  async record(workflowId: string, occurrenceId: string): Promise<boolean> {
    // The primary key (workflow_id, external_id) decides; PoC test T4.
    const { rowCount } = await this.db.query(
      `INSERT INTO hook_events (workflow_id, external_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`, [workflowId, occurrenceId]);
    return rowCount === 1;
  }
}
