// Integration tests of the PostgreSQL repositories (M11) and of SEC-CRYPTO in
// the database (M12). They need a real database with the migrations applied:
//
//   ops/db/test-repositories.sh
//
// Without TEST_DATABASE_URL they are skipped, so `npm test` still runs anywhere.

import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { TokenCipher } from '../crypto/token-cipher';
import type { RunRecord, WorkflowRecord } from '../workflows/repositories';
import { Database } from './database';
import { migrate } from './migrations';
import { PostgresEffectClaimRepository } from './postgres-effect-claims.repository';
import { PostgresHookEventRepository } from './postgres-hook-events.repository';
import { PostgresSubscriptionRepository } from './postgres-subscriptions.repository';
import { PostgresUserRepository } from './postgres-users.repository';
import { PostgresRunRepository, PostgresWorkflowRepository } from './postgres-workflows.repository';

const url = process.env.TEST_DATABASE_URL;
const key = () => randomBytes(32).toString('base64');
const TOKEN = 'ya29.FAKE-ACCESS-TOKEN-FOR-TESTS';

describe('PostgreSQL repositories (M11)', { skip: url ? false : 'TEST_DATABASE_URL not set' }, () => {
  let db: Database;
  let users: PostgresUserRepository;
  let workflows: PostgresWorkflowRepository;
  let runs: PostgresRunRepository;

  const newUser = async (email = `${randomUUID()}@example.com`) => {
    const id = randomUUID();
    await users.create({ id, email, password_hash: 'hash', confirmed: false, created_at: new Date().toISOString() });
    return id;
  };

  const workflow = (userId: string, over: Partial<WorkflowRecord> = {}): WorkflowRecord => {
    const now = new Date().toISOString();
    return {
      id: randomUUID(),
      user_id: userId,
      name: 'Invoice mail triage',
      enabled: true,
      trigger: { node_id: 'mail', action_id: 'gmail.new_mail', params: { from: 'billing@example.com' } },
      nodes: [
        { id: 'is_invoice', type: 'condition', expression: 'text.contains',
          params: { value: '{{ mail.subject }}', needle: 'invoice' }, on_true: 'save', on_false: 'label' },
        { id: 'save', type: 'reaction', reaction_id: 'drive.save_attachment',
          params: { attachment_id: '{{ mail.attachment_id }}', folder: 'Invoices' }, next: 'notify' },
        { id: 'notify', type: 'reaction', reaction_id: 'discord.send_message', params: { text: 'Invoice stored' } },
        { id: 'label', type: 'reaction', reaction_id: 'gmail.add_label', params: { label: 'other' } },
      ],
      created_at: now,
      updated_at: now,
      ...over,
    };
  };

  before(() => {
    db = new Database(url!);
    users = new PostgresUserRepository(db);
    workflows = new PostgresWorkflowRepository(db);
    runs = new PostgresRunRepository(db);
  });
  after(() => db.onApplicationShutdown());

  describe('users and session tokens', () => {
    it('creates, finds and confirms an account', async () => {
      const email = `${randomUUID()}@example.com`;
      const id = await newUser(email);
      assert.equal((await users.findByEmail(email))?.id, id);
      assert.equal((await users.findById(id))?.confirmed, false);
      await users.markConfirmed(id);
      assert.equal((await users.findById(id))?.confirmed, true);
    });

    it('a confirmation or refresh token works exactly once', async () => {
      const id = await newUser();
      const expires_at = Date.now() + 60_000;
      await users.saveConfirmationToken({ hash: `c-${id}`, user_id: id, expires_at });
      assert.equal((await users.takeConfirmationToken(`c-${id}`))?.expires_at, expires_at);
      assert.equal(await users.takeConfirmationToken(`c-${id}`), undefined);
      await users.saveRefreshToken({ hash: `r-${id}`, user_id: id, expires_at });
      assert.equal((await users.takeRefreshToken(`r-${id}`))?.user_id, id);
      assert.equal(await users.takeRefreshToken(`r-${id}`), undefined);
    });
  });

  describe('workflows', () => {
    it('gives back exactly the workflow it was given', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      assert.deepEqual(await workflows.get(wf.id), wf);
    });

    it('replaces the nodes on save, in one transaction', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      const shorter: WorkflowRecord = {
        ...wf,
        name: 'Just notify',
        nodes: [{ id: 'notify', type: 'reaction', reaction_id: 'discord.send_message', params: { text: 'hi' } }],
      };
      await workflows.save(shorter);
      assert.deepEqual(await workflows.get(wf.id), shorter);
    });

    it('a save that breaks a rule leaves the previous version intact', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      const broken = { ...wf, name: 'broken', nodes: [{ ...wf.nodes[1], next: 'does_not_exist' }] };
      await assert.rejects(workflows.save(broken as WorkflowRecord));
      assert.deepEqual(await workflows.get(wf.id), wf);
    });

    it('lists a user\'s workflows oldest first, and only theirs', async () => {
      const alice = await newUser();
      const bob = await newUser();
      const a1 = workflow(alice, { created_at: '2026-12-01T09:00:00.000Z' });
      const a2 = workflow(alice, { created_at: '2026-12-02T09:00:00.000Z' });
      await workflows.save(a2);
      await workflows.save(a1);
      await workflows.save(workflow(bob));
      assert.deepEqual((await workflows.listByUser(alice)).map((w) => w.id), [a1.id, a2.id]);
    });

    it('refuses to move a workflow to another user', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      await assert.rejects(workflows.save({ ...wf, user_id: await newUser() }), /another user/);
    });

    it('the hook scheduler only sees enabled workflows', async () => {
      const on = workflow(await newUser());
      const off = workflow(await newUser(), { enabled: false });
      await workflows.save(on);
      await workflows.save(off);
      const ids = (await workflows.listEnabled()).map((w) => w.id);
      assert.ok(ids.includes(on.id));
      assert.ok(!ids.includes(off.id));
    });
  });

  describe('runs', () => {
    it('records a run when it starts, then when it ends, newest first', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      const older: RunRecord = {
        id: randomUUID(), workflow_id: wf.id, user_id: wf.user_id, outcome: 'success',
        started_at: '2026-12-10T08:00:00.000Z', finished_at: '2026-12-10T08:00:01.000Z',
        nodes: [{ node_id: 'is_invoice', outcome: 'success', attempts: 1 }],
      };
      const run: RunRecord = {
        id: randomUUID(), workflow_id: wf.id, user_id: wf.user_id, outcome: 'running',
        started_at: '2026-12-10T09:00:00.000Z', finished_at: null, nodes: [],
      };
      await runs.save(older);
      await runs.save(run);
      const done: RunRecord = {
        ...run, outcome: 'failed', finished_at: '2026-12-10T09:00:02.000Z',
        nodes: [
          { node_id: 'is_invoice', outcome: 'success', attempts: 1 },
          { node_id: 'save', outcome: 'failed', error_code: 'RUN_MISSING_VALUE', attempts: 3 },
        ],
      };
      await runs.save(done);
      assert.deepEqual(await runs.listByUser(wf.user_id), [done, older]);
      assert.deepEqual(await runs.lastFor(wf.id), done);
      assert.deepEqual(await runs.listByUser(wf.user_id, randomUUID()), []);
    });

    it('deleting a workflow deletes its runs', async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      await runs.save({ id: randomUUID(), workflow_id: wf.id, user_id: wf.user_id, outcome: 'running',
        started_at: new Date().toISOString(), finished_at: null, nodes: [] });
      await workflows.delete(wf.id);
      assert.equal(await workflows.get(wf.id), undefined);
      assert.deepEqual(await runs.listByUser(wf.user_id), []);
    });
  });

  describe('hook events (M19 deduplication)', () => {
    it('an occurrence is new once per workflow, also after a restart and when two servers race', async () => {
      const wf = workflow(await newUser());
      const other = workflow(wf.user_id);
      await workflows.save(wf);
      await workflows.save(other);
      const events = new PostgresHookEventRepository(db);
      assert.equal(await events.record(wf.id, '2026-12-11T09:00'), true);
      assert.equal(await events.record(wf.id, '2026-12-11T09:00'), false);
      assert.equal(await new PostgresHookEventRepository(db).record(wf.id, '2026-12-11T09:00'), false);
      assert.equal(await events.record(other.id, '2026-12-11T09:00'), true);
      const race = await Promise.all([1, 2, 3, 4].map(() => events.record(wf.id, 'm-race')));
      assert.equal(race.filter(Boolean).length, 1);
    });
  });

  describe('effect claims (ENG-RETRY idempotency, migration 003)', () => {
    const startRun = async () => {
      const wf = workflow(await newUser());
      await workflows.save(wf);
      const run: RunRecord = { id: randomUUID(), workflow_id: wf.id, user_id: wf.user_id, outcome: 'running',
        started_at: new Date().toISOString(), finished_at: null, nodes: [] };
      await runs.save(run);
      return run;
    };

    it('the first attempt claims the effect; a retry finds it in flight, then done with the result', async () => {
      const claims = new PostgresEffectClaimRepository(db);
      const run = await startRun();
      const first = await claims.claim(run.id, 'save');
      assert.equal(first.claimed, true);
      assert.equal(first.claim.state, 'in_flight');
      const retry = await claims.claim(run.id, 'save');
      assert.equal(retry.claimed, false);
      assert.deepEqual(retry.claim, first.claim);
      await claims.complete(first.claim.key, { message_id: '18c2f0' });
      const after = await claims.claim(run.id, 'save');
      assert.equal(after.claimed, false);
      assert.equal(after.claim.state, 'done');
      assert.deepEqual(after.claim.result, { message_id: '18c2f0' });
    });

    it('the claim survives a restart (a new repository on the same database)', async () => {
      const run = await startRun();
      await new PostgresEffectClaimRepository(db).claim(run.id, 'notify');
      const restarted = new PostgresEffectClaimRepository(db);
      assert.equal((await restarted.claim(run.id, 'notify')).claimed, false);
    });

    it('two attempts racing: exactly one claims', async () => {
      const run = await startRun();
      const claims = new PostgresEffectClaimRepository(db);
      const results = await Promise.all([1, 2, 3, 4].map(() => claims.claim(run.id, 'save')));
      assert.equal(results.filter((r) => r.claimed).length, 1);
    });

    it('lives 24 h; the start-up clean-up deletes only expired claims', async () => {
      const run = await startRun();
      const claims = new PostgresEffectClaimRepository(db);
      const { claim } = await claims.claim(run.id, 'old');
      const fresh = (await claims.claim(run.id, 'fresh')).claim;
      const ttl = Date.parse(fresh.expires_at) - Date.parse(fresh.created_at);
      assert.equal(ttl, 24 * 60 * 60 * 1000);
      await db.query(`UPDATE effect_claims SET created_at = now() - interval '25 hours',
        expires_at = now() - interval '1 hour' WHERE key = $1`, [claim.key]);
      await claims.onModuleInit();
      assert.equal(await claims.get(claim.key), undefined);
      assert.ok(await claims.get(fresh.key));
    });
  });

  describe('delegated tokens, encrypted at rest (SEC-CRYPTO)', () => {
    const connect = async (cipher: TokenCipher) => {
      const subs = new PostgresSubscriptionRepository(db, cipher);
      const userId = await newUser();
      await subs.save({ user_id: userId, service: 'google', access_token: TOKEN, refresh_token: '1//FAKE-REFRESH',
        expires_at: Date.parse('2026-12-10T10:00:00Z'), connected_at: '2026-12-10T09:00:00.000Z' });
      return { subs, userId };
    };

    it('gives the token back to the server, decrypted', async () => {
      const { subs, userId } = await connect(new TokenCipher(key()));
      assert.deepEqual(await subs.get(userId, 'google'), {
        user_id: userId, service: 'google', access_token: TOKEN, refresh_token: '1//FAKE-REFRESH',
        expires_at: Date.parse('2026-12-10T10:00:00Z'), connected_at: '2026-12-10T09:00:00.000Z',
      });
    });

    it('the database itself only holds ciphertext', async () => {
      const { userId } = await connect(new TokenCipher(key()));
      const { rows } = await db.query<{ a: Buffer; r: Buffer }>(
        `SELECT access_token_enc a, refresh_token_enc r FROM service_connections WHERE user_id = $1`, [userId]);
      assert.ok(!rows[0].a.includes(Buffer.from('ya29')));
      assert.ok(!rows[0].r.includes(Buffer.from('FAKE-REFRESH')));
    });

    it('one altered byte in the database: the token is refused, the service shows as not connected', async () => {
      const { subs, userId } = await connect(new TokenCipher(key()));
      await db.query(
        `UPDATE service_connections SET access_token_enc = overlay(access_token_enc placing
           decode(lpad(to_hex(get_byte(access_token_enc, 40) # 1), 2, '0'), 'hex') from 41 for 1)
         WHERE user_id = $1`, [userId]);
      assert.equal(await subs.get(userId, 'google'), undefined);
    });

    it('a ciphertext copied to another user is refused', async () => {
      const cipher = new TokenCipher(key());
      const { subs, userId } = await connect(cipher);
      const thief = await newUser();
      await db.query(
        `INSERT INTO service_connections (user_id, service, access_token_enc)
         SELECT $2, service, access_token_enc FROM service_connections WHERE user_id = $1`, [userId, thief]);
      assert.equal(await subs.get(thief, 'google'), undefined);
    });

    it('key rotation: an old token stays readable and is re-sealed with the new key on the next save', async () => {
      const oldKey = key();
      const { userId } = await connect(new TokenCipher(oldKey));
      const rotated = new TokenCipher(key(), [oldKey]);
      const subs = new PostgresSubscriptionRepository(db, rotated);
      const s = await subs.get(userId, 'google');
      assert.equal(s?.access_token, TOKEN);
      const blob = async () => (await db.query<{ a: Buffer }>(
        'SELECT access_token_enc a FROM service_connections WHERE user_id = $1', [userId])).rows[0].a;
      assert.equal(rotated.isCurrent(await blob()), false);
      await subs.save(s!);
      assert.equal(rotated.isCurrent(await blob()), true);
    });
  });
});

describe('migration runner (M11)', { skip: url ? false : 'TEST_DATABASE_URL not set' }, () => {
  const dir = join(__dirname, '..', '..', '..', 'migrations');
  const all = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const versions = async (db: Database) =>
    (await db.query<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version')).rows.map((r) => r.version);

  it('builds the whole schema on an empty database, then has nothing left to do', async () => {
    const db = new Database(process.env.TEST_FRESH_DATABASE_URL!);
    try {
      assert.deepEqual(await migrate(db, dir), all);
      assert.deepEqual(await migrate(db, dir), []);
      assert.deepEqual(await versions(db), all);
      const { rows } = await db.query(`SELECT to_regclass('hook_events') IS NOT NULL AS ok`);
      assert.equal(rows[0].ok, true);
    } finally {
      await db.onApplicationShutdown();
    }
  });

  it('a database created before the runner is taken as being at 001 and brought up to date', async () => {
    const db = new Database(process.env.TEST_LEGACY_DATABASE_URL!);
    try {
      assert.deepEqual(await migrate(db, dir), all.filter((f) => f !== '001_initial_schema.sql'));
      assert.deepEqual(await versions(db), all);
      // 002 is in: a trigger may have any node id.
      const { rows } = await db.query<{ n: number }>(
        `SELECT count(*)::int n FROM pg_constraint WHERE conname = 'nodes_trigger_id'`);
      assert.equal(rows[0].n, 0);
    } finally {
      await db.onApplicationShutdown();
    }
  });

  it('two servers starting together apply each migration once', async () => {
    const a = new Database(process.env.TEST_RACE_DATABASE_URL!);
    const b = new Database(process.env.TEST_RACE_DATABASE_URL!);
    try {
      const [x, y] = await Promise.all([migrate(a, dir), migrate(b, dir)]);
      assert.deepEqual([...x, ...y].sort(), all);
      assert.ok(x.length === 0 || y.length === 0);
      assert.deepEqual(await versions(a), all);
    } finally {
      await a.onApplicationShutdown();
      await b.onApplicationShutdown();
    }
  });
});
