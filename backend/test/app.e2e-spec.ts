// End-to-end tests against the real HTTP app (same setup as production).
process.env.AUTH_RATE_LIMIT_PER_MINUTE = '1000';

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from '../src/app.module';
import { APP_CONFIG, loadConfig } from '../src/config/config';
import { OAUTH_PROVIDERS, type OAuthProvider } from '../src/services/oauth-providers';
import { buildOpenApi, configureApp } from '../src/setup';
import { ExecutorService } from '../src/workflows/executor.service';
import { WORKFLOW_REPOSITORY, type WorkflowRepository } from '../src/workflows/repositories';

describe('AREA server (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let provider: Server;
  let tokenRequests: URLSearchParams[] = [];
  const logs: string[] = [];

  before(async () => {
    // A fake OAuth2 provider token endpoint.
    provider = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        tokenRequests.push(new URLSearchParams(body));
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ access_token: 'provider-access', refresh_token: 'provider-refresh', expires_in: 3600 }));
      });
    });
    await new Promise<void>((r) => provider.listen(0, '127.0.0.1', r));
    const port = (provider.address() as AddressInfo).port;
    const fakeGoogle: OAuthProvider = {
      service: 'google',
      authorizeUrl: 'https://accounts.example/authorize',
      tokenUrl: `http://127.0.0.1:${port}/token`,
      scopes: ['mail'],
      clientId: 'cid',
      clientSecret: 'secret',
      pkce: true,
      tokenAuth: 'body',
    };

    // Capture what the mail service logs. With no SMTP_HOST in this config
    // it takes the 'log' transport, so the confirmation code appears here —
    // the same path a tester follows with `docker compose logs server`.
    Logger.prototype.log = function (m: unknown) {
      logs.push(String(m));
    };

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({ ...loadConfig({}), requireConfirmation: true })
      .overrideProvider(OAUTH_PROVIDERS)
      .useValue([fakeGoogle])
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, moduleRef.get(APP_CONFIG));
    await app.init();
    http = request(app.getHttpServer());
  });

  after(async () => {
    await app.close();
    provider.close();
  });

  const V = '/api/v1';

  it('answers /ping inside and outside the versioned prefix', async () => {
    await http.get(`${V}/ping`).expect(200, { status: 'ok' });
    await http.get('/ping').expect(200, { status: 'ok' });
  });

  it('wraps unknown routes in the error envelope, without echoing the path', async () => {
    const res = await http.get(`${V}/secret-<script>`).expect(404);
    assert.deepEqual(res.body, { error: { code: 'NOT_FOUND', message: 'Not found' } });
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('answers malformed JSON with VALIDATION_FAILED, not a parser message', async () => {
    const res = await http.post(`${V}/auth/login`).set('content-type', 'application/json').send('{bad').expect(400);
    assert.equal(res.body.error.code, 'VALIDATION_FAILED');
  });

  it('serves about.json from the registry', async () => {
    const res = await http.get(`${V}/about.json`).expect(200);
    assert.equal(res.body.schema_version, '1.2');
    const ids: string[] = res.body.services.flatMap((s: any) => [...s.actions, ...s.reactions].map((c: any) => c.id));
    for (const id of ['gmail.new_mail', 'discord.send_message', 'timer.weekly_at']) assert.ok(ids.includes(id), id);
    assert.ok(res.body.conditions.some((c: any) => c.id === 'text.contains'));

    // What a sign-in screen builds itself from (contract 5). The confirmation
    // TTL is published because the client counts down with it; a client that
    // assumed 15 minutes would lie wherever the deployment changed it.
    assert.deepEqual(res.body.login, {
      local: true,
      providers: [],
      confirmation: { required: true, code_length: 6, code_ttl_seconds: 900 },
    });
  });

  let access = '';
  const auth = () => ({ Authorization: `Bearer ${access}` });

  /** The most recent code the mail transport logged. */
  const lastCode = () => logs.map((l) => /code is ([0-9]{6})/.exec(l)?.[1]).filter(Boolean).pop();

  it('registers, confirms and logs in (M13)', async () => {
    const creds = { email: 'Moise@Example.com', password: 'correct horse' };
    await http.post(`${V}/auth/register`).send(creds).expect(202);
    await http.post(`${V}/auth/register`).send(creds).expect(202); // no enumeration
    // The second registration is answered identically and a SECOND code goes
    // out, because the account from the first one was never confirmed: the
    // person who closed the page can carry on instead of being stuck.
    assert.match(String(lastCode()), /^[0-9]{6}$/);

    const notYet = await http.post(`${V}/auth/login`).send(creds).expect(403);
    assert.equal(notYet.body.error.code, 'AUTH_NOT_CONFIRMED');

    const code = lastCode();
    assert.match(String(code), /^[0-9]{6}$/);

    // Wrong code, right address: refused, and the message gives nothing away.
    const wrong = await http.post(`${V}/auth/confirm`).send({ email: creds.email, code: '000000' }).expect(422);
    assert.equal(wrong.body.error.code, 'VALIDATION_FAILED');

    // An address with no account answers exactly the same way.
    const nobody = await http.post(`${V}/auth/confirm`).send({ email: 'nobody@example.com', code }).expect(422);
    assert.deepEqual(nobody.body.error, wrong.body.error);

    // A code is bound to the account it was issued for.
    await http.post(`${V}/auth/register`).send({ email: 'someone-else@example.com', password: 'correct horse' }).expect(202);
    const otherCode = lastCode();
    await http.post(`${V}/auth/confirm`).send({ email: creds.email, code: otherCode }).expect(422);

    await http.post(`${V}/auth/confirm`).send({ email: creds.email, code }).expect(204);
    // Used once, then gone; confirming again is a no-op, not an error.
    await http.post(`${V}/auth/confirm`).send({ email: creds.email, code }).expect(204);

    const bad = await http.post(`${V}/auth/login`).send({ ...creds, password: 'wrong wrong' }).expect(401);
    assert.equal(bad.body.error.code, 'AUTH_INVALID_CREDENTIALS');

    const web = await http.post(`${V}/auth/login`).send(creds).expect(200);
    assert.equal(web.body.refresh_token, undefined);
    assert.match(String(web.headers['set-cookie']), /area_refresh=.*HttpOnly.*SameSite=Strict/);

    const android = await http.post(`${V}/auth/login`).send({ ...creds, client: 'android' }).expect(200);
    const rt = android.body.refresh_token;
    assert.equal(typeof rt, 'string');
    const refreshed = await http.post(`${V}/auth/refresh`).send({ refresh_token: rt }).expect(200);
    const replay = await http.post(`${V}/auth/refresh`).send({ refresh_token: rt }).expect(401);
    assert.equal(replay.body.error.code, 'AUTH_TOKEN_EXPIRED');

    access = refreshed.body.access_token;
    const me = await http.get(`${V}/me`).set(auth()).expect(200);
    assert.equal(me.body.email, 'moise@example.com');
  });

  it('refuses requests without a valid token', async () => {
    const res = await http.get(`${V}/workflows`).set('Authorization', 'Bearer forged').expect(401);
    assert.equal(res.body.error.code, 'AUTH_INVALID_CREDENTIALS');
  });

  const invoice = {
    name: 'Invoice triage',
    trigger: { node_id: 'trigger', action_id: 'gmail.new_mail' },
    nodes: [
      { id: 'node_1', type: 'condition', expression: 'text.contains', params: { value: '{{ trigger.subject }}', needle: 'invoice' }, on_true: 'node_2', on_false: 'node_4' },
      { id: 'node_2', type: 'reaction', reaction_id: 'drive.save_attachment', params: { attachment_id: '{{ trigger.attachment_id }}', folder: 'Invoices' }, next: 'node_3' },
      { id: 'node_3', type: 'reaction', reaction_id: 'discord.send_message', params: { channel: 'general', text: 'Stored {{ node_2.file_url }}' } },
      { id: 'node_4', type: 'reaction', reaction_id: 'notion.create_page', params: { database: 'Triage', title: '{{ trigger.subject }}', content: 'Not an invoice' } },
    ],
  };

  it('validates structure and references at save (M17)', async () => {
    await http.post(`${V}/workflows/validate`).set(auth()).send(invoice).expect(200, { valid: true });

    const merged = structuredClone(invoice);
    merged.nodes[0].on_false = 'node_3';
    const m = await http.post(`${V}/workflows`).set(auth()).send(merged).expect(422);
    assert.equal(m.body.error.code, 'WORKFLOW_INVALID_STRUCTURE');
    assert.deepEqual(m.body.error.details, { reason: 'MERGE', node_id: 'node_3' });

    const crossBranch = structuredClone(invoice);
    // node_4 sits on the FALSE branch and node_2 on the TRUE one, so this
    // reference reaches across a branch that never ran.
    crossBranch.nodes[3].params!.content = '{{ node_2.file_id }}';
    const c = await http.post(`${V}/workflows`).set(auth()).send(crossBranch).expect(422);
    assert.equal(c.body.error.code, 'WORKFLOW_UNDECLARED_REFERENCE');
    assert.equal(c.body.error.details.reason, 'SOURCE_NOT_BEFORE');
  });

  it('accepts at least four reactions — four is not a maximum', async () => {
    const nodes = Array.from({ length: 6 }, (_, i) => ({
      id: `r${i}`,
      type: 'reaction',
      reaction_id: 'discord.send_message',
      params: { channel: 'c', text: `step ${i}` },
      ...(i < 5 ? { next: `r${i + 1}` } : {}),
    }));
    await http
      .post(`${V}/workflows/validate`)
      .set(auth())
      .send({ name: 'six', trigger: { node_id: 'trigger', action_id: 'timer.weekly_at', params: { time: '09:00', weekdays: 'mon' } }, nodes })
      .expect(200);
  });

  let workflowId = '';

  it('creates, lists with a cursor, and refuses to enable without the services (409)', async () => {
    workflowId = (await http.post(`${V}/workflows`).set(auth()).send(invoice).expect(201)).body.id;
    await http.post(`${V}/workflows`).set(auth()).send({ ...invoice, name: 'second' }).expect(201);

    const p1 = await http.get(`${V}/workflows?limit=1`).set(auth()).expect(200);
    assert.equal(p1.body.items.length, 1);
    const p2 = await http.get(`${V}/workflows?limit=1&cursor=${p1.body.next_cursor}`).set(auth()).expect(200);
    assert.equal(p2.body.items[0].name, 'second');
    assert.equal(p2.body.next_cursor, undefined);

    const res = await http.put(`${V}/workflows/${workflowId}/enabled`).set(auth()).send({ enabled: true }).expect(409);
    assert.equal(res.body.error.code, 'SERVICE_NOT_CONNECTED');
    assert.deepEqual(res.body.error.details, { services: ['google', 'discord', 'notion'] });
  });

  it('runs the OAuth2 subscription flow on the server, with single-use state and PKCE (M21)', async () => {
    const start = await http.post(`${V}/oauth/google/start?client=android`).set(auth()).expect(200);
    const url = new URL(start.body.authorization_url);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:8080/api/v1/oauth/google/callback');

    const forged = await http.get(`${V}/oauth/google/callback?code=x&state=forged`).expect(400);
    assert.equal(forged.body.error.code, 'OAUTH_STATE_INVALID');

    const cb = await http.get(`${V}/oauth/google/callback?code=abc&state=${start.body.state}`).expect(302);
    assert.equal(cb.headers.location, 'area://oauth/done?service=google&status=connected');
    const exchange = tokenRequests.pop()!;
    assert.equal(exchange.get('code'), 'abc');
    assert.equal(typeof exchange.get('code_verifier'), 'string');

    await http.get(`${V}/oauth/google/callback?code=abc&state=${start.body.state}`).expect(400); // replay

    const services = await http.get(`${V}/services`).set(auth()).expect(200);
    assert.equal(services.body.items.find((s: any) => s.service === 'google').connected, true);
  });

  it('shows runs with per-node outcomes (M18)', async () => {
    const wf = (await app.get<WorkflowRepository>(WORKFLOW_REPOSITORY).get(workflowId))!;
    await app.get(ExecutorService).run(wf, { subject: 'hello', message_id: 'm-1' });

    const runs = await http.get(`${V}/runs?workflow_id=${workflowId}`).set(auth()).expect(200);
    const run = runs.body.items[0];
    assert.equal(run.workflow_id, workflowId);
    // notion.create_page is declared in about.json and still a stub, which is
    // the point of this test: a node that cannot run must be REPORTED, not
    // hidden. gmail.add_label used to play this part until it was implemented
    // on 15/12 - if Notion lands too, move this to whatever is still a stub.
    assert.equal(run.outcome, 'failed');
    assert.deepEqual(run.nodes, [
      { node_id: 'node_1', outcome: 'success', attempts: 1 },
      { node_id: 'node_4', outcome: 'failed', error_code: 'NOT_IMPLEMENTED', attempts: 1 },
    ]);
    const one = await http.get(`${V}/workflows/${workflowId}`).set(auth()).expect(200);
    assert.equal(one.body.last_run.id, run.id);
  });

  it('sends the code again on request, and says nothing about unknown addresses (M13)', async () => {
    const creds = { email: 'resend@example.com', password: 'correct horse' };
    await http.post(`${V}/auth/register`).send(creds).expect(202);
    const first = lastCode();

    await http.post(`${V}/auth/confirm/resend`).send({ email: creds.email }).expect(202);
    const second = lastCode();
    assert.notEqual(second, first); // a fresh code, not the same one again

    // The earlier code is deliberately still accepted until it expires.
    await http.post(`${V}/auth/confirm`).send({ email: creds.email, code: first }).expect(204);

    // Unknown address and confirmed account: 202, and no mail is sent.
    const before = logs.length;
    await http.post(`${V}/auth/confirm/resend`).send({ email: 'no-such@example.com' }).expect(202);
    await http.post(`${V}/auth/confirm/resend`).send({ email: creds.email }).expect(202);
    // No new code was issued for either: the last one logged is still ours.
    assert.equal(lastCode(), second);
    assert.ok(logs.length >= before);
  });

  it("hides another user's workflow behind NOT_FOUND", async () => {
    const creds = { email: 'other@example.com', password: 'another one entirely' };
    await http.post(`${V}/auth/register`).send(creds).expect(202);
    await http.post(`${V}/auth/confirm`).send({ email: creds.email, code: lastCode() }).expect(204);
    const other = (await http.post(`${V}/auth/login`).send(creds).expect(200)).body.access_token;
    const res = await http.get(`${V}/workflows/${workflowId}`).set('Authorization', `Bearer ${other}`).expect(404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('keeps backend/docs/openapi.json identical to the served description', () => {
    const committed = JSON.parse(readFileSync(join(__dirname, '..', '..', 'docs', 'openapi.json'), 'utf8'));
    assert.deepEqual(JSON.parse(JSON.stringify(buildOpenApi(app))), committed);
  });
});
