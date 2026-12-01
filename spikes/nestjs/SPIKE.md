# Spike: TypeScript + NestJS

| Field | Value |
| ----- | ----- |
| Technology | NestJS 12.6.3 on Express 5 (`@nestjs/platform-express`), TypeScript 5.9.3, Node.js 22 |
| Run by | Moïse (AI-assisted run, see "Honesty note" below) |
| Date | 2026-12-01 |
| Agreed timebox | 90 minutes, the same for all three spikes |
| Time actually spent | ~1 minute from empty folder to both checks passing (11:55:57 → 11:56:21), then ~10 minutes probing OpenAPI, scheduling and security defaults |
| Had used it before | No |

## How to run it

```sh
cd spikes/nestjs
npm install
npm run build
npm start                    # listens on 8080
PORT=9090 npm start          # listens on 9090
```

## Target reached

| Acceptance criterion | Reached | Notes |
| -------------------- | ------- | ----- |
| Server listening on port 8080 | yes | Default when `PORT` is unset |
| `GET /ping` returns exactly `{"status":"ok"}` | yes | The returned object is serialised as compact JSON, no trailing newline |
| Port read from an environment variable | yes | `process.env.PORT`, verified on 9090 |

Code: [`src/main.ts`](src/main.ts) (24 lines: one controller, one module, one bootstrap).

Evidence:

```
$ npm run build && npm start &
$ ./spikes/check.sh
GET http://localhost:8080/ping
PASS: body is exactly {"status":"ok"}
$ PORT=9090 npm start &
$ ./spikes/check.sh 9090
GET http://localhost:9090/ping
PASS: body is exactly {"status":"ok"}
```

## Where I was when time ran out

Time did not run out. After the target, the rest of the timebox went to the two
weight-3 criteria of `decision/matrix.md` that separate FastAPI and Go, in a
throw-away copy of the spike (not committed, so the spike stays at the target):

1. **OpenAPI.** Adding `@nestjs/swagger` (12 more packages, 3 lines in
   `bootstrap`) served `/docs` (Swagger UI, HTTP 200) and `/docs-json`
   (OpenAPI 3.0.0). **But the generated `/ping` response has no schema:**
   `"responses":{"200":{"description":""}}`. Nest only knows the response shape
   if we declare DTO classes with `@ApiProperty()` decorators or enable the
   Swagger CLI plugin. FastAPI infers it from the type hints.
2. **Background hooks.** Adding `@nestjs/schedule` and one `@Interval(1000)`
   method on a provider gave a polling job that ticked 3 times in 3.5 s while
   the HTTP server kept answering. No external runner.

The next thing to try would have been a DTO with `class-validator` on a `POST`
route, to see whether one class can give validation and the OpenAPI schema at
the same time.

## What consumed the most minutes

| What | Minutes (approx.) |
| ---- | ----------------- |
| `npm install` (98 packages, 49 MB `node_modules`) | 0.1 |
| `tsc` build | < 0.1 |
| **Wrong major version:** the spike was first written against NestJS 11. Installing `@nestjs/swagger` then failed with `ERESOLVE` because its current release requires `@nestjs/core ^12`. Upgrading to 12 and rebuilding | 0.5 |
| Writing controller, module and bootstrap | < 1 |

For a human discovering NestJS, the real cost would be the **concepts**, not the
typing: module, controller, provider, decorator, dependency injection. Three
files' worth of vocabulary for one route, where Go and FastAPI need none.

## What I would need to go further

- **OpenAPI:** `@nestjs/swagger` plus DTO classes (or the Swagger CLI plugin), so
  the spec describes request and response bodies, errors included.
- **Validation:** `class-validator` + `class-transformer` with a global
  `ValidationPipe`.
- **Hooks:** `@nestjs/schedule` for in-process polling (observed working).
- **Persistence:** `pg` with a query builder or an ORM (Prisma, TypeORM or
  Drizzle) and its migrations, see `docs/tech-selection/persistence.md`.
- **OAuth2 / OIDC:** `openid-client` (certified OIDC library) or Passport strategies.
- **Tests:** Jest with `@nestjs/testing` and `supertest`.
- **Security headers:** `helmet`.

## Surprises

- **The major version moved under us.** Code written from memory targeted
  NestJS 11, the ecosystem is on 12. Plugins pin the major version as a peer
  dependency, so a stale version is caught at install time rather than at run
  time — but it is caught.
- **OpenAPI is generated but not free.** The route appears automatically, its
  body shape does not. Less than FastAPI, much more than Go's standard library.
- **Scheduling is a first-party module.** Polling hooks need no external
  component, which was Go's advantage in the matrix.
- **A wrong method is a 404, not a 405.** `POST /ping` answers
  `404 Cannot POST /ping`, where Go answers `405` with an `Allow` header.

## Security notes

Observed with `curl` on the running spike:

- **CORS is closed by default:** a request with `Origin: http://evil.example`
  gets no `Access-Control-Allow-*` header. We will need `app.enableCors()` with
  an explicit origin list, never `*`.
- **`X-Powered-By: Express` is sent on every response**, revealing the
  framework. Remove it (`app.disable('x-powered-by')` or `helmet`).
- **Unknown routes return JSON with no stack trace**
  (`{"message":"Cannot GET /nope","error":"Not Found","statusCode":404}`). The
  message echoes the requested path back to the client.
- **Timeouts:** Node 22's HTTP server has a default `headersTimeout` of 60 s and
  `requestTimeout` of 300 s, so a slow client is eventually dropped. That is
  better than Go's `http.ListenAndServe` (no timeout at all) but too generous
  for production.
- **Dependency tree:** 98 packages for one route (Go: 0, FastAPI: 2 direct).
  `npm audit --omit=dev` reports 0 vulnerabilities today, but every one of those
  packages is something SEC-DEPS will have to watch.
- The port, and later secrets, come from the environment; nothing is read from
  files in the repository.

## Honesty note

This run was written by an AI assistant at Moïse's request, so the "~1 minute"
measures the assistant, not a human discovering NestJS. The security and
OpenAPI observations are real outputs of the running server. Before the
defence, Moïse should run the spike again by hand within the agreed timebox and
replace the time figures with his own, because the jury asks what consumed the
minutes.
