// Every setting comes from the environment (M1, M3). Nothing secret is read
// from a file in the repository. See backend/.env.example for the full list.

export interface AppConfig {
  port: number;
  /** Origins allowed by CORS. Never "*": the web client sends a cookie. */
  corsOrigins: string[];
  /** HMAC secret for access tokens (contract 8.1). */
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  /** Secure flag on the refresh cookie. Off only for plain-HTTP local dev. */
  cookieSecure: boolean;
  /** When false, accounts are usable without the confirmation step (dev only). */
  requireConfirmation: boolean;
  /** Where the server is reachable from a browser, for OAuth2 callbacks. */
  publicUrl: string;
  /** Where the web client lives, to send the user back after OAuth2. */
  webUrl: string;
  /**
   * ENG-RETRY: total attempts per node, including the first. 1 disables it.
   * A criterion of the feature is that the policy is configuration, not a
   * constant someone has to recompile to change during a demo.
   */
  retryAttempts: number;
  /** First retry delay in ms; it doubles on each further attempt. */
  retryBaseDelayMs: number;
  /** M19: how often the hook scheduler polls every enabled workflow's Action. */
  hookPollIntervalSeconds: number;
  isProduction: boolean;
}

const bool = (v: string | undefined, fallback: boolean): boolean =>
  v === undefined || v === '' ? fallback : ['1', 'true', 'yes'].includes(v.toLowerCase());

const int = (name: string, v: string | undefined, fallback: number): number => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} must be a positive integer, got "${v}"`);
  return n;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';

  const jwtSecret = env.JWT_SECRET ?? '';
  if (isProduction && jwtSecret.length < 32) {
    // Refuse to start insecurely, the way PostgreSQL does without a password.
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  }

  return {
    port: int('PORT', env.PORT, 8080),
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    // Development fallback only. Production refuses to start without one (above).
    jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-me-0123456789',
    accessTokenTtlSeconds: int('ACCESS_TOKEN_TTL_SECONDS', env.ACCESS_TOKEN_TTL_SECONDS, 15 * 60),
    refreshTokenTtlSeconds: int('REFRESH_TOKEN_TTL_SECONDS', env.REFRESH_TOKEN_TTL_SECONDS, 30 * 24 * 3600),
    cookieSecure: bool(env.COOKIE_SECURE, isProduction),
    requireConfirmation: bool(env.REQUIRE_CONFIRMATION, true),
    publicUrl: (env.PUBLIC_URL ?? 'http://localhost:8080').replace(/\/+$/, ''),
    webUrl: (env.WEB_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
    retryAttempts: int('RETRY_ATTEMPTS', env.RETRY_ATTEMPTS, 3),
    retryBaseDelayMs: int('RETRY_BASE_DELAY_MS', env.RETRY_BASE_DELAY_MS, 1_000),
    hookPollIntervalSeconds: int('HOOK_POLL_INTERVAL_SECONDS', env.HOOK_POLL_INTERVAL_SECONDS, 15),
    isProduction,
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
