# AREA application server

NestJS 12 on Node.js 22 ([ADR 0002](../docs/adr/0002-backend-stack-nestjs.md)).
Owner: Moïse. Conventions: [`docs/api-contract.md`](../docs/api-contract.md).

## Run it

```sh
cd backend
npm ci
npm run build
npm start                      # http://localhost:8080
```

| URL | What |
| --- | ---- |
| `GET /api/v1/ping` | `{"status":"ok"}` |
| `GET /api/v1/docs` | **OpenAPI UI** (browsable) |
| `GET /api/v1/docs-json` | OpenAPI description (JSON) — the contract |
| `GET /api/v1/about.json` | The connector catalogue |
| `GET /ping` | Legacy liveness for `spikes/check.sh` and the first client skeletons. Not in the contract |

Every setting comes from the environment: see [`.env.example`](.env.example).
In production (`NODE_ENV=production`) the server **refuses to start** without a
`JWT_SECRET` of at least 32 characters.

With Docker: `docker build -t area-server .` — the root `docker-compose.yml` (M2,
Alexis) builds this image.

## The OpenAPI description

It is **generated from the code** (`@nestjs/swagger` decorators on the DTOs and
controllers). Nobody edits it by hand. A copy is committed in
[`docs/openapi.json`](docs/openapi.json) so the clients can generate their types
without a running server:

```sh
npm run build && npm run openapi:export   # rewrites docs/openapi.json
```

A test fails if the committed copy and the served description differ, so a
change of contract can never be merged silently.

Murchid's [`openapi-v0-proposal.yaml`](docs/openapi-v0-proposal.yaml) was the
starting point: the generated description has **the same 22 operations**. The
differences are listed in
[`docs/openapi-v0-changes.md`](docs/openapi-v0-changes.md).

## Tests

```sh
npm test      # compiles, then node --test: unit + end-to-end, 21 tests
```

Node's own test runner is used, not Jest: NestJS 12 ships as ES modules, which
Jest cannot load on Node 22. It also removed 284 development packages.

## Layout

```
src/
  main.ts, setup.ts        bootstrap: helmet, CORS allow list, /api/v1, OpenAPI
  config/                  every setting from the environment
  common/                  error envelope (codes), validation, pagination
  auth/                    M13 — register, confirm, login, refresh, logout, guard
  nodes/                   M16 — ENG-EXT: node interface, registry, connectors/
  discovery/               M9  — about.json, generated from the registry
  workflows/               M17 validator, M18 executor, CRUD, runs
  services/                M21 — OAuth2 subscription flow, /services
test/                      end-to-end tests
```

## Status of the MVP tasks

| Task | State | Notes |
| ---- | ----- | ----- |
| M1 skeleton, env config, ping | Done | Dockerfile included |
| M8 OpenAPI v0 | **Frozen** | 22 operations, generated, exported |
| M9 about.json | Done | Generated from the registry, `schema_version` 1.1 |
| M13 local auth | Done | scrypt hashing, 15-min JWT, rotating refresh token, cookie for web / body for Android, rate limit on `/auth/*` |
| M16 node interface + registry | Done | 5 services, 4 Actions, 7 REActions, 3 conditions declared |
| M17 structural validation | Done | One implementation, also behind `POST /workflows/validate` |
| M18 executor | Done | Data-only substitution, `RUN_MISSING_VALUE`, per-node outcomes |
| M21 OAuth2 subscription | Done, **untested against real providers** | Needs client ids in `.env`; tested end to end with a fake provider |
| Storage | **In memory** | Swapped for PostgreSQL by Alexis's M11: four lines in `app.module.ts` |
| REActions' behaviour | Declared, not implemented | Each throws `NOT_IMPLEMENTED` until M22 (Murchid) |
| Hooks (polling) | Not started | M19 (Alexis) calls `ExecutorService.run()` |
| OIDC login | Routes frozen, answer `501` | F1 |
