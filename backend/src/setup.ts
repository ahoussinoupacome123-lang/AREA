// Everything applied to the HTTP app, shared by main.ts, the OpenAPI export
// and the tests — so what the tests check is what production runs.

import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Express, Request, Response } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/config';
import { validationPipe } from './common/validation';
import { ErrorDetail, ErrorEnvelope } from './common/api-docs';

export const API_PREFIX = 'api/v1';

export function configureApp(app: INestApplication, config: AppConfig): void {
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by'); // backend.md §5: do not advertise the framework
  express.set('trust proxy', 'loopback'); // rate limiting sees the real client IP behind Compose

  // Liveness outside the versioned prefix, kept for spikes/check.sh and the
  // first client skeletons (`${address}/ping`). Not part of the contract.
  express.get('/ping', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.use(
    helmet({
      // Swagger UI needs inline styles and scripts; the API itself serves JSON only.
      contentSecurityPolicy: {
        directives: { 'script-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:', 'validator.swagger.io'] },
      },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsOrigins, // explicit allow list, never "*"
    credentials: true, // the web client sends the refresh cookie
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(validationPipe);
  app.enableShutdownHooks();
}

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('AREA application server')
      .setVersion('0.1.0')
      .setDescription(
        'Generated from the server code: **the single source of truth** for what endpoints exist ' +
          '(docs/api-contract.md, section 1). Conventions — snake_case, UUID v4, ISO 8601 UTC, the error ' +
          'envelope, cursor pagination — are in that contract.\n\n' +
          'Every error carries a stable `error.code`. Clients translate the code and never show `message`.',
      )
      .addServer('/', 'This server')
      .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'The 15-minute access token (contract 8.1)' })
      .addTag('discovery', 'What this server can do (M9)')
      .addTag('auth', 'Local accounts, sessions and refresh (M13); OIDC (F1)')
      .addTag('services', "The user's third-party subscriptions (M21)")
      .addTag('workflows', 'Create, validate, list, enable, disable (M17)')
      .addTag('runs', 'What the workflows actually did (M18)')
      .build(),
    { extraModels: [ErrorEnvelope, ErrorDetail] },
  );
  return doc;
}

export function serveOpenApi(app: INestApplication, doc: OpenAPIObject): void {
  // UI at /api/v1/docs, raw description at /api/v1/docs-json.
  SwaggerModule.setup(`${API_PREFIX}/docs`, app, doc, { jsonDocumentUrl: `${API_PREFIX}/docs-json` });
}
