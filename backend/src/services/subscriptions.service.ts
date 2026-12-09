// M21 — the generic OAuth2 subscription flow (contract 8.2).
//
//  1. POST /oauth/{service}/start      → we create a single-use `state` (and a
//     PKCE verifier) bound to the user and the client, and return the
//     provider's authorization URL.
//  2. GET  /oauth/{service}/callback   → the provider sends the user back to
//     the SERVER. We check `state` (unknown, used or expired → 400
//     OAUTH_STATE_INVALID), exchange the code with our client secret, store
//     the tokens, and redirect to the web client or to area://oauth/done.
//
// The authorization code and the client secret never reach a client.

import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/config';
import { ApiError, ErrorCode } from '../common/errors';
import { NodeRegistry } from '../nodes/registry.service';
import { OAUTH_PROVIDERS, type OAuthProvider } from './oauth-providers';
import {
  SUBSCRIPTION_REPOSITORY,
  type SubscriptionRecord,
  type SubscriptionRepository,
} from './subscriptions.repository';

export type ClientKind = 'web' | 'android';

interface PendingState {
  userId: string;
  service: string;
  client: ClientKind;
  verifier?: string;
  expiresAt: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const b64url = (b: Buffer) => b.toString('base64url');

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger('OAuth');
  private readonly pending = new Map<string, PendingState>();

  constructor(
    private readonly registry: NodeRegistry,
    @Inject(SUBSCRIPTION_REPOSITORY) private readonly repo: SubscriptionRepository,
    @Inject(OAUTH_PROVIDERS) private readonly providers: OAuthProvider[],
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** One entry per service in the catalogue. Services without OAuth2 are always connected. */
  async list(userId: string) {
    const mine = new Map((await this.repo.listByUser(userId)).map((s) => [s.service, s]));
    return this.registry.allServices().map((svc) => {
      if (svc.auth === 'none') return { id: svc.id, service: svc.id, connected: true, connected_at: null };
      const s = mine.get(svc.id);
      return { id: svc.id, service: svc.id, connected: !!s, connected_at: s?.connected_at ?? null };
    });
  }

  async isConnected(userId: string, service: string): Promise<boolean> {
    if (this.registry.service(service)?.auth === 'none') return true;
    return !!(await this.repo.get(userId, service));
  }

  start(userId: string, service: string, client: ClientKind) {
    const provider = this.provider(service);
    const state = b64url(randomBytes(32));
    const verifier = provider.pkce ? b64url(randomBytes(48)) : undefined;
    this.pending.set(state, { userId, service, client, verifier, expiresAt: Date.now() + STATE_TTL_MS });
    this.sweep();

    const url = new URL(provider.authorizeUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', provider.clientId);
    url.searchParams.set('redirect_uri', this.redirectUri(service));
    url.searchParams.set('state', state);
    if (provider.scopes.length) url.searchParams.set('scope', provider.scopes.join(' '));
    if (verifier) {
      url.searchParams.set('code_challenge', b64url(createHash('sha256').update(verifier).digest()));
      url.searchParams.set('code_challenge_method', 'S256');
    }
    for (const [k, v] of Object.entries(provider.extraAuthorizeParams ?? {})) url.searchParams.set(k, v);
    return { authorization_url: url.toString(), state };
  }

  /** Returns where to send the user's browser. */
  async callback(service: string, query: { code?: string; state?: string; error?: string }): Promise<string> {
    const pending = query.state ? this.pending.get(query.state) : undefined;
    if (query.state) this.pending.delete(query.state); // single use, even on failure
    if (!pending || pending.service !== service || pending.expiresAt < Date.now()) {
      throw new ApiError(ErrorCode.OAUTH_STATE_INVALID, 'Unknown, used or expired OAuth2 state');
    }
    if (query.error || !query.code) {
      return this.backTo(pending.client, service, 'denied');
    }

    try {
      const tokens = await this.exchange(this.provider(service), {
        grant_type: 'authorization_code',
        code: query.code,
        redirect_uri: this.redirectUri(service),
        ...(pending.verifier ? { code_verifier: pending.verifier } : {}),
      });
      await this.repo.save({
        user_id: pending.userId,
        service,
        ...tokens,
        connected_at: new Date().toISOString(),
      });
      return this.backTo(pending.client, service, 'connected');
    } catch (e) {
      this.logger.warn(`token exchange failed for ${service}: ${e instanceof Error ? e.message : e}`);
      return this.backTo(pending.client, service, 'error');
    }
  }

  /** A valid access token, refreshed when it is about to expire. */
  async accessToken(userId: string, service: string): Promise<string> {
    const s = await this.repo.get(userId, service);
    if (!s) throw new ApiError(ErrorCode.SERVICE_NOT_CONNECTED, `${service} is not connected`, { service });
    if (!s.expires_at || s.expires_at > Date.now() + 60_000) return s.access_token;
    if (!s.refresh_token) throw new ApiError(ErrorCode.SERVICE_NOT_CONNECTED, `${service} must be reconnected`, { service });

    const fresh = await this.exchange(this.provider(service), {
      grant_type: 'refresh_token',
      refresh_token: s.refresh_token,
    });
    const updated: SubscriptionRecord = { ...s, ...fresh, refresh_token: fresh.refresh_token ?? s.refresh_token };
    await this.repo.save(updated);
    return updated.access_token;
  }

  private async exchange(p: OAuthProvider, params: Record<string, string>) {
    const headers: Record<string, string> = { Accept: 'application/json' };
    let body: string;
    if (p.tokenAuth === 'basic-json') {
      headers.Authorization = `Basic ${Buffer.from(`${p.clientId}:${p.clientSecret}`).toString('base64')}`;
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(params);
    } else {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams({ ...params, client_id: p.clientId, client_secret: p.clientSecret }).toString();
    }
    const res = await fetch(p.tokenUrl, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof json.access_token !== 'string') {
      throw new Error(`provider answered ${res.status} ${String(json.error ?? '')}`);
    }
    return {
      access_token: json.access_token,
      ...(typeof json.refresh_token === 'string' ? { refresh_token: json.refresh_token } : {}),
      ...(typeof json.expires_in === 'number' ? { expires_at: Date.now() + json.expires_in * 1000 } : {}),
    };
  }

  private provider(service: string): OAuthProvider {
    const svc = this.registry.service(service);
    if (!svc) throw new ApiError(ErrorCode.NOT_FOUND, 'Unknown service');
    const p = this.providers.find((x) => x.service === service);
    if (svc.auth !== 'oauth2' || !p) {
      throw new ApiError(ErrorCode.NOT_IMPLEMENTED, `OAuth2 for ${service} is not configured on this server`, { service });
    }
    return p;
  }

  private redirectUri(service: string) {
    return `${this.config.publicUrl}/api/v1/oauth/${service}/callback`;
  }

  private backTo(client: ClientKind, service: string, status: 'connected' | 'denied' | 'error'): string {
    const q = new URLSearchParams({ service, status }).toString();
    return client === 'android' ? `area://oauth/done?${q}` : `${this.config.webUrl}/services?${q}`;
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.pending) if (v.expiresAt < now) this.pending.delete(k);
  }
}
