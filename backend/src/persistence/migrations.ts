// Migration runner (WBS M11). Owner: Alexis.
//
// At start-up the server applies, in file-name order, every file of
// backend/migrations/ that the database has not recorded yet. The pending files
// and their rows in schema_migrations run in one transaction: after a failure
// the database is exactly as before, and the server does not start. An applied
// file is never edited
// (api-contract.md §9): a change is a new file.

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Database } from './database';

/** Arbitrary constant: only one server migrates at a time. */
const LOCK_ID = 4_150_011;

/**
 * Databases created before this runner existed got 001 from the image's
 * initdb folder and have no schema_migrations table. They are recorded as
 * being at this version, and the runner continues from there.
 */
const BASELINE = '001_initial_schema.sql';

export const defaultMigrationsDir = (env: NodeJS.ProcessEnv = process.env) =>
  env.MIGRATIONS_DIR ?? join(process.cwd(), 'migrations');

/** Applies the pending migrations; returns the files it applied. */
export async function migrate(db: Database, dir: string): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  return db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID]);
    const { rows: [state] } = await tx.query<{ tracked: boolean; legacy: boolean }>(
      `SELECT to_regclass('schema_migrations') IS NOT NULL AS tracked,
              to_regclass('users') IS NOT NULL AS legacy`);
    await tx.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now())`);
    if (!state.tracked && state.legacy) {
      await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [BASELINE]);
    }
    const done = new Set((await tx.query<{ version: string }>('SELECT version FROM schema_migrations')).rows
      .map((r) => r.version));
    const applied: string[] = [];
    for (const file of files.filter((f) => !done.has(f))) {
      await tx.query(await readFile(join(dir, file), 'utf8'));
      await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      applied.push(file);
    }
    return applied;
  });
}
