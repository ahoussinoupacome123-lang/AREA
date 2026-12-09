import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config/config';
import { buildOpenApi, configureApp, serveOpenApi } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get<AppConfig>(APP_CONFIG);
  configureApp(app, config);
  serveOpenApi(app, buildOpenApi(app));

  // Shorter than Node's defaults (60 s / 300 s): a slow client is dropped sooner.
  const server = app.getHttpServer();
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;

  await app.listen(config.port, '0.0.0.0');
  Logger.log(`AREA server on :${config.port} — OpenAPI UI at /api/v1/docs`, 'Bootstrap');
}

bootstrap();
