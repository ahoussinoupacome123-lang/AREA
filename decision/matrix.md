# Weighted decision matrix: back-end technology

- **Collected by:** Murchid
- **Options:** the three back-end spikes in [`../spikes/`](../spikes/)
  - **A: Python + FastAPI** ([`spikes/fastapi/`](../spikes/fastapi/SPIKE.md))
  - **B: Go, standard library** ([`spikes/go/`](../spikes/go/SPIKE.md))
  - **C: TypeScript + NestJS** ([`spikes/nestjs/`](../spikes/nestjs/SPIKE.md))

## Protocol

1. The criteria and weights below are locked **before** anyone scores.
2. Each member fills their own table **alone, without discussing**, scoring every
   option from 1 to 5 per criterion.
3. Only then we compare. Every criterion where two members differ by more than
   2 points is a **finding**: it means we are not evaluating the same thing, and
   it is written down below.

## Criteria and weights (locked on 2026-12-01)

Weights: **3** = can sink a milestone on its own, **2** = costs us days,
**1** = nice to have.

| # | Criterion | Weight | What a 5 means | What a 1 means |
| - | --------- | ------ | -------------- | -------------- |
| 1 | OpenAPI contract | 3 | The OpenAPI description and a browsable UI come from the code, with no second source to keep in sync | The description must be written and maintained by hand next to the code |
| 2 | Hooks running in the background | 3 | Scheduled polling and long-running work are native and simple to reason about | Needs an external job runner just to run a timer |
| 3 | Security defaults | 3 | Safe defaults (CORS closed, no banner, timeouts), small dependency tree to audit | Unsafe defaults we must remember to change, large dependency tree |
| 4 | Libraries for OAuth2/OIDC and PostgreSQL | 2 | Maintained, widely used libraries for both | We would write protocol code ourselves |
| 5 | Team familiarity | 2 | Someone in the team can unblock the others on day one | Everyone learns from zero |
| 6 | Docker packaging | 1 | Small image, few build steps | Large image, fragile build |

Maximum weighted total: 5 × 14 = **70**.

## Individual scores

### Murchid

| Criterion | Weight | A: FastAPI | B: Go | C: NestJS |
| --------- | ------ | ---------- | ----- | --------- |
| OpenAPI contract | 3 | 5 | 2 | 4 |
| Hooks running in the background | 3 | 3 | 5 | 5 |
| Security defaults | 3 | 3 | 4 | 2 |
| OAuth2/OIDC and PostgreSQL libraries | 2 | 5 | 4 | 5 |
| Team familiarity | 2 | 3 | 2 | 4 |
| Docker packaging | 1 | 3 | 5 | 2 |
| **Weighted total** | | **52** | **50** | **53** |

Why, in one line per score that is not obvious:

- **OpenAPI:** FastAPI served `/openapi.json` and `/docs` with no code. Go needs
  `oapi-codegen` or `swaggo`, so a second artefact to keep in sync.
- **Hooks:** goroutines and `time.Ticker` cover polling with no extra
  component; in Python we would add APScheduler or a worker.
- **Security:** Go showed no `Server` banner and sends `nosniff`, but has **no
  timeouts by default** (Slowloris). FastAPI leaks `server: uvicorn` and
  exposes `/docs` publicly by default. Both keep CORS closed.
- **Docker:** Go builds one static binary of about 8 MB (`FROM scratch`); Python
  needs an interpreter image and a dependency install. NestJS ships 98 packages
  and a 49 MB `node_modules` into the image, so it scores lowest here.
- **NestJS security (2):** the only candidate that **leaks its framework on
  every response** (`X-Powered-By: Express`) and **echoes the requested path
  back** in its 404 body. With 98 packages for one route, it also has by far the
  largest tree to audit. All of it is fixable, but it is the only one where the
  defaults work against us.
- **NestJS familiarity (4):** the one place it clearly wins for me. The team
  knows TypeScript, the web client is React, and the mobile client is the only
  codebase that shares nothing either way — so my 4 is about the team, not me.

**Where I disagree with Moïse, and why it matters.** We both total NestJS
against FastAPI within a point, but we got there from opposite directions: he
scores NestJS security 2 and accepts it as "closable with configuration", while
I weight the same 2 more heavily because the mobile client talks to this server
over a user-typed address, so a leaky default is a default the phone inherits.
We agree on the decision; we should not pretend we agree on the risk.

### Pacome

| Criterion | Weight | A: FastAPI | B: Go | C: NestJS |
| --------- | ------ | ---------- | ----- | ---------------- |
| OpenAPI contract | 3 | | | |
| Hooks running in the background | 3 | | | |
| Security defaults | 3 | | | |
| OAuth2/OIDC and PostgreSQL libraries | 2 | | | |
| Team familiarity | 2 | | | |
| Docker packaging | 1 | | | |
| **Weighted total** | | | | |

### Moïse

| Criterion | Weight | A: FastAPI | B: Go | C: NestJS |
| --------- | ------ | ---------- | ----- | --------- |
| OpenAPI contract | 3 | 5 | 2 | 4 |
| Hooks running in the background | 3 | 3 | 5 | 5 |
| Security defaults | 3 | 3 | 4 | 2 |
| OAuth2/OIDC and PostgreSQL libraries | 2 | 5 | 4 | 5 |
| Team familiarity | 2 | 3 | 2 | 3 |
| Docker packaging | 1 | 3 | 5 | 3 |
| **Weighted total** | | **52** | **50** | **52** |

Why, in one line per score that is not obvious (evidence in
[`spikes/DISTANCE.md`](../spikes/DISTANCE.md) and
[`docs/tech-selection/backend.md`](../docs/tech-selection/backend.md)):

- **OpenAPI:** NestJS served a spec and a UI, but `/ping` had an empty body
  schema until a DTO class is declared; FastAPI's was empty too, but one return
  type fixes it. Hence 5 against 4.
- **Hooks:** `@nestjs/schedule` ran next to the HTTP server in the NestJS
  probe; FastAPI needs a scheduler nobody ran.
- **Security:** NestJS sends `X-Powered-By: Express` and pulls 98 packages for
  one route. It does have default header/request timeouts, which Go lacks.

### Alexis

| Criterion | Weight | A: FastAPI | B: Go | C: NestJS |
| --------- | ------ | ---------- | ----- | ---------------- |
| OpenAPI contract | 3 | | | |
| Hooks running in the background | 3 | | | |
| Security defaults | 3 | | | |
| OAuth2/OIDC and PostgreSQL libraries | 2 | | | |
| Team familiarity | 2 | | | |
| Docker packaging | 1 | | | |
| **Weighted total** | | | | |

## Divergences above 2 points

To fill once the four tables are in.

| Criterion | Option | Who scored low | Who scored high | What we found out |
| --------- | ------ | -------------- | --------------- | ----------------- |
| | | | | |

An empty table here would be suspicious: four people scoring six criteria the
same way without talking means either they talked, or the criteria do not
discriminate.

## Consolidated result

| Option | Pacome | Moïse | Murchid | Alexis | Average |
| ------ | ------ | ----- | ------- | ------ | ------- |
| A: FastAPI | | 52 | 52 | | |
| B: Go | | 50 | 50 | | |
| C: NestJS | | 52 | 53 | | |

**Reading with two members in (Moïse and Murchid).** Three options inside three
points, so **the total decides nothing**. What the two tables agree on:

- **Go loses on the OpenAPI contract** (2 from both of us). The description is
  our contract with the web and Android clients, and Go is the only candidate
  where it is a second artefact to keep in sync by hand.
- **NestJS and FastAPI split the two remaining weight-3 criteria.** NestJS ran
  a background job while still answering HTTP, which FastAPI did not; FastAPI
  has the safer defaults, where NestJS leaks `X-Powered-By`, echoes the path in
  its 404 and pulls 98 packages.

**The divergence to discuss, not to average away.** Moïse and I scored NestJS
security identically (2) and drew opposite conclusions: he accepts it as
closable with `helmet` and a CORS list; I weight it harder because the Android
client reaches this server over an address the user types, so a leaky default
reaches the phone. Same score, different risk reading. That belongs in the
divergence table above once Pacome and Alexis have scored.
