// Storage for accounts and sessions, behind an interface.
//
// The in-memory implementation is the agreed stop-gap (WBS, "Moïse (engine):
// in-memory repository behind the same interface until M11 lands"). Alexis's
// PostgreSQL repositories (M10/M11) implement the same interface and replace it
// in AuthModule; nothing else changes.

import { Injectable } from '@nestjs/common';

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  confirmed: boolean;
  created_at: string;
}

export interface TokenRecord {
  /** SHA-256 of the token. The token itself is never stored. */
  hash: string;
  user_id: string;
  expires_at: number;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | undefined>;
  findById(id: string): Promise<UserRecord | undefined>;
  create(user: UserRecord): Promise<void>;
  markConfirmed(id: string): Promise<void>;

  saveConfirmationToken(t: TokenRecord): Promise<void>;
  /** Returns and deletes it: a confirmation token works once. */
  takeConfirmationToken(hash: string): Promise<TokenRecord | undefined>;

  saveRefreshToken(t: TokenRecord): Promise<void>;
  /** Returns and deletes it: refresh tokens rotate on every use. */
  takeRefreshToken(hash: string): Promise<TokenRecord | undefined>;
  deleteRefreshToken(hash: string): Promise<void>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

@Injectable()
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, UserRecord>();
  private readonly confirmations = new Map<string, TokenRecord>();
  private readonly refreshTokens = new Map<string, TokenRecord>();

  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email);
  }
  async findById(id: string) {
    return this.users.get(id);
  }
  async create(user: UserRecord) {
    this.users.set(user.id, { ...user });
  }
  async markConfirmed(id: string) {
    const u = this.users.get(id);
    if (u) u.confirmed = true;
  }
  async saveConfirmationToken(t: TokenRecord) {
    this.confirmations.set(t.hash, t);
  }
  async takeConfirmationToken(hash: string) {
    const t = this.confirmations.get(hash);
    this.confirmations.delete(hash);
    return t;
  }
  async saveRefreshToken(t: TokenRecord) {
    this.refreshTokens.set(t.hash, t);
  }
  async takeRefreshToken(hash: string) {
    const t = this.refreshTokens.get(hash);
    this.refreshTokens.delete(hash);
    return t;
  }
  async deleteRefreshToken(hash: string) {
    this.refreshTokens.delete(hash);
  }
}
