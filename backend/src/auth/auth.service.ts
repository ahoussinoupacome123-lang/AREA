// M13 — local accounts: register, confirm, login, refresh, logout.
//
// Sessions (contract 8.1): a 15-minute access token (signed JWT, stateless)
// and a 30-day refresh token (random, stored only as a SHA-256 hash, rotated on
// every use so a stolen one works at most once).

import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/config';
import { ApiError, ErrorCode } from '../common/errors';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password';
import { USER_REPOSITORY, type UserRecord, type UserRepository } from './users.repository';
import { alreadyRegisteredMail, confirmationMail } from '../mail/confirmation-mail';
import { MailService, type Mail } from '../mail/mail.service';
import type { Session, User } from './auth.dto';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const normaliseEmail = (e: string) => e.trim().toLowerCase();

/** Digits in an emailed confirmation code. Also enforced by the DTO. */
export const CONFIRMATION_CODE_LENGTH = 6;

/**
 * A code people retype, so: digits only, and drawn from the CSPRNG rather
 * than Math.random — a predictable code is the same as no code at all.
 */
const newCode = () => String(randomInt(0, 10 ** CONFIRMATION_CODE_LENGTH)).padStart(CONFIRMATION_CODE_LENGTH, '0');

/**
 * What is stored for a confirmation code.
 *
 * The code itself is never written down, the same as a refresh token. It is
 * salted with the account id before hashing for two reasons: a six-digit code
 * has only a million values, so a bare SHA-256 of it is a table anyone can
 * precompute; and the salt scopes the stored row to one account, so a code
 * issued for one address cannot confirm another.
 */
const confirmationHash = (userId: string, code: string) => sha256(`confirm:${userId}:${code}`);

export interface IssuedSession {
  session: Session;
  /** Always issued; the controller decides cookie (web) or body (android). */
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  /**
   * Always succeeds from the caller's point of view, even when the email is
   * taken: answering "already registered" would let anyone test which emails
   * have an account.
   *
   * What it does NOT do any more is stay silent in that case. Answering 202
   * and sending nothing is safe for the stranger and cruel to the owner of
   * the address, who is then shown a screen asking for a code that was never
   * sent — and whose resend button does nothing either, because a confirmed
   * account needs no code. There is no way out of that screen and nothing
   * says why. The caller still learns nothing; the address is told instead:
   *
   *   - account exists and is confirmed -> "you already have an account"
   *   - account exists and is NOT confirmed -> a fresh code, so the person who
   *     closed the page the first time can simply carry on
   *
   * This does mean register can send mail to an address the caller does not
   * own, which is a spam vector bounded by the per-IP rate limit on /auth —
   * the same trade every provider that does this makes.
   */
  async register(email: string, password: string): Promise<void> {
    email = normaliseEmail(email);
    const existing = await this.users.findByEmail(email);
    if (existing) {
      if (!this.config.requireConfirmation) return;
      if (existing.confirmed) {
        await this.trySend(alreadyRegisteredMail(existing.email, `${this.config.webUrl}/login`), existing.email);
      } else {
        await this.sendConfirmationCode(existing);
      }
      return;
    }

    const user: UserRecord = {
      id: randomUUID(),
      email,
      password_hash: await hashPassword(password),
      confirmed: !this.config.requireConfirmation,
      created_at: new Date().toISOString(),
    };
    await this.users.create(user);

    if (this.config.requireConfirmation) await this.sendConfirmationCode(user);
  }

  /**
   * Re-sends a code, for the person who closed the page or never got the mail.
   *
   * Answers the same way whatever happens — unknown address, already
   * confirmed, mail refused — for the reason register() does: a different
   * answer per case tells a stranger which addresses have accounts.
   *
   * The previous code is not invalidated: both work until they expire. Codes
   * are hashed under their own key, so revoking the old one would mean
   * knowing it, which is exactly what is not stored. The short lifetime is
   * what bounds this, together with the rate limit on the route.
   */
  async resendConfirmation(email: string): Promise<void> {
    if (!this.config.requireConfirmation) return;
    const user = await this.users.findByEmail(normaliseEmail(email));
    if (!user || user.confirmed) return;
    await this.sendConfirmationCode(user);
  }

  /**
   * Checks a code against an address.
   *
   * Confirming an account that is already confirmed succeeds: the person
   * pressing the button twice, or opening the mail on a second device, has
   * done nothing wrong and the end state is the one they asked for.
   */
  async confirm(email: string, code: string): Promise<void> {
    const user = await this.users.findByEmail(normaliseEmail(email));
    if (user?.confirmed) return;
    // No user: still spend a hash and answer exactly as a wrong code does.
    const record = user ? await this.users.takeConfirmationToken(confirmationHash(user.id, code)) : undefined;
    if (!record || record.expires_at < Date.now()) {
      // One message for every failure. "That code is wrong but the address is
      // registered" is a fact worth keeping to ourselves.
      throw new ApiError(ErrorCode.VALIDATION_FAILED, 'That code is wrong or has expired', {
        fields: { code: ['invalid'] },
      });
    }
    await this.users.markConfirmed(record.user_id);
    this.logger.log(`Account confirmed: ${record.user_id}`);
  }

  /**
   * Issues a code and mails it.
   *
   * A mail failure is logged and swallowed. The caller has already created
   * the account and must answer 202 regardless; the person's way out is the
   * resend button, and the operator's is the logged error.
   */
  private async sendConfirmationCode(user: UserRecord): Promise<void> {
    const code = newCode();
    const ttl = this.config.confirmationCodeTtlSeconds;
    await this.users.saveConfirmationToken({
      hash: confirmationHash(user.id, code),
      user_id: user.id,
      expires_at: Date.now() + ttl * 1000,
    });
    await this.trySend(confirmationMail(user.email, code, ttl), user.email);
  }

  /**
   * Sends, and turns a failure into a log line.
   *
   * Every caller here has already answered 202 or is about to: a relay that is
   * down must not become a 500 that tells the caller their address was new.
   */
  private async trySend(mail: Mail, to: string): Promise<void> {
    try {
      await this.mail.send(mail);
    } catch (err) {
      this.logger.error(`Could not send mail to ${to}: ${(err as Error).message}`);
    }
  }

  async login(email: string, password: string): Promise<IssuedSession> {
    const user = await this.users.findByEmail(normaliseEmail(email));
    // Same work whether or not the email exists (constant time).
    const ok = await verifyPassword(password, user?.password_hash ?? (await DUMMY_HASH));
    if (!user || !ok) {
      throw new ApiError(ErrorCode.AUTH_INVALID_CREDENTIALS, 'Invalid email or password');
    }
    if (!user.confirmed) {
      // Only reachable with the right password, so it reveals nothing.
      throw new ApiError(ErrorCode.AUTH_NOT_CONFIRMED, 'Account not confirmed yet');
    }
    return this.issue(user);
  }

  async refresh(refreshToken: string | undefined): Promise<IssuedSession> {
    const record = refreshToken ? await this.users.takeRefreshToken(sha256(refreshToken)) : undefined;
    if (!record || record.expires_at < Date.now()) {
      throw new ApiError(ErrorCode.AUTH_TOKEN_EXPIRED, 'Refresh token unknown or expired; sign in again');
    }
    const user = await this.users.findById(record.user_id);
    if (!user) throw new ApiError(ErrorCode.AUTH_TOKEN_EXPIRED, 'Account no longer exists');
    return this.issue(user);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) await this.users.deleteRefreshToken(sha256(refreshToken));
  }

  async me(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new ApiError(ErrorCode.AUTH_INVALID_CREDENTIALS, 'Account no longer exists');
    return toUser(user);
  }

  private async issue(user: UserRecord): Promise<IssuedSession> {
    const ttl = this.config.accessTokenTtlSeconds;
    const access_token = await this.jwt.signAsync({ sub: user.id }, { expiresIn: ttl });
    const refreshToken = newToken();
    await this.users.saveRefreshToken({
      hash: sha256(refreshToken),
      user_id: user.id,
      expires_at: Date.now() + this.config.refreshTokenTtlSeconds * 1000,
    });
    return {
      session: {
        access_token,
        expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
        user: toUser(user),
      },
      refreshToken,
    };
  }
}

const toUser = (u: UserRecord): User => ({ id: u.id, email: u.email, confirmed: u.confirmed });
