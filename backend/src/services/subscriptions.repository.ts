// Delegated OAuth2 credentials per (user, service).
//
// SEC-CRYPTO (Alexis, M12): the PostgreSQL implementation encrypts the tokens
// with an authenticated cipher before they reach the database. This in-memory
// stop-gap never writes them anywhere, and is replaced with M11.

import { Injectable } from '@nestjs/common';

export interface SubscriptionRecord {
  user_id: string;
  service: string;
  access_token: string;
  refresh_token?: string;
  /** Epoch ms; absent when the provider gives no expiry (GitHub, Notion). */
  expires_at?: number;
  connected_at: string;
}

export interface SubscriptionRepository {
  get(userId: string, service: string): Promise<SubscriptionRecord | undefined>;
  listByUser(userId: string): Promise<SubscriptionRecord[]>;
  save(s: SubscriptionRecord): Promise<void>;
}

export const SUBSCRIPTION_REPOSITORY = Symbol('SUBSCRIPTION_REPOSITORY');

@Injectable()
export class InMemorySubscriptionRepository implements SubscriptionRepository {
  private readonly rows = new Map<string, SubscriptionRecord>();
  private key = (u: string, s: string) => `${u}:${s}`;

  async get(userId: string, service: string) {
    const r = this.rows.get(this.key(userId, service));
    return r && { ...r };
  }
  async listByUser(userId: string) {
    return [...this.rows.values()].filter((r) => r.user_id === userId).map((r) => ({ ...r }));
  }
  async save(s: SubscriptionRecord) {
    this.rows.set(this.key(s.user_id, s.service), { ...s });
  }
}
