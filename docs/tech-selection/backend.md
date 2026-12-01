# Back-end technology selection

- **Owner:** Moïse
- **Date:** 2026-12-01
- **Status:** **Accepted** — confirmed against the consolidated matrix ([`../../decision/matrix.md`](../../decision/matrix.md)) on 2026-12-01.
- **Practical evidence:** the three timeboxed spikes in `spikes/` and `spikes/DISTANCE.md`

> The subject requires each selection document to compare **several**
> technologies against relevant criteria **including security**, to document the
> comparison performed, and to conclude with a concise justified choice
> **supported with practical evidence, such as exploratory code**.
>
> A comparison copied from a blog is not evidence. Only what we ran ourselves is.

## 1. What we actually need

| Requirement | Why it matters here |
| ----------- | ------------------- |
| Serve an **OpenAPI description and a browsable UI** that match the code | It is the contract between three codebases built in parallel; a test fails when spec and implementation disagree |
| Run **hooks in the background** with no client open | Actions must be detected autonomously, on a schedule, without treating the same event twice |
| **Safe HTTP defaults** and an auditable dependency tree | The server holds every user's third-party tokens; SEC-AUTH and SEC-DEPS are selected |
| Mature **OAuth2 / OIDC** and **PostgreSQL** libraries | Local + OIDC login and delegated OAuth2 are in the common base; PostgreSQL is our persistence choice |
| A **node interface** others can implement (ENG-EXT) | At least 5 services and 10 Actions/REActions, written by several members |
| **Docker Compose** packaging | The whole product must build and run reproducibly |
| **API server only**, no full-stack framework | The subject strongly discourages full-stack frameworks; the web client is a separate SPA |
| Two people working on it (Moïse, Alexis), others able to review | "Owner does not mean alone": every member must be able to explain the server |

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| Python + FastAPI (Uvicorn) | FastAPI 0.165.0, Uvicorn 0.55.0 | Murchid | [`spikes/fastapi/`](../../spikes/fastapi/SPIKE.md) |
| Go, standard library `net/http` | Go 1.26.8 | Alexis | [`spikes/go/`](../../spikes/go/SPIKE.md) |
| TypeScript + NestJS (Express adapter) | NestJS 12.6.3, Node.js 22 | Moïse | [`spikes/nestjs/`](../../spikes/nestjs/SPIKE.md) |

Full-stack frameworks (Next.js, Nuxt, Django with templates) were not
considered, for the boundary reason above.

## 3. Criteria

The same criteria and weights as [`decision/matrix.md`](../../decision/matrix.md),
locked on 2026-12-01 before anyone scored.

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| OpenAPI contract | 3 | A hand-kept spec drifts from the code, and the subject tests for that drift |
| Hooks running in the background | 3 | Hooks are the heart of the product and must run with no client open |
| Security defaults | 3 | Required by the subject; we store delegated tokens for every user |
| OAuth2/OIDC and PostgreSQL libraries | 2 | Writing protocol code ourselves is days of risk |
| Team familiarity | 2 | Someone must be able to unblock the others on day one |
| Docker packaging | 1 | Size and build fragility of the image |

## 4. Comparison

Scores from 1 to 5, Moïse's own reading, each tied to an observation in the
spikes or the cross-check of `DISTANCE.md`.

| Criterion | Weight | FastAPI | Go | NestJS | Evidence |
| --------- | ------ | ------- | -- | ------ | -------- |
| OpenAPI contract | 3 | 5 | 2 | 4 | FastAPI and NestJS both served a spec and a UI. Both gave an **empty body schema** for `/ping` (cross-check): FastAPI closes it with one return-type annotation, NestJS needs a DTO class with `@ApiProperty()`. Go needs `oapi-codegen` or `swaggo`, a second artefact. |
| Hooks in the background | 3 | 3 | 5 | 5 | NestJS: `@nestjs/schedule` ticked 3 times in 3.5 s next to the HTTP server (observed). Go: goroutine + ticker, native (claimed, not run). FastAPI: needs APScheduler or a worker (not tried). |
| Security defaults | 3 | 3 | 4 | 2 | All three keep CORS closed. Go: no banner, `nosniff`, 0 dependencies, but **no timeouts**. FastAPI: `server: uvicorn` banner, `/docs` public, 14 packages. NestJS: `X-Powered-By: Express` banner, path echoed in 404 body, **98 packages**; Node 22 has default header and request timeouts. |
| OAuth2/OIDC + PostgreSQL libraries | 2 | 5 | 4 | 5 | FastAPI: Authlib, SQLAlchemy/Alembic. NestJS: `openid-client` (certified OIDC), `pg` with Prisma/TypeORM/Drizzle. Go: `x/oauth2`, `go-oidc`, `pgx` — solid but lower level. |
| Team familiarity | 2 | 3 | 2 | 3 | Nobody has shipped any of the three. The web client is React (`frontend.md`), so with NestJS the web owner can read and review server code. |
| Docker packaging | 1 | 3 | 5 | 3 | Go: one 7.9 MB static binary. FastAPI and NestJS: interpreter/runtime image plus dependencies (NestJS `node_modules`: 49 MB). |
| **Weighted total** | | **52** | **50** | **52** | out of 70 |

**FastAPI and NestJS tie.** Murchid's independent scores also put FastAPI at 52
and Go at 50. The total does not decide; section 7 does.

## 5. Security review

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| FastAPI | CORS closed; neutral 404 `{"detail":"Not Found"}`; `405` on wrong method; `server: uvicorn` header; `/docs` and `/openapi.json` public; binds `0.0.0.0` | Banner leaks the server; a public spec is a map of the API | `server_header=False`; spec public on purpose (subject asks for it); `CORSMiddleware` with an explicit origin list |
| Go `net/http` | CORS closed; plain-text 404 with `nosniff`; `405` with `Allow`; no `Server` header; zero dependencies | **No read/write timeouts** with `ListenAndServe`: slow-client exhaustion | `http.Server{ReadHeaderTimeout, ReadTimeout, WriteTimeout}`; CORS written by hand |
| NestJS | CORS closed; JSON 404 with no stack trace but echoing the path; wrong method answers `404` not `405`; `X-Powered-By: Express`; Node 22 defaults `headersTimeout` 60 s, `requestTimeout` 300 s; **98 packages**, `npm audit`: 0 vulnerabilities today | Banner; a large supply chain to watch; generous timeouts | `helmet` (removes the banner, adds headers); `enableCors` with an allow list; shorter server timeouts; lock file committed and **SEC-DEPS** (`npm audit` in CI with a blocking threshold) |

Common to all three: secrets and the port come from the environment, never
from a file in the repository.

## 6. What we ran ourselves

```
$ cd spikes/nestjs && npm install && npm run build && npm start &
$ ./spikes/check.sh
GET http://localhost:8080/ping
PASS: body is exactly {"status":"ok"}
$ PORT=9090 npm start & ./spikes/check.sh 9090
PASS: body is exactly {"status":"ok"}

$ curl -si -H 'Origin: http://evil.example' localhost:8080/ping | grep -i -E 'access-control|x-powered'
X-Powered-By: Express                         # no Access-Control-* header: CORS closed

# FastAPI spike, cross-check: the free spec has an empty body schema
$ curl -s localhost:8080/openapi.json
..."responses":{"200":{"description":"Successful Response","content":{"application/json":{"schema":{}}}}}...
```

The OpenAPI and scheduling probes on NestJS, and the cross-check of the two
other spikes, are recorded in `spikes/nestjs/SPIKE.md` and `spikes/DISTANCE.md`.

## 7. Decision

**We choose: TypeScript + NestJS 12 on Node.js 22.**

FastAPI and NestJS tie at 52. Each has one weak weight-3 criterion: FastAPI on
background hooks, NestJS on security defaults. We prefer the weakness we can
close with configuration we write once and test: `helmet`, a CORS allow list,
shorter timeouts, and the dependency scan that SEC-DEPS already puts in CI.
Hooks, on the other hand, are the engine of the product, and NestJS is the only
candidate where we saw them running. The tie-breaker is the language: the web
client is React, so the OpenAPI spec can generate its TypeScript types and every
member can review server code. **What we give up:** Go's zero-dependency tree
and small image, and FastAPI's slightly cheaper OpenAPI schemas.

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| FastAPI | Tied on points, but its hooks need a scheduler we did not see running, and it adds a third language to a team already writing JavaScript/TypeScript (React web client) and Kotlin (mobile). |
| Go `net/http` | Best security and packaging, but the OpenAPI contract would be a second artefact to keep in sync, which is the drift the subject tests for. |

## 9. What would make us revisit this

- The consolidated matrix (four individual tables) puts FastAPI clearly ahead,
  or a divergence above 2 points shows we were not judging the same thing.
- A hand-made re-run of the NestJS spike shows the concepts (modules, providers,
  DI) cost a human far more than the 90-minute timebox suggests.
- SEC-DEPS reports a high-severity finding in the NestJS tree with no fix,
  which would turn the 98-package concern into a real cost.
- The OpenAPI conformance tests (WBS F8) show the DTO-based schema drifting
  from the actual responses.
