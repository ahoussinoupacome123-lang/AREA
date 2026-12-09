// M13 — local accounts: register, confirm, login, refresh, logout.
//
// Sessions (contract 8.1): a 15-minute access token (signed JWT, stateless)
// and a 30-day refresh token (random, stored only as a SHA-256 hash, rotated on
// every use so a stolen one works at most once).

import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/config';
import { ApiError, ErrorCode } from '../common/errors';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password';
import { USER_REPOSITORY, type UserRecord, type UserRepository } from './users.repository';
import type { Session, User } from './auth.dto';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const normaliseEmail = (e: string) => e.trim().toLowerCase();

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
  ) {}

  /**
   * Always succeeds from the caller's point of view, even when the email is
   * taken: answering "already registered" would let anyone test which emails
   * have an account.
   */
  async register(email: string, password: string): Promise<void> {
    email = normaliseEmail(email);
    if (await this.users.findByEmail(email)) return;

    const user: UserRecord = {
      id: randomUUID(),
      email,
      password_hash: await hashPassword(password),
      confirmed: !this.config.requireConfirmation,
      created_at: new Date().toISOString(),
    };
    await this.users.create(user);

    if (this.config.requireConfirmation) {
      const token = newToken();
      await this.users.saveConfirmationToken({
        hash: sha256(token),
        user_id: user.id,
        expires_at: Date.now() + 24 * 3600 * 1000,
      });
      // No mail service in the MVP: the link is logged. TODO(M13+): send it.
      this.logger.log(`Confirmation link for ${email}: ${this.config.webUrl}/confirm?token=${token}`);
    }
  }

  async confirm(token: string): Promise<void> {
    const record = await this.users.takeConfirmationToken(sha256(token));
    if (!record || record.expires_at < Date.now()) {
      throw new ApiError(ErrorCode.VALIDATION_FAILED, 'Unknown or expired confirmation token', {
        fields: { token: ['invalid'] },
      });
    }
    await this.users.markConfirmed(record.user_id);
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
