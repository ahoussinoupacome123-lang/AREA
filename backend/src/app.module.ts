import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController, MeController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { InMemoryUserRepository, USER_REPOSITORY } from './auth/users.repository';
import { ErrorEnvelopeFilter } from './common/error-envelope.filter';
import { APP_CONFIG, loadConfig, type AppConfig } from './config/config';
import { AboutController } from './discovery/about.controller';
import { PingController } from './health/ping.controller';
import { CONDITIONS, CONNECTORS } from './nodes/connectors';
import { CONDITION_LIST, CONNECTOR_LIST, NodeRegistry } from './nodes/registry.service';
import { OAUTH_PROVIDERS, providersFromEnv } from './services/oauth-providers';
import { ServicesController } from './services/services.controller';
import { InMemorySubscriptionRepository, SUBSCRIPTION_REPOSITORY } from './services/subscriptions.repository';
import { SubscriptionsService } from './services/subscriptions.service';
import { ExecutorService } from './workflows/executor.service';
import {
  InMemoryRunRepository,
  InMemoryWorkflowRepository,
  RUN_REPOSITORY,
  WORKFLOW_REPOSITORY,
} from './workflows/repositories';
import { RETRY_POLICY, policyFromConfig } from './workflows/retry';
import { WorkflowValidator } from './workflows/workflow.validator';
import { RunsController, WorkflowsController } from './workflows/workflows.controller';
import { WorkflowsService } from './workflows/workflows.service';

const config = loadConfig();

@Module({
  imports: [
    JwtModule.register({ secret: config.jwtSecret, signOptions: { algorithm: 'HS256' }, verifyOptions: { algorithms: ['HS256'] } }),
    // SEC-AUTH: applied to the /auth routes only (@UseGuards(ThrottlerGuard)).
    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE ?? 10) },
    ]),
  ],
  controllers: [
    PingController,
    AboutController,
    AuthController,
    MeController,
    ServicesController,
    WorkflowsController,
    RunsController,
  ],
  providers: [
    { provide: APP_CONFIG, useValue: config satisfies AppConfig },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ErrorEnvelopeFilter },

    // ENG-EXT: the static connector list, no dynamic loading.
    { provide: CONNECTOR_LIST, useValue: CONNECTORS },
    { provide: CONDITION_LIST, useValue: CONDITIONS },
    NodeRegistry,

    // Storage. Swap these four lines for the PostgreSQL repositories (M11).
    { provide: USER_REPOSITORY, useClass: InMemoryUserRepository },
    { provide: WORKFLOW_REPOSITORY, useClass: InMemoryWorkflowRepository },
    { provide: RUN_REPOSITORY, useClass: InMemoryRunRepository },
    { provide: SUBSCRIPTION_REPOSITORY, useClass: InMemorySubscriptionRepository },

    { provide: OAUTH_PROVIDERS, useValue: providersFromEnv() },
    // ENG-RETRY: attempts and delays are configuration (M27).
    { provide: RETRY_POLICY, useValue: policyFromConfig(config) },
    AuthService,
    SubscriptionsService,
    WorkflowValidator,
    WorkflowsService,
    ExecutorService,
  ],
})
export class AppModule {}
