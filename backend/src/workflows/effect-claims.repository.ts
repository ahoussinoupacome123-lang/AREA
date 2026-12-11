// Idempotency of side effects (ENG-RETRY, F14). Storage: Alexis; use: the executor.
//
// Before a REAction calls its provider, the executor claims the effect. Every
// attempt of the same node in the same run derives the same key, so:
//
//   const { claimed, claim } = await claims.claim(run.id, node.id);
//   if (!claimed) -> the effect may already have happened: do not call again;
//                    finish the node with claim.result (null while in flight).
//   else          -> call the provider, then claims.complete(claim.key, result).
//
// PostgreSQL keeps the claims across a restart for 24 h (migration 003); the
// in-memory version only lives as long as the process.

export type EffectState = 'in_flight' | 'done';

export interface EffectClaim {
  key: string;
  run_id: string;
  node_id: string;
  state: EffectState;
  /** What the provider returned (e.g. `{ message_id }`); null until done. */
  result: Record<string, unknown> | null;
  created_at: string;
  expires_at: string;
}

export interface EffectClaimRepository {
  /** Inserts the claim 'in_flight' unless the key exists; returns the row either way. */
  claim(runId: string, nodeId: string): Promise<{ claimed: boolean; claim: EffectClaim }>;
  /** Marks the effect done and keeps what the provider returned. */
  complete(key: string, result: Record<string, unknown> | null): Promise<void>;
  get(key: string): Promise<EffectClaim | undefined>;
  /** Deletes the expired claims; returns how many. Called once at start-up. */
  deleteExpired(): Promise<number>;
}

export const EFFECT_CLAIM_REPOSITORY = Symbol('EFFECT_CLAIM_REPOSITORY');

/** No attempt number in it: the three attempts must land on the same key. */
export const effectKey = (runId: string, nodeId: string) => `${runId}:${nodeId}`;

export const EFFECT_CLAIM_TTL_MS = 24 * 60 * 60 * 1000;

export class InMemoryEffectClaimRepository implements EffectClaimRepository {
  private readonly rows = new Map<string, EffectClaim>();

  async claim(runId: string, nodeId: string) {
    const key = effectKey(runId, nodeId);
    const existing = this.rows.get(key);
    if (existing) return { claimed: false, claim: { ...existing } };
    const now = Date.now();
    const claim: EffectClaim = {
      key, run_id: runId, node_id: nodeId, state: 'in_flight', result: null,
      created_at: new Date(now).toISOString(), expires_at: new Date(now + EFFECT_CLAIM_TTL_MS).toISOString(),
    };
    this.rows.set(key, claim);
    return { claimed: true, claim: { ...claim } };
  }

  async complete(key: string, result: Record<string, unknown> | null) {
    const row = this.rows.get(key);
    if (row) this.rows.set(key, { ...row, state: 'done', result });
  }

  async get(key: string) {
    const row = this.rows.get(key);
    return row && { ...row };
  }

  async deleteExpired() {
    const now = new Date().toISOString();
    let n = 0;
    for (const [key, row] of this.rows) {
      if (row.expires_at <= now) {
        this.rows.delete(key);
        n++;
      }
    }
    return n;
  }
}
