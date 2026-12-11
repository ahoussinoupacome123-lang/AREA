// SubscriptionRepository on PostgreSQL (M11), with SEC-CRYPTO (M12): the OAuth2
// tokens are encrypted before the INSERT and decrypted after the SELECT, so the
// database, its dumps and its backups only ever hold ciphertext.

import { Injectable, Logger } from '@nestjs/common';
import { TokenCipher, TokenDecryptError } from '../crypto/token-cipher';
import type { SubscriptionRecord, SubscriptionRepository } from '../services/subscriptions.repository';
import { Database, iso } from './database';

interface Row {
  user_id: string;
  service: string;
  access_token_enc: Buffer;
  refresh_token_enc: Buffer | null;
  expires_at: Date | null;
  connected_at: Date;
}

/** Binds each ciphertext to its row and field: a blob moved elsewhere is refused. */
const context = (userId: string, service: string, field: 'access' | 'refresh') => `${userId}:${service}:${field}`;

@Injectable()
export class PostgresSubscriptionRepository implements SubscriptionRepository {
  private readonly logger = new Logger('SEC-CRYPTO');

  constructor(
    private readonly db: Database,
    private readonly cipher: TokenCipher,
  ) {}

  async get(userId: string, service: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM service_connections WHERE user_id = $1 AND service = $2 AND status = 'active'`,
      [userId, service],
    );
    return rows[0] ? this.open(rows[0]) : undefined;
  }

  async listByUser(userId: string) {
    const { rows } = await this.db.query<Row>(
      `SELECT * FROM service_connections WHERE user_id = $1 AND status = 'active' ORDER BY service`,
      [userId],
    );
    return rows.map((r) => this.open(r)).filter((s): s is SubscriptionRecord => s !== undefined);
  }

  /** Always seals with the current key: a token read under an old key is re-encrypted here. */
  async save(s: SubscriptionRecord) {
    const access = this.cipher.encrypt(s.access_token, context(s.user_id, s.service, 'access'));
    const refresh = s.refresh_token
      ? this.cipher.encrypt(s.refresh_token, context(s.user_id, s.service, 'refresh'))
      : null;
    await this.db.query(
      `INSERT INTO service_connections
         (user_id, service, access_token_enc, refresh_token_enc, expires_at, status, connected_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'active', $6, now())
       ON CONFLICT (user_id, service) DO UPDATE SET
         access_token_enc  = EXCLUDED.access_token_enc,
         refresh_token_enc = EXCLUDED.refresh_token_enc,
         expires_at        = EXCLUDED.expires_at,
         status            = 'active',
         connected_at      = EXCLUDED.connected_at,
         updated_at        = now()`,
      [s.user_id, s.service, access, refresh, s.expires_at ? new Date(s.expires_at) : null, s.connected_at],
    );
  }

  /**
   * A token that fails authentication (altered byte, moved ciphertext, unknown
   * key) is refused: the connection is treated as absent, so the caller gets
   * SERVICE_NOT_CONNECTED and the user reconnects. The log names the row,
   * never the token.
   */
  private open(r: Row): SubscriptionRecord | undefined {
    try {
      return {
        user_id: r.user_id,
        service: r.service,
        access_token: this.cipher.decrypt(r.access_token_enc, context(r.user_id, r.service, 'access')),
        ...(r.refresh_token_enc
          ? { refresh_token: this.cipher.decrypt(r.refresh_token_enc, context(r.user_id, r.service, 'refresh')) }
          : {}),
        ...(r.expires_at ? { expires_at: r.expires_at.getTime() } : {}),
        connected_at: iso(r.connected_at),
      };
    } catch (e) {
      if (!(e instanceof TokenDecryptError)) throw e;
      this.logger.warn(`refused the stored token of user ${r.user_id} for ${r.service}: ${e.message}`);
      return undefined;
    }
  }
}
