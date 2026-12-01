# 0002. Application server in TypeScript with NestJS

- **Status:** Proposed (becomes Accepted once the consolidated matrix confirms it, T15)
- **Date:** 2026-12-01
- **Deciders:** Moïse (owner), Alexis, Murchid, Pacome
- **Informed by:** [`spikes/DISTANCE.md`](../../spikes/DISTANCE.md),
  [`decision/matrix.md`](../../decision/matrix.md),
  [`docs/tech-selection/backend.md`](../tech-selection/backend.md)

## Why this deserved a record

Every other server decision (the node interface for ENG-EXT, the hook
scheduler, OAuth2 libraries, the ORM, the test tooling, the Docker image)
follows from it, and it is the most expensive decision to reverse: changing it
after the MVP means rewriting the whole server.

## Context

The application server holds all business logic: autonomous hooks, the
workflow engine, local + OIDC login, delegated OAuth2, the OpenAPI contract
and service discovery. Two members work on it, and the two clients are built
in parallel against its OpenAPI description. Three candidates nobody in the
team had shipped were spiked under the same 90-minute timebox: FastAPI, Go
`net/http`, NestJS. In the matrix, FastAPI and NestJS tie (52/70) and Go
follows (50/70), on Moïse's and Murchid's tables.

## Options considered

| Option | Why it was attractive | Why we did not take it |
| ------ | --------------------- | ---------------------- |
| Python + FastAPI | OpenAPI and Swagger UI built in, schema from one type annotation; Authlib and SQLAlchemy are mature | Background hooks need a scheduler that no one ran in the spike, and it adds a third language next to the React web client and the Kotlin mobile client |
| Go standard library | Zero dependencies, 7.9 MB static binary, no banner, `405` on wrong method: the best security and packaging evidence | The OpenAPI description would be a second artefact (`oapi-codegen` or `swaggo`) to keep in sync with the code, which is the drift the subject tests for |
| TypeScript + NestJS | Spec and UI generated from code; scheduled jobs observed running next to the HTTP server; same language as the web client | — (chosen) |

## Decision

We build the application server in TypeScript with NestJS 12 on Node.js 22,
with `@nestjs/swagger` for the OpenAPI description and `@nestjs/schedule` for
polling hooks.

## Consequences

### Positive

- The OpenAPI description comes from the same DTO classes the controllers use,
  so there is no second source to drift.
- Polling hooks run in-process with a first-party module, without a broker.
- The React web client and the server share a language: the spec can generate
  the web client's TypeScript types, and every member can read a server pull request.
- NestJS modules and providers give ENG-EXT a natural shape: one module per
  service, registered at start-up.

### Negative — at least one, and it must be real

- **98 packages for one route.** Our supply chain is the largest of the three
  candidates. We accept it, and pay for it with SEC-DEPS: `npm audit` in CI
  with a blocking severity threshold, and a committed lock file.
- **Unsafe-ish defaults to override on day one:** `X-Powered-By: Express`, a
  `404` instead of `405` on a wrong method, 60 s / 300 s timeouts. `helmet`, an
  explicit CORS allow list and shorter timeouts go in the first server commit.
- **Response schemas are not free:** every response needs a DTO class with
  decorators, or the spec shows an empty schema. The OpenAPI conformance tests
  (WBS F8) are what catches a forgotten one.
- **Concepts before code:** modules, providers and dependency injection are a
  learning cost for whoever joins the server, larger than Go's or FastAPI's.

### Neutral

- PostgreSQL 17 (persistence selection) works with any of the three; the ORM
  choice is a separate decision.

## Revisit this if

- The consolidated matrix puts FastAPI clearly ahead, or a divergence above 2
  points shows the team was not judging the same thing.
- A hand-made re-run of the NestJS spike shows the framework concepts cost a
  human far more than the timebox suggests.
- SEC-DEPS reports a high-severity vulnerability in the NestJS tree with no fix.

If superseded, this record gets the status `Superseded by NNNN` and a link to
the new one; it is not deleted.
