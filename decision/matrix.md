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
| --------- | ------ | ---------- | ----- | --------- |
| OpenAPI contract | 3 | 5 | 2 | 4 |
| Hooks running in the background | 3 | 3 | 5 | 5 |
| Security defaults | 3 | 3 | 4 | 3 |
| OAuth2/OIDC and PostgreSQL libraries | 2 | 5 | 4 | 5 |
| Team familiarity | 2 | 2 | 2 | 5 |
| Docker packaging | 1 | 3 | 5 | 2 |
| **Weighted total** | | **50** | **50** | **58** |

**What my scores are worth, stated before the scores are used.** I ran the
front-end PoC, not the back-end spikes. Criteria 1 to 3 I scored from the
evidence in the three `SPIKE.md` files and from `backend.md`, not from having
sat in front of the servers myself. Criteria 4 to 6 I can defend first-hand.
That is why my spread is wider than Murchid's and Moïse's: I am scoring the
*consequences for the web client*, which is the seat I actually occupy.

Why, in one line per score that is not obvious:

- **OpenAPI (FastAPI 5, NestJS 4, Go 2):** this criterion is my interface to the
  server, so I weight what it costs *me* to consume. FastAPI generates the
  description from the code with nothing to maintain. NestJS generates it too,
  but from decorators someone has to keep correct — and the NestJS spike already
  hit a version conflict on `@nestjs/swagger`, which is exactly the failure mode
  of a generated artefact with its own dependency. Go means a second artefact
  maintained by hand, and the client would be coding against a description that
  can silently disagree with the server.
- **Hooks (Go 5, NestJS 5, FastAPI 3):** I did not observe any of these myself.
  I am taking Moïse's and Murchid's observation that NestJS scheduling ran, and
  the documented fact that Python needs APScheduler or a worker.
- **Security defaults (Go 4, FastAPI 3, NestJS 3):** I score NestJS one point
  above the other two, and I should say why rather than let it look like
  carelessness. `X-Powered-By: Express` and a path echoed in a 404 are real, but
  from the browser side they change nothing an attacker can use against the web
  client — unlike CORS, token storage and the OAuth2 redirect, which all three
  candidates leave to us anyway. What does worry me is the **98-package tree**:
  SEC-DEPS is mine, so that tree is a report I personally have to read and
  accept. That is the part of this score I would defend hardest.
- **Team familiarity (NestJS 5, FastAPI 2, Go 2):** my highest score anywhere,
  and the most self-interested, so it needs the clearest justification. The web
  client is React + TypeScript. With NestJS the server speaks my language: I can
  read it, review it, and share generated types from one OpenAPI description
  instead of two type systems. With FastAPI we carry three languages across
  three codebases (TypeScript, Python, Kotlin) with four people. That is not a
  judgement about Python; it is a judgement about a six-week schedule.
- **Docker packaging (Go 5, FastAPI 3, NestJS 2):** 98 packages and a 49 MB
  `node_modules` go into the image. Weighted 1, so it changes nothing, but it is
  the one place my preferred option is clearly worst and it should be visible.

**Where my total differs from the others, and what it does not mean.** I put
NestJS at 58 against 52 and 53. Nothing in my table disagrees with theirs by
more than two points on any single criterion — the gap is accumulated, not a
dispute. The honest reading is that the three of us agree on the evidence and
differ on how much the team's own language is worth, which is a question about
us and not about the frameworks.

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
| --------- | ------ | ---------- | ----- | --------- |
| OpenAPI contract | 3 | 4 | 2 | 4 |
| Hooks running in the background | 3 | 3 | 3 | 5 |
| Security defaults | 3 | 3 | 4 | 2 |
| OAuth2/OIDC and PostgreSQL libraries | 2 | 4 | 4 | 4 |
| Team familiarity | 2 | 2 | 2 | 4 |
| Docker packaging | 1 | 3 | 5 | 2 |
| **Weighted total** | | **45** | **44** | **51** |

Why, in one line per score that is not obvious (evidence in
[`spikes/DISTANCE.md`](../spikes/DISTANCE.md) and my
[`spikes/go/SPIKE.md`](../spikes/go/SPIKE.md)):

- **Hooks (NestJS 5, Go 3, FastAPI 3):** the lowest Go score of the four
  tables, and on my own spike. NestJS is the only run where a background job was
  *seen* ticking next to the HTTP server (3 ticks in 3.5 s). My Go run never
  started a `time.Ticker`; FastAPI never started APScheduler. Both are claims,
  so both get the same 3.
- **OpenAPI (FastAPI 4, NestJS 4, Go 2):** both FastAPI and NestJS served a
  description and a UI, and both gave an empty body schema until a type is
  declared (cross-check), so neither reaches the 5 of "no second source".
  FastAPI is cheaper to fix (one annotation against a DTO class), not enough
  for a full point. Go serves nothing: the spec would be a second artefact.
- **Security (Go 4, FastAPI 3, NestJS 2):** observed on my run: no `Server`
  banner, `nosniff`, CORS closed, zero dependencies; but **no timeouts by
  default** (Slowloris), hence not 5. NestJS leaks `X-Powered-By`, echoes the
  path in its 404 and pulls 98 packages.
- **Libraries (4 for all):** no spike tried an OAuth2 or PostgreSQL library.
  All three ecosystems have maintained ones, so the criterion does not
  separate the options on what we observed.
- **Familiarity (NestJS 4, Go 2, FastAPI 2):** I had never used Go before the
  spike, and no one in the team had shipped Go or Python. NestJS gets 4, not 5:
  the team knows TypeScript, not the framework.
- **Docker (Go 5, FastAPI 3, NestJS 2):** observed: a 7.9 MB static binary
  against 14 Python packages plus an interpreter, and 98 Node packages (49 MB).

## Divergences above 2 points

All four tables are in. Nothing exceeds the two-point threshold that makes a
score gap a formal finding, but three differences are worth recording,
because a table left empty would mean we either did not look or did not score
independently.

| Criterion | Option | Who scored low | Who scored high | What we found out |
| --------- | ------ | -------------- | --------------- | ----------------- |
| Team familiarity | C: NestJS | Moïse (3) | Pacome (5) | Spread of 2, at the threshold. Not a disagreement about NestJS but about what a shared language is worth. It is the whole reason Pacome totals 58 against 51 to 53 |
| Hooks running in the background | B: Go | Alexis (3) | Moïse, Murchid and Pacome (5) | Spread of 2, at the threshold. Not a different opinion of Go but a different rule: Alexis scored only what a spike showed running, and no Go run started a timer. The three others scored what Go is known to offer |
| Security defaults | C: NestJS | Moïse, Murchid and Alexis (2) | Pacome (3) | Spread of 1, but the *reasoning* diverges more than the number: Murchid weights the leaky defaults heavily because the phone reaches the server over a user-typed address; Pacome weights the 98-package tree instead, because SEC-DEPS is his. Same option, two different risks |


An empty table here would be suspicious: four people scoring six criteria the
same way without talking means either they talked, or the criteria do not
discriminate.

## Consolidated result

| Option | Pacome | Moïse | Murchid | Alexis | Average (4 in) |
| ------ | ------ | ----- | ------- | ------ | -------------- |
| A: FastAPI | 50 | 52 | 52 | 45 | 49.8 |
| B: Go | 50 | 50 | 50 | 44 | 48.5 |
| C: NestJS | **58** | 52 | 53 | 51 | **53.5** |

**Reading with all four members in.** FastAPI and Go sit inside two points, so
between those two **the total decides nothing**. NestJS is 3.7 points clear on
the average. With three tables in, that gap came entirely from Pacome's
familiarity score; it no longer does: without Pacome's table, NestJS still
leads by 2.3 (52.0 against 49.7). What all four tables agree on:

- **Go loses on the OpenAPI contract** (2 from all four of us). The description is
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
reaches the phone. Same score, different risk reading.

**The second divergence, now that Pacome has scored.** Team familiarity for
NestJS: Moïse 3, Murchid 4, Pacome 5. A spread of two, so not a finding by our
own rule — but it is the single criterion that produces Pacome's 58 against the
other two totals of 52 and 53. It is worth naming because it is not a
disagreement about NestJS. It is a disagreement about how much it is worth that
the server speaks the same language as the web client, and the member who owns
the web client is the one who scores it highest. Alexis's table is the one that
settles whether that is a shared view or one seat's view.
