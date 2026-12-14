// M13 — the confirmation code, which is the only thing standing between a
// typed email address and a working account.
//
// These are the cases that matter for a code short enough to retype: that it
// is six digits, that it is checked against the address it was issued for,
// that it stops working once used or once it has expired, and that none of
// the failures tell a stranger whether an address is registered.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import type { AppConfig } from '../config/config';
import { ApiError } from '../common/errors';
import type { Mail, MailService } from '../mail/mail.service';
import { AuthService } from './auth.service';
import { InMemoryUserRepository } from './users.repository';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps every message instead of sending it. */
class Outbox {
  readonly sent: Mail[] = [];
  failNext = false;
  async send(mail: Mail) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('smtp refused the message');
    }
    this.sent.push(mail);
  }
  last() {
    return this.sent[this.sent.length - 1];
  }
  codeOf(mail: Mail | undefined) {
    return /code is ([0-9]{6})/.exec(mail?.text ?? '')?.[1];
  }
}

const build = (over: Partial<AppConfig> = {}) => {
  const users = new InMemoryUserRepository();
  const outbox = new Outbox();
  const config = {
    requireConfirmation: true,
    confirmationCodeTtlSeconds: 900,
    accessTokenTtlSeconds: 900,
    refreshTokenTtlSeconds: 3600,
    ...over,
  } as AppConfig;
  const auth = new AuthService(users, config, new JwtService({ secret: 'test-secret-test-secret-test-sec' }), outbox as unknown as MailService);
  return { auth, users, outbox };
};

const EMAIL = 'Pacome@Example.com';
const PASSWORD = 'correct horse battery';

const codeFor = async (auth: AuthService, outbox: Outbox, email = EMAIL) => {
  await auth.register(email, PASSWORD);
  return outbox.codeOf(outbox.last())!;
};

describe('account confirmation by code', () => {
  it('mails six digits to the address that registered', async () => {
    const { auth, outbox } = build();
    await auth.register(EMAIL, PASSWORD);

    const mail = outbox.last();
    assert.equal(mail.to, 'pacome@example.com'); // normalised, as stored
    assert.match(outbox.codeOf(mail) ?? '', /^[0-9]{6}$/);
    // Readable without opening the message.
    assert.match(mail.subject, /^[0-9]{6} is your AREA confirmation code$/);
    assert.match(mail.text, /expires in 15 minutes/);
  });

  it('refuses to sign in until the code is given, then allows it', async () => {
    const { auth, outbox } = build();
    const code = await codeFor(auth, outbox);

    await assert.rejects(auth.login(EMAIL, PASSWORD), (e: ApiError) => e.code === 'AUTH_NOT_CONFIRMED');
    await auth.confirm(EMAIL, code);
    const { session } = await auth.login(EMAIL, PASSWORD);
    assert.equal(session.user.confirmed, true);
  });

  it('answers a wrong code, an unknown address and a foreign code identically', async () => {
    const { auth, outbox } = build();
    const mine = await codeFor(auth, outbox);
    const theirs = await codeFor(auth, outbox, 'someone@example.com');

    const failures = await Promise.all(
      [
        auth.confirm(EMAIL, '000000'),
        auth.confirm('nobody@example.com', mine),
        // A code is salted with the account id, so it confirms that account only.
        auth.confirm(EMAIL, theirs),
      ].map((p) => p.then(() => undefined).catch((e: ApiError) => ({ code: e.code, message: e.message, details: e.details }))),
    );
    assert.equal(failures.filter(Boolean).length, 3);
    assert.deepEqual(failures[1], failures[0]);
    assert.deepEqual(failures[2], failures[0]);
    assert.equal(failures[0]?.code, 'VALIDATION_FAILED');
  });

  it('accepts a code once; confirming again is a no-op rather than an error', async () => {
    const { auth, outbox } = build();
    const code = await codeFor(auth, outbox);

    await auth.confirm(EMAIL, code);
    // Second time: the account is already confirmed, which is the state asked
    // for, so the person pressing twice is not shown a failure.
    await auth.confirm(EMAIL, code);
    // A different code on a confirmed account is equally harmless.
    await auth.confirm(EMAIL, '123456');
  });

  it('rejects a code that has expired', async () => {
    const { auth, outbox } = build({ confirmationCodeTtlSeconds: 0.001 });
    const code = await codeFor(auth, outbox);
    await sleep(10);
    await assert.rejects(auth.confirm(EMAIL, code), (e: ApiError) => e.code === 'VALIDATION_FAILED');
  });

  it('resends a fresh code, and keeps quiet about addresses with no account', async () => {
    const { auth, outbox } = build();
    const first = await codeFor(auth, outbox);

    await auth.resendConfirmation(EMAIL);
    const second = outbox.codeOf(outbox.last());
    assert.notEqual(second, first);
    // Both work: the old one is hashed under its own key and cannot be
    // revoked without knowing it, so the lifetime is what bounds it.
    await auth.confirm(EMAIL, first);

    const sent = outbox.sent.length;
    await auth.resendConfirmation('no-such@example.com');
    await auth.resendConfirmation(EMAIL); // already confirmed
    assert.equal(outbox.sent.length, sent, 'no mail for an unknown or confirmed address');
  });

  it('still creates the account when the mail cannot be sent', async () => {
    const { auth, users, outbox } = build();
    outbox.failNext = true;
    // Registration answers 202 whatever the mail server does; the way back in
    // is the resend button, not a 500 that tells the caller the address is new.
    await auth.register(EMAIL, PASSWORD);
    assert.ok(await users.findByEmail('pacome@example.com'));

    await auth.resendConfirmation(EMAIL);
    await auth.confirm(EMAIL, outbox.codeOf(outbox.last())!);
    const { session } = await auth.login(EMAIL, PASSWORD);
    assert.equal(session.user.confirmed, true);
  });

  it('tells the address when it already has a confirmed account', async () => {
    const { auth, outbox } = build();
    await auth.confirm(EMAIL, await codeFor(auth, outbox));

    // Registering it again: 202 to the caller, who learns nothing...
    await auth.register(EMAIL, 'a completely different password');
    // ...and a message to the owner, who would otherwise be stuck on a screen
    // asking for a code that was never sent.
    const mail = outbox.last();
    assert.equal(mail.to, 'pacome@example.com');
    assert.match(mail.subject, /already have an AREA account/);
    assert.match(mail.text, /Sign in instead/);
    // No code in it: a confirmed account has nothing to confirm.
    assert.equal(outbox.codeOf(mail), undefined);

    // And the password did not change — that would be account takeover.
    const { session } = await auth.login(EMAIL, PASSWORD);
    assert.equal(session.user.email, 'pacome@example.com');
    await assert.rejects(
      auth.login(EMAIL, 'a completely different password'),
      (e: ApiError) => e.code === 'AUTH_INVALID_CREDENTIALS',
    );
  });

  it('sends a fresh code when the existing account was never confirmed', async () => {
    const { auth, outbox } = build();
    const first = await codeFor(auth, outbox);

    // Someone who closed the page and started again gets to carry on, rather
    // than being told nothing and left with no way through.
    await auth.register(EMAIL, PASSWORD);
    const second = outbox.codeOf(outbox.last());
    assert.match(second ?? '', /^[0-9]{6}$/);
    assert.notEqual(second, first);
    await auth.confirm(EMAIL, second!);
  });

  it('skips the whole step when confirmation is turned off (dev)', async () => {
    const { auth, outbox } = build({ requireConfirmation: false });
    await auth.register(EMAIL, PASSWORD);
    assert.equal(outbox.sent.length, 0);
    await auth.login(EMAIL, PASSWORD); // usable immediately
  });
});
