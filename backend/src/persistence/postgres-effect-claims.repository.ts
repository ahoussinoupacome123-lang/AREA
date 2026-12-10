// EffectClaimRepository on PostgreSQL (migration 003, ENG-RETRY idempotency).

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  effectKey,
  type EffectClaim,
  type EffectClaimRepository,
  type EffectState,
} from '../workflows/effect-claims.repository';
import { Database, iso } from './database';

interface ClaimRow {
  key: string;
  run_id: string;
  node_id: string;
  state: EffectState;
  result: Record<string, unknown> | null;
  created_at: Date;
  expires_at: Date;
}

const toClaim = (r: ClaimRow): EffectClaim => ({
  key: r.key,
  run_id: r.run_id,
  node_id: r.node_id,
  state: r.state,
  result: r.result,
  created_at: iso(r.created_at),
  expires_at: iso(r.expires_at),
});

@Injectable()
export class PostgresEffectClaimRepository implements EffectClaimRepository, OnModuleInit {
  constructor(private readonly db: Database) {}

  /** The start-up clean-up: no background task needed. */
  async onModuleInit(): Promise<void> {
    const n = await this.deleteExpired();
    if (n) new Logger('Storage').log(`Expired effect claims deleted: ${n}`);
  }

  async claim(runId: string, nodeId: string) {
    const key = effectKey(runId, nodeId);
    // Written BEFORE the provider call; a second attempt inserts nothing.
    const inserted = await this.db.query<ClaimRow>(
      `INSERT INTO effect_claims (key, run_id, node_id) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO NOTHING RETURNING *`, [key, runId, nodeId]);
    if (inserted.rows[0]) return { claimed: true, claim: toClaim(inserted.rows[0]) };
    const { rows } = await this.db.query<ClaimRow>('SELECT * FROM effect_claims WHERE key = $1', [key]);
    return { claimed: false, claim: toClaim(rows[0]) };
  }

  async complete(key: string, result: Record<string, unknown> | null) {
    await this.db.query(
      `UPDATE effect_claims SET state = 'done', result = $2::jsonb WHERE key = $1`,
      [key, result === null ? null : JSON.stringify(result)]);
  }

  async get(key: string) {
    const { rows } = await this.db.query<ClaimRow>('SELECT * FROM effect_claims WHERE key = $1', [key]);
    return rows[0] && toClaim(rows[0]);
  }

  async deleteExpired() {
    const { rowCount } = await this.db.query('DELETE FROM effect_claims WHERE expires_at <= now()');
    return rowCount ?? 0;
  }
}
