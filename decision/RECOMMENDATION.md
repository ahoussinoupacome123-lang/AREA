# Stack recommendation

> **250 to 300 words.** Written after the spikes and the matrix, not before.

> **DRAFT (Moïse, 2026-12-01).** Written from Murchid's and Moïse's tables.
> The back-end line and the disagreement must be confirmed once Pacome's and
> Alexis's tables are in the matrix (T15).

## Our chosen stack

| Layer | Choice | Version |
| ----- | ------ | ------- |
| Front-end (web) | React + Vite | React 18.3, Vite 5.4 |
| Mobile (Android) | Kotlin + Jetpack Compose | see `docs/tech-selection/mobile.md` |
| Back-end | TypeScript + NestJS | NestJS 12, Node.js 22 |
| Persistence | PostgreSQL | 17 |

## The two criteria that actually drove the decision

1. **Background hooks.** Hooks are the engine of AREA: they must run with no
   client open. NestJS is the only candidate where we saw a scheduled job run
   next to the HTTP server (`@nestjs/schedule`, three ticks in 3.5 s). FastAPI
   needs a scheduler nobody ran.
2. **The OpenAPI contract.** Three codebases are built in parallel against one
   spec. NestJS generates it from the code, as FastAPI does; Go would need a
   second artefact to keep in sync. Without this criterion, Go would win on
   security.

## One trade-off we are knowingly accepting

**The cost:** NestJS has the weakest security defaults of the three: 98
packages for one route and an `X-Powered-By: Express` banner. Every package is
supply chain we must watch.

**How we intend to survive it:** `helmet`, a CORS allow list and shorter
timeouts from the first server commit, a committed lock file, and SEC-DEPS
blocking any high-severity finding in CI.

## One disagreement inside the team, and how it was settled

*(To fill after T15, from the "Divergences above 2 points" table. Candidate,
if it shows up: whether FastAPI's OpenAPI really "comes for free". Murchid's
spike says yes; the cross-check in `spikes/DISTANCE.md` found an empty body
schema in both FastAPI and NestJS. Settled by evidence: both need declared
response types, so the gap is one annotation, not a free contract.)*

---

*Word count: ~210 / 250-300 (before the disagreement paragraph, which brings it to ~260)*
