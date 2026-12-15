// M20 and M22 acceptance: the timer's detection, and the two REActions that
// now really call a provider.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { NodeRegistry } from '../registry.service';
import { CONDITIONS, CONNECTORS } from './index';
import { clock, timer } from './timer.connector';
import { rfc2822 } from './mail';
import { ProviderError, callProvider } from './provider-call';
import type { Connector, NodeContext } from '../node.types';
import { google } from './google.connector';
import { github } from './github.connector';
import { discord } from './discord.connector';

const ctx = (params: Record<string, string>): NodeContext => ({
  userId: 'user-1',
  workflowId: 'wf-1',
  nodeId: 'n-1',
  params,
  accessToken: async () => 'token-not-logged',
});

const at = (iso: string) => {
  clock.now = () => new Date(iso);
};

describe('timer.weekly_at (M20)', () => {
  const poll = timer.actions[0].poll!;
  // 2026-12-10 is a Thursday.
  afterEach(() => {
    clock.now = () => new Date();
  });

  it('fires once the time has passed on a chosen weekday', async () => {
    at('2026-12-10T09:30:00Z');
    assert.deepEqual(await poll(ctx({ time: '09:00', weekdays: 'thu' })), [
      { id: '2026-12-10T09:00', values: { date: '2026-12-10', weekday: 'thu' } },
    ]);
  });

  it('does not fire before the time', async () => {
    at('2026-12-10T08:59:00Z');
    assert.deepEqual(await poll(ctx({ time: '09:00', weekdays: 'thu' })), []);
  });

  it('does not fire on a weekday that was not chosen', async () => {
    at('2026-12-10T09:30:00Z');
    assert.deepEqual(await poll(ctx({ time: '09:00', weekdays: 'mon,tue' })), []);
  });

  it('keeps returning the same id all day, so a missed window is not a lost run', async () => {
    at('2026-12-10T09:00:00Z');
    const [first] = await poll(ctx({ time: '09:00', weekdays: 'thu' }));
    at('2026-12-10T23:59:00Z');
    const [later] = await poll(ctx({ time: '09:00', weekdays: 'thu' }));
    assert.equal(first.id, later.id, 'the scheduler deduplicates on this id');
  });

  it('gives a different occurrence the next week', async () => {
    at('2026-12-10T09:30:00Z');
    const [a] = await poll(ctx({ time: '09:00', weekdays: 'thu' }));
    at('2026-12-17T09:30:00Z');
    const [b] = await poll(ctx({ time: '09:00', weekdays: 'thu' }));
    assert.notEqual(a.id, b.id);
  });

  it('stays quiet on a malformed schedule instead of failing every minute', async () => {
    at('2026-12-10T09:30:00Z');
    assert.deepEqual(await poll(ctx({ time: '25:00', weekdays: 'thu' })), []);
    assert.deepEqual(await poll(ctx({ time: '9:00', weekdays: 'thu' })), []);
    assert.deepEqual(await poll(ctx({ time: '09:00', weekdays: 'funday' })), []);
    assert.deepEqual(await poll(ctx({})), []);
  });
});

describe('gmail.send_mail message building (M22)', () => {
  const decode = (raw: string) => Buffer.from(raw, 'base64url').toString('utf8');

  it('builds a message Gmail accepts', () => {
    const m = decode(rfc2822({ to: 'a@b.com', subject: 'Invoice', body: 'Hello' }));
    assert.match(m, /^To: a@b\.com\r\nSubject: Invoice\r\n/);
    assert.match(m, /\r\n\r\n/, 'headers are separated from the body by a blank line');
    assert.equal(Buffer.from(m.split('\r\n\r\n')[1], 'base64').toString('utf8'), 'Hello');
  });

  it('refuses a subject that would add a mail header', () => {
    // The attack: the subject arrives substituted from a third party's mail.
    assert.throws(
      () => rfc2822({ to: 'a@b.com', subject: 'Hi\nBcc: everyone@example.com', body: '' }),
      (e: unknown) => e instanceof ProviderError && e.code === 'VALIDATION_FAILED' && !e.retryable,
    );
    assert.throws(() => rfc2822({ to: 'a@b.com\r\nBcc: x@y.z', subject: 'Hi', body: '' }), ProviderError);
  });

  it('refuses more than one recipient', () => {
    assert.throws(() => rfc2822({ to: 'a@b.com, c@d.com', subject: 'Hi', body: '' }), ProviderError);
  });

  it('encodes a non-ASCII subject rather than mangling it', () => {
    const m = decode(rfc2822({ to: 'a@b.com', subject: 'Facture réglée', body: '' }));
    assert.match(m, /Subject: =\?UTF-8\?B\?/);
  });

  it('keeps a body with newlines out of the headers', () => {
    const m = decode(rfc2822({ to: 'a@b.com', subject: 'Hi', body: 'line1\nBcc: x@y.z\nline2' }));
    const [headers, body] = m.split('\r\n\r\n');
    assert.ok(!/Bcc/i.test(headers), 'a newline in the body cannot reach the headers');
    assert.equal(Buffer.from(body, 'base64').toString('utf8'), 'line1\nBcc: x@y.z\nline2');
  });
});

describe('callProvider error mapping (M22, feeds M27)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  const answering = (status: number, body = '{}') => {
    globalThis.fetch = (async () => new Response(body, { status })) as typeof fetch;
  };
  const failing = async (status: number) => {
    answering(status);
    return callProvider({ service: 's', method: 'GET', url: 'https://x/y', accessToken: 't' }).then(
      () => assert.fail(`${status} should have thrown`),
      (e: unknown) => e as ProviderError,
    );
  };

  it('asks for a retry only where one could help', async () => {
    assert.deepEqual(
      await Promise.all([429, 500, 503, 408].map(async (s) => (await failing(s)).retryable)),
      [true, true, true, true],
    );
    assert.deepEqual(
      await Promise.all([400, 401, 403, 404, 422].map(async (s) => (await failing(s)).retryable)),
      [false, false, false, false, false],
    );
  });

  it('maps a revoked grant to the code both clients already translate', async () => {
    assert.equal((await failing(401)).code, 'SERVICE_NOT_CONNECTED');
    assert.equal((await failing(429)).code, 'RATE_LIMITED');
    assert.equal((await failing(404)).code, 'VALIDATION_FAILED');
    assert.equal((await failing(502)).code, 'INTERNAL');
  });

  it('never puts the token in the message it raises', async () => {
    answering(500, 'boom');
    await callProvider({ service: 's', method: 'GET', url: 'https://x/y', accessToken: 'super-secret-token' }).then(
      () => assert.fail('should have thrown'),
      (e: ProviderError) => assert.ok(!e.message.includes('super-secret-token')),
    );
  });

  it('sends the token as a bearer header and the body as JSON', async () => {
    let seen: RequestInit | undefined;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      seen = init;
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    await callProvider({ service: 's', method: 'POST', url: 'https://x/y', accessToken: 'tok', body: { a: 1 } });
    assert.equal((seen!.headers as Record<string, string>).Authorization, 'Bearer tok');
    assert.equal(seen!.body, '{"a":1}');
  });

  it('treats a dead connection as worth retrying', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    await callProvider({ service: 's', method: 'GET', url: 'https://x/y', accessToken: 't' }).then(
      () => assert.fail('should have thrown'),
      (e: ProviderError) => {
        assert.equal(e.retryable, true);
        assert.equal(e.code, 'INTERNAL');
      },
    );
  });
});

describe('the catalogue still registers (ENG-EXT)', () => {
  it('builds the registry from every shipped connector', () => {
    const r = new NodeRegistry(CONNECTORS, CONDITIONS);
    assert.ok(r.action('timer.weekly_at')?.poll, 'M20 gave the timer a detection');
    assert.ok(r.reaction('gmail.send_mail'));
    assert.ok(r.reaction('github.comment_issue'));
    assert.equal(r.allServices().length, 5);
  });
});

/* ── hooks: the three Actions that could not fire before ─────────────────── */

describe('hooks poll real providers (gmail.new_mail, github.*)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  /** Answers each call in order, recording the URLs asked for. */
  const answering = (bodies: unknown[]) => {
    const urls: string[] = [];
    let i = 0;
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return new Response(JSON.stringify(bodies[Math.min(i++, bodies.length - 1)]), { status: 200 });
    }) as unknown as typeof fetch;
    return urls;
  };

  const ctx = (params: Record<string, string> = {}) => ({
    userId: 'u', workflowId: 'w', nodeId: 'trigger', params,
    accessToken: async () => 'token',
  });

  const action = (connector: Connector, id: string) => {
    const a = connector.actions.find((x) => x.id === id);
    assert.ok(a?.poll, `${id} must implement poll()`);
    return a;
  };

  it('gmail bounds the search, or the first poll replays the whole mailbox', async () => {
    const urls = answering([
      { messages: [{ id: 'm1' }] },
      { snippet: 's', payload: { headers: [{ name: 'Subject', value: 'Hi' }, { name: 'From', value: 'a@b.c' }] } },
    ]);
    await action(google, 'gmail.new_mail').poll!(ctx());
    const q = decodeURIComponent(urls[0]);
    assert.ok(q.includes('newer_than:1d'), 'the search must be bounded in time');
    assert.ok(/maxResults=\d+/.test(urls[0]), 'and capped in size');
  });

  it('gmail publishes every declared key, present or not', async () => {
    answering([
      { messages: [{ id: 'm1' }] },
      { snippet: 'body text', payload: { headers: [{ name: 'Subject', value: 'Invoice 42' }] } },
    ]);
    const [occ] = await action(google, 'gmail.new_mail').poll!(ctx());
    assert.equal(occ.id, 'm1', 'the occurrence id is the message id, so dedup works');
    assert.deepEqual(Object.keys(occ.values).sort(),
      ['attachment_id', 'from', 'message_id', 'snippet', 'subject']);
    assert.equal(occ.values.subject, 'Invoice 42');
    assert.equal(occ.values.from, '', 'a missing header is empty, never undefined');
  });

  it('gmail finds an attachment nested in the MIME tree', async () => {
    answering([
      { messages: [{ id: 'm1' }] },
      { payload: { parts: [{ parts: [{ filename: 'f.pdf', body: { attachmentId: 'att-9' } }] }] } },
    ]);
    const [occ] = await action(google, 'gmail.new_mail').poll!(ctx());
    assert.equal(occ.values.attachment_id, 'att-9');
  });

  it('gmail quotes a search term, so a space does not split it in two', async () => {
    const urls = answering([{ messages: [] }]);
    await action(google, 'gmail.new_mail').poll!(ctx({ from: 'John Doe' }));
    assert.ok(decodeURIComponent(urls[0]).includes('from:"John Doe"'));
  });

  it('github dedups on the issue, not on the poll', async () => {
    answering([[{ id: 7, number: 3, title: 'T', html_url: 'u', repository: { full_name: 'o/r' }, labels: [{ name: 'bug' }] }]]);
    const [occ] = await action(github, 'github.issue_assigned').poll!(ctx());
    assert.equal(occ.id, 'issue:7', 'a still-assigned issue must not run again every poll');
    assert.equal(occ.values.labels, 'bug');
    assert.equal(occ.values.number, '3', 'every published value is a string');
  });

  it('github filters by repository when asked', async () => {
    answering([[
      { id: 1, repository: { full_name: 'me/keep' } },
      { id: 2, repository: { full_name: 'me/drop' } },
    ]]);
    const out = await action(github, 'github.issue_assigned').poll!(ctx({ repo: 'me/keep' }));
    assert.equal(out.length, 1);
    assert.equal(out[0].id, 'issue:1');
  });

  it('github survives a provider that answers with the wrong shape', async () => {
    answering([{ message: 'Bad credentials' }]);
    const out = await action(github, 'github.issue_assigned').poll!(ctx());
    assert.deepEqual(out, [], 'an object where a list was promised is empty, not a crash');
  });

  it('review_requested reads the repository out of the URL it is given', async () => {
    answering([{ items: [{ id: 5, title: 'PR', html_url: 'u', repository_url: 'https://api.github.com/repos/o/r', user: { login: 'dev' } }] }]);
    const [occ] = await action(github, 'github.review_requested').poll!(ctx());
    assert.equal(occ.values.repo, 'o/r');
    assert.equal(occ.values.author, 'dev');
  });

  it('no request carries anything about the person whose token it is', async () => {
    let sentHeaders: Record<string, string> = {};
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      sentHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;
    await action(github, 'github.issue_assigned').poll!(ctx());
    assert.equal(sentHeaders['User-Agent'], 'AREA', 'the User-Agent names the product, never the user');
  });
});

/**
 * The bug these exist for: `callProvider` used to default to POST, and every
 * read call that did not say otherwise was sent as one. `GET .../messages` is
 * Gmail's list; POST to the same path is its SEND endpoint, so the hook
 * answered 400 "'raw' RFC822 payload required" on every poll for a week while
 * the unit tests stayed green — they stubbed callProvider itself, so nothing
 * ever looked at the verb.
 *
 * These stub `fetch` instead, which is the only layer where the method is
 * visible, and they assert it. A poll that reaches for POST now fails here.
 */
describe('pollers read with GET, senders write with POST', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  /** Records every request the connector makes. */
  const record = (payload: unknown) => {
    const seen: { url: string; method?: string }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url: String(url), method: init?.method });
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    return seen;
  };

  const ctx = (params: Record<string, string>) => ({
    params,
    accessToken: async () => 'tok',
    now: new Date('2026-12-15T00:00:00Z'),
  });

  it('gmail.new_mail lists and reads with GET', async () => {
    const gmail = google.actions.find((a) => a.id === 'gmail.new_mail')!;
    const seen = record({ messages: [{ id: 'm1' }], payload: { headers: [], mimeType: 'text/plain' }, snippet: '' });
    await gmail.poll!(ctx({ from: 'a@example.com', subject_contains: 'invoice' }) as never);
    assert.ok(seen.length >= 1, 'the poll made no request at all');
    for (const r of seen) assert.equal(r.method, 'GET', `${r.url} was not a GET`);
    // And the list really is the list endpoint, not send.
    assert.match(seen[0].url, /\/messages\?/);
    assert.doesNotMatch(seen[0].url, /\/send/);
  });

  it('github pollers read with GET', async () => {
    for (const id of ['github.issue_assigned', 'github.review_requested']) {
      const action = github.actions.find((a) => a.id === id)!;
      const seen = record({ items: [], total_count: 0 });
      await action.poll!(ctx({ repo: 'owner/repo' }) as never);
      for (const r of seen) assert.equal(r.method, 'GET', `${id}: ${r.url} was not a GET`);
    }
  });

  it('the senders still POST', async () => {
    const send = google.reactions.find((r) => r.id === 'gmail.send_mail')!;
    const seen = record({ id: 'sent' });
    await send.execute!(ctx({ to: 'a@example.com', subject: 's', body: 'b' }) as never);
    assert.equal(seen[0].method, 'POST');
    assert.match(seen[0].url, /\/messages\/send/);

    // Discord posts with the application's bot token and a numeric channel id
    // (see the discord.send_message suite below for why).
    process.env.DISCORD_BOT_TOKEN = 'bot-secret';
    const discordSend = discord.reactions[0];
    const seen2 = record({});
    await discordSend.execute!(ctx({ channel: '123456789012345678', text: 'hi' }) as never);
    delete process.env.DISCORD_BOT_TOKEN;
    assert.equal(seen2[0].method, 'POST');
  });
});

/**
 * The REActions implemented on 15/12 so that two services could each offer
 * two of them, which is what Milestone 2 asks a demo workflow to contain.
 * They stub `fetch`, so the verb, the URL and the body are all asserted.
 */
describe('the reactions added for the MVP demo', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  type Seen = { url: string; method?: string; body?: unknown };

  /** Answers each call in turn, recording what was asked. */
  const stub = (replies: unknown[]) => {
    const seen: Seen[] = [];
    let i = 0;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen.push({
        url: String(url),
        method: init?.method,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      const reply = replies[Math.min(i++, replies.length - 1)];
      return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    return seen;
  };
  const ctx = (params: Record<string, string>) => ({ params, accessToken: async () => 'tok' }) as never;
  const reaction = (connector: typeof google, id: string) => connector.reactions.find((r) => r.id === id)!;

  it('gmail.add_label uses a system label as its own id, with no lookup', async () => {
    const seen = stub([{}]);
    await reaction(google, 'gmail.add_label').execute!(ctx({ message_id: 'm1', label: 'starred' }));
    assert.equal(seen.length, 1, 'a system label needs no lookup call');
    assert.equal(seen[0].method, 'POST');
    assert.match(seen[0].url, /\/messages\/m1\/modify$/);
    assert.deepEqual(seen[0].body, { addLabelIds: ['STARRED'] });
  });

  it('gmail.add_label resolves a user label by name', async () => {
    const seen = stub([{ labels: [{ id: 'Label_9', name: 'Invoices' }] }, {}]);
    await reaction(google, 'gmail.add_label').execute!(ctx({ message_id: 'm1', label: 'invoices' }));
    assert.equal(seen[0].method, 'GET', 'the label list is a read');
    assert.match(seen[0].url, /\/labels$/);
    // Matched case-insensitively, and the ID went on the wire, not the name.
    assert.deepEqual(seen[1].body, { addLabelIds: ['Label_9'] });
  });

  it('gmail.add_label creates a label that does not exist yet', async () => {
    const seen = stub([{ labels: [] }, { id: 'Label_42' }, {}]);
    await reaction(google, 'gmail.add_label').execute!(ctx({ message_id: 'm1', label: 'Brand new' }));
    assert.equal(seen[1].method, 'POST');
    assert.match(seen[1].url, /\/labels$/);
    assert.equal((seen[1].body as { name: string }).name, 'Brand new');
    assert.deepEqual(seen[2].body, { addLabelIds: ['Label_42'] });
  });

  it('gmail.add_label refuses an empty label instead of calling the provider', async () => {
    const seen = stub([{}]);
    await assert.rejects(
      reaction(google, 'gmail.add_label').execute!(ctx({ message_id: 'm1', label: '  ' })),
      (e: ProviderError) => e.code === 'VALIDATION_FAILED',
    );
    assert.equal(seen.length, 0, 'nothing should have been sent');
  });

  it('calendar.create_event computes the end from the duration', async () => {
    const seen = stub([{ id: 'evt' }]);
    await reaction(google, 'calendar.create_event').execute!(
      ctx({ title: 'Review', start: '2026-12-16T09:00:00Z', duration: '45' }));
    assert.equal(seen[0].method, 'POST');
    const body = seen[0].body as { summary: string; start: { dateTime: string }; end: { dateTime: string } };
    assert.equal(body.summary, 'Review');
    assert.equal(body.start.dateTime, '2026-12-16T09:00:00.000Z');
    assert.equal(body.end.dateTime, '2026-12-16T09:45:00.000Z');
  });

  it('calendar.create_event refuses a start that is not a date, and a duration that is not minutes', async () => {
    const seen = stub([{}]);
    const bad = reaction(google, 'calendar.create_event').execute!;
    await assert.rejects(bad(ctx({ title: 'x', start: 'next tuesday', duration: '30' })),
      (e: ProviderError) => e.code === 'VALIDATION_FAILED');
    await assert.rejects(bad(ctx({ title: 'x', start: '2026-12-16T09:00:00Z', duration: '0' })),
      (e: ProviderError) => e.code === 'VALIDATION_FAILED');
    assert.equal(seen.length, 0);
  });

  it('github.label_issue sends every label in one call', async () => {
    const seen = stub([{}]);
    await reaction(github, 'github.label_issue').execute!(
      ctx({ repo: 'owner/repo', number: '7', labels: 'bug, urgent ,,triage' }));
    assert.equal(seen[0].method, 'POST');
    assert.match(seen[0].url, /\/repos\/owner\/repo\/issues\/7\/labels$/);
    // Trimmed, and the empty one between the commas dropped.
    assert.deepEqual(seen[0].body, { labels: ['bug', 'urgent', 'triage'] });
  });

  it('github.label_issue refuses a repo that would address another repository', async () => {
    const seen = stub([{}]);
    await assert.rejects(reaction(github, 'github.label_issue').execute!(
      ctx({ repo: 'owner/repo/../other', number: '7', labels: 'bug' })));
    assert.equal(seen.length, 0);
  });
});

/**
 * Discord posts with the application's BOT token.
 *
 * Found on 15/12: with the user's OAuth2 token the same credential gets 200
 * from /users/@me and 401 from the messages endpoint, because Discord does not
 * accept bearer tokens there. The connector had been counted as implemented
 * since M22 and could never have worked.
 */
describe('discord.send_message', () => {
  const realFetch = globalThis.fetch;
  const realToken = process.env.DISCORD_BOT_TOKEN;
  afterEach(() => {
    globalThis.fetch = realFetch;
    if (realToken === undefined) delete process.env.DISCORD_BOT_TOKEN;
    else process.env.DISCORD_BOT_TOKEN = realToken;
  });

  const seen: { url: string; method?: string; auth?: string; body?: unknown }[] = [];
  const stub = () => {
    seen.length = 0;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      seen.push({ url: String(url), method: init?.method, auth: h?.Authorization,
                  body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
  };
  const send = discord.reactions[0].execute!;
  const ctx = (params: Record<string, string>) => ({
    params,
    accessToken: async () => { throw new Error('the user token must NOT be used here'); },
  }) as never;

  it('sends the bot token under the Bot scheme, never the user token', async () => {
    process.env.DISCORD_BOT_TOKEN = 'bot-secret';
    stub();
    await send(ctx({ channel: '123456789012345678', text: 'hello' }));
    assert.equal(seen[0].method, 'POST');
    assert.equal(seen[0].auth, 'Bot bot-secret');
    assert.match(seen[0].url, /\/channels\/123456789012345678\/messages$/);
    assert.deepEqual(seen[0].body, { content: 'hello' });
  });

  it('refuses a channel NAME before calling, which Discord would answer 404', async () => {
    process.env.DISCORD_BOT_TOKEN = 'bot-secret';
    stub();
    await assert.rejects(send(ctx({ channel: 'general', text: 'hi' })),
      (e: ProviderError) => e.code === 'VALIDATION_FAILED');
    assert.equal(seen.length, 0, 'nothing should have been sent');
  });

  it('says what is missing when the server has no bot token', async () => {
    delete process.env.DISCORD_BOT_TOKEN;
    stub();
    await assert.rejects(send(ctx({ channel: '123456789012345678', text: 'hi' })),
      (e: ProviderError) => e.code === 'NOT_IMPLEMENTED');
    assert.equal(seen.length, 0);
  });
});
