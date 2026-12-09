// Writes the generated OpenAPI description to backend/docs/openapi.json, so
// both clients can generate their types without a running server
// (contract section 2, rule 1). Run: npm run build && npm run openapi:export
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config/config';
import { buildOpenApi, configureApp } from './setup';

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, app.get<AppConfig>(APP_CONFIG));
  await app.init();
  const out = join(__dirname, '..', 'docs', 'openapi.json');
  writeFileSync(out, JSON.stringify(buildOpenApi(app), null, 2) + '\n');
  await app.close();
  console.log(`wrote ${out}`);
}

main();
