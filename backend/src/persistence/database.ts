// PostgreSQL access for the repositories (WBS M11). Owner: Alexis.
// Handlers and services never see SQL: only the repository interfaces.

import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

export const DATABASE_URL = Symbol('DATABASE_URL');

/** What a repository needs to run SQL, inside or outside a transaction. */
export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}

@Injectable()
export class Database implements Queryable, OnApplicationShutdown {
  private readonly pool: Pool;

  constructor(@Inject(DATABASE_URL) url: string) {
    this.pool = new Pool({ connectionString: url, max: 10 });
  }

  query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
    return this.pool.query<R>(text, params);
  }

  /** Runs `fn` in one transaction: everything is saved, or nothing is. */
  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/** timestamptz -> the contract's ISO 8601 UTC string. */
export const iso = (d: Date): string => d.toISOString();
