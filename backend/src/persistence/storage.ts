// Which storage the server uses (M11).
//
// - DATABASE_URL set (Docker Compose, production): PostgreSQL, with the OAuth2
//   tokens encrypted by SEC-CRYPTO. TOKEN_ENCRYPTION_KEY is then required.
// - DATABASE_URL absent (unit and e2e tests, quick local runs): the in-memory
//   repositories, unchanged. Nothing survives a restart in that mode.

import { Logger, type Provider } from '@nestjs/common';
import { InMemoryUserRepository, USER_REPOSITORY } from '../auth/users.repository';
import { TokenCipher } from '../crypto/token-cipher';
import { InMemorySubscriptionRepository, SUBSCRIPTION_REPOSITORY } from '../services/subscriptions.repository';
import {
  InMemoryRunRepository,
  InMemoryWorkflowRepository,
  RUN_REPOSITORY,
  WORKFLOW_REPOSITORY,
} from '../workflows/repositories';
import { HOOK_EVENT_REPOSITORY, InMemoryHookEventRepository } from '../hooks/hook-events.repository';
import {
  EFFECT_CLAIM_REPOSITORY,
  InMemoryEffectClaimRepository,
} from '../workflows/effect-claims.repository';
import { DATABASE_URL, Database } from './database';
import { defaultMigrationsDir, migrate } from './migrations';
import { PostgresEffectClaimRepository } from './postgres-effect-claims.repository';
import { PostgresHookEventRepository } from './postgres-hook-events.repository';
import { PostgresSubscriptionRepository } from './postgres-subscriptions.repository';
import { PostgresUserRepository } from './postgres-users.repository';
import { PostgresRunRepository, PostgresWorkflowRepository } from './postgres-workflows.repository';

export function storageProviders(env: NodeJS.ProcessEnv = process.env): Provider[] {
  if (!env.DATABASE_URL) {
    return [
      { provide: USER_REPOSITORY, useClass: InMemoryUserRepository },
      { provide: WORKFLOW_REPOSITORY, useClass: InMemoryWorkflowRepository },
      { provide: RUN_REPOSITORY, useClass: InMemoryRunRepository },
      { provide: SUBSCRIPTION_REPOSITORY, useClass: InMemorySubscriptionRepository },
      { provide: EFFECT_CLAIM_REPOSITORY, useClass: InMemoryEffectClaimRepository },
      { provide: HOOK_EVENT_REPOSITORY, useClass: InMemoryHookEventRepository },
    ];
  }
  return [
    { provide: DATABASE_URL, useValue: env.DATABASE_URL },
    {
      // The schema is brought up to date before any repository gets the
      // connection; a failed migration stops the start-up.
      provide: Database,
      inject: [DATABASE_URL],
      useFactory: async (url: string) => {
        const db = new Database(url);
        const applied = await migrate(db, defaultMigrationsDir(env)).catch(async (e: unknown) => {
          await db.onApplicationShutdown();
          throw e;
        });
        new Logger('Storage').log(applied.length ? `Migrations applied: ${applied.join(', ')}` : 'Schema up to date');
        return db;
      },
    },
    // Fails at start-up, before any request, if the key is missing or malformed.
    { provide: TokenCipher, useValue: TokenCipher.fromEnv(env) },
    { provide: USER_REPOSITORY, useClass: PostgresUserRepository },
    { provide: WORKFLOW_REPOSITORY, useClass: PostgresWorkflowRepository },
    { provide: RUN_REPOSITORY, useClass: PostgresRunRepository },
    { provide: SUBSCRIPTION_REPOSITORY, useClass: PostgresSubscriptionRepository },
    { provide: EFFECT_CLAIM_REPOSITORY, useClass: PostgresEffectClaimRepository },
    { provide: HOOK_EVENT_REPOSITORY, useClass: PostgresHookEventRepository },
  ];
}

export const storageKind = (env: NodeJS.ProcessEnv = process.env) => (env.DATABASE_URL ? 'postgresql' : 'in-memory');
