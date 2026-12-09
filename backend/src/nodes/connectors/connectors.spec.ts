// M20 and M22 acceptance: the timer's detection, and the two REActions that
// now really call a provider.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { NodeRegistry } from '../registry.service';
import { CONDITIONS, CONNECTORS } from './index';
import { clock, timer } from './timer.connector';
import { rfc2822 } from './mail';
import { ProviderError, callProvider } from './provider-call';
import type { NodeContext } from '../node.types';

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
    return callProvider({ service: 's', url: 'https://x/y', accessToken: 't' }).then(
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
    await callProvider({ service: 's', url: 'https://x/y', accessToken: 'super-secret-token' }).then(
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
    await callProvider({ service: 's', url: 'https://x/y', accessToken: 'tok', body: { a: 1 } });
    assert.equal((seen!.headers as Record<string, string>).Authorization, 'Bearer tok');
    assert.equal(seen!.body, '{"a":1}');
  });

  it('treats a dead connection as worth retrying', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    await callProvider({ service: 's', url: 'https://x/y', accessToken: 't' }).then(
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
