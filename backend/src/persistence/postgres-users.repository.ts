// UserRepository on PostgreSQL (M11): tables users, confirmation_tokens, refresh_tokens.

import { Injectable } from '@nestjs/common';
import type { TokenRecord, UserRecord, UserRepository } from '../auth/users.repository';
import { Database, iso } from './database';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  confirmed: boolean;
  created_at: Date;
}
interface TokenRow {
  hash: string;
  user_id: string;
  expires_at: Date;
}

const toUser = (r: UserRow): UserRecord => ({
  id: r.id,
  email: r.email,
  password_hash: r.password_hash,
  confirmed: r.confirmed,
  created_at: iso(r.created_at),
});
const toToken = (r: TokenRow): TokenRecord => ({ hash: r.hash, user_id: r.user_id, expires_at: r.expires_at.getTime() });

@Injectable()
export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  async findByEmail(email: string) {
    const { rows } = await this.db.query<UserRow>('SELECT * FROM users WHERE email = $1', [email]);
    return rows[0] && toUser(rows[0]);
  }

  async findById(id: string) {
    const { rows } = await this.db.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] && toUser(rows[0]);
  }

  async create(u: UserRecord) {
    await this.db.query(
      'INSERT INTO users (id, email, password_hash, confirmed, created_at) VALUES ($1, $2, $3, $4, $5)',
      [u.id, u.email, u.password_hash, u.confirmed, u.created_at],
    );
  }

  async markConfirmed(id: string) {
    await this.db.query('UPDATE users SET confirmed = true WHERE id = $1', [id]);
  }

  async saveConfirmationToken(t: TokenRecord) {
    await this.db.query('INSERT INTO confirmation_tokens (hash, user_id, expires_at) VALUES ($1, $2, $3)', [
      t.hash,
      t.user_id,
      new Date(t.expires_at),
    ]);
  }

  /** DELETE ... RETURNING: two concurrent uses of one token cannot both succeed. */
  async takeConfirmationToken(hash: string) {
    const { rows } = await this.db.query<TokenRow>('DELETE FROM confirmation_tokens WHERE hash = $1 RETURNING *', [hash]);
    return rows[0] && toToken(rows[0]);
  }

  async saveRefreshToken(t: TokenRecord) {
    await this.db.query('INSERT INTO refresh_tokens (hash, user_id, expires_at) VALUES ($1, $2, $3)', [
      t.hash,
      t.user_id,
      new Date(t.expires_at),
    ]);
  }

  async takeRefreshToken(hash: string) {
    const { rows } = await this.db.query<TokenRow>('DELETE FROM refresh_tokens WHERE hash = $1 RETURNING *', [hash]);
    return rows[0] && toToken(rows[0]);
  }

  async deleteRefreshToken(hash: string) {
    await this.db.query('DELETE FROM refresh_tokens WHERE hash = $1', [hash]);
  }
}
