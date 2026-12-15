# AREA: work breakdown structure

- **Owner:** Alexis
- **Date:** 2026-11-30
- **Status:** **Accepted** — reviewed by the team on 2026-12-01. Updated at each
  milestone, with the changes and their reasons recorded under "Updates".
- **Scope:** the whole project: Plan (02/12), MVP (16/12), Final (17/01/2027,
  date given by the subject)
- **Inputs:** subject, `docs/features-selection.md` (12 points), component ownership in `README.md`

> Every task is actionable, scheduled, assigned and has its dependencies
> identified. Durations are in working days (d). One day = one member's day
> on the project. Dates are working days (Mon–Fri).

## Milestones

| Milestone | Date | What must exist |
| --------- | ---- | --------------- |
| Plan | 02/12 | Technology selections, feature selection, architecture questions, task breakdown, method and tools |
| MVP | 16/12 | Reproducibly deployable product. One workflow running end to end with a trigger, two REActions and one condition. First technical documentation, updated plan. Observable progress on ≥ 1/3 of the catalogue points (≥ 4 of 12). |
| Final | 17/01/2027 | Complete product with every selected feature, accessibility audit, final planning, post-mortem, presentation |

## Phase 1 — Plan (30/11 → 02/12)

Tracked task by task in the [team sheet](https://docs.google.com/spreadsheets/d/1t2CYLSRqJYRAUSmKdV9rNjzard8Bkqdwa_uCdwHK23g/edit)
(T01–T34). Its outputs feed phase 2:

| # | Output | Owner | Due |
| - | ------ | ----- | --- |
| P1 | Back-end stack decided (`backend.md`, `RECOMMENDATION.md`) | Moïse | 02/12 |
| P2 | Front-end stack decided (`frontend.md`) | Pacome | 02/12 |
| P3 | Mobile stack decided (`mobile.md`) | Murchid | 02/12 |
| P4 | Persistence decided: PostgreSQL (`persistence.md`) | Alexis | 02/12 |
| P5 | Feature selection validated (12 points) | Alexis | 02/12 |

## Phase 2 — MVP (03/12 → 16/12)

| # | Task | Dur. | Predecessors | Owner | Dates | Done when |
| - | ---- | ---- | ------------ | ----- | ----- | --------- |
| | **Foundations** | | | | | |
| M1 | Server skeleton in the chosen stack, config from environment, `GET /ping` | 0.5 | P1 | Moïse | 03/12 | Runs locally |
| M2 | `docker-compose.yml`: server + PostgreSQL + web, one command to start | 1 | M1, P4 | Alexis | 03–04/12 | `docker compose up` serves the server and the web |
| M3 | `.env.example` with every variable, secrets only from environment | 0.5 | M2 | Alexis | 04/12 | Fresh clone starts from the example file |
| M4 | Web skeleton calling `GET /ping` through Compose | 0.5 | P2, M2 | Pacome | 04/12 | Page shows server status |
| M5 | Android skeleton with configurable server address, builds an APK | 1 | P3 | Murchid | 03–04/12 | APK installs and pings the server |
| M6 | CI: lint + tests + build for server, web, mobile on every pull request | 1 | M1, M4, M5 | Pacome | 07/12 | A failing check is visible on the PR |
| M7 | SEC-DEPS: dependency scan job in the CI with a blocking severity threshold | 0.5 | M6 | Pacome | 08/12 | A known vulnerable dependency fails the PR |
| | **Contract** | | | | | |
| M8 | **OpenAPI v0 frozen**: auth, services/about, workflows CRUD, enable/disable, runs, error schema | 1 | M1 | Moïse | 04–05/12 | Spec served + browsable UI. Clients can code against it. |
| M9 | Discovery endpoint `about.json` schema (versioned) | 0.5 | M8 | Moïse | 07/12 | Schema documented in the spec |
| | **Persistence** | | | | | |
| M10 | Schema v1 + migrations: users, service_connections, workflows, nodes, hook_events, runs | 1 | M2, M8 | Alexis | 05–07/12 | Migrations run on `compose up` |
| M11 | Repository layer used by the server (no SQL in handlers) | 1 | M10 | Alexis | 08/12 | Server tests pass against a real DB |
| M12 | SEC-CRYPTO step 1: tokens encrypted with an authenticated cipher, key from env | 1 | M10 | Alexis | 09/12 | Dump shows ciphertext (rerun of PoC T8) |
| | **Authentication** | | | | | |
| M13 | Local register / confirm / login, password hashing, session or token | 1.5 | M10, M8 | Moïse | 08–09/12 | Covered by tests |
| M14 | Web: register and login screens | 1 | M13 | Pacome | 09–10/12 | Works end to end |
| M15 | Mobile: login screen | 1 | M13, M5 | Murchid | 09–10/12 | Works end to end |
| | **Workflow engine** | | | | | |
| M16 | Node interface (validate, execute, declared keys) + registry at start-up (ENG-EXT) | 1 | M8 | Moïse | 07–08/12 | Interface documented |
| M17 | Structural validation at save (one condition, two branches, no merge, key paths declared) | 1 | M16, M11 | Moïse | 09/12 | Invalid workflows refused with 4xx |
| M18 | Executor: walks the chain, substitutes `{{ }}` as data only, records each run | 1.5 | M17 | Moïse | 10–11/12 | Unit tests on success and missing value |
| M19 | Hook scheduler (polling) + dedup through `hook_events` | 1 | M18, M10 | Alexis | 11–14/12 | Same event never runs twice, survives restart |
| | **Connectors for the MVP workflow** | | | | | |
| M20 | Timer service (Action) + condition node `text.contains` | 0.5 | M16 | Murchid | 10/12 | Registered, appears in `about.json` |
| M21 | OAuth2 subscription flow (generic) + first OAuth service (e.g. Google) | 2 | M12, M13 | Moïse | 10–11/12 | Token stored encrypted, refreshed |
| M22 | Two REActions on real services (e.g. Discord message, Gmail send) | 1.5 | M16, M21 | Murchid | 11–14/12 | Each tested in isolation |
| | **Clients** | | | | | |
| M23 | Web builder v0 (form-based list of steps) from `about.json` | 2.5 | M9, M14 | Pacome | 10–14/12 | Creates the MVP workflow |
| M24 | Mobile: list workflows, enable/disable | 1.5 | M15, M8 | Murchid | 11–14/12 | Toggle reflected server-side |
| | **Selected features started (≥ 4 points observable)** | | | | | |
| M25 | ENG-ADR: ADR 0002 (stack), 0003 (persistence), 0004 (workflow engine) | 0.5 | P1, P4, M18 | Moïse | 14/12 | 3 significant ADRs committed |
| M26 | SYS-BACKUP step 1: scheduled `pg_dump` outside the DB container + restore script | 1 | M10 | Alexis | 14/12 | Destroy + restore demonstrated once |
| M27 | ENG-RETRY step 1: bounded retries with growing delays in the executor | 1 | M18 | Murchid | 15/12 | Provoked failure retried then succeeds |
| | **MVP closing** | | | | | |
| M28 | End-to-end demo workflow: trigger → condition → 2 REActions, run from Compose | 0.5 | M19, M22, M23 | Moïse | 15/12 | Runs without a client open |
| M29 | First technical doc: architecture, workflow model and failure semantics, persistence model | 1 | M18, M10 | Alexis + Moïse | 15/12 | Committed in `docs/` |
| M30 | Updated plan + analysis of changes (this file, "Updates") | 0.5 | all | Alexis | 15/12 | Committed |
| M31 | Fallback recording of the demo + rehearsal | 0.5 | M28 | All | 16/12 | Video stored |

## Phase 3 — Final (after 16/12)

Dated from the MVP (16/12) to the Final (17/01/2027):

| Week | Dates | Working days |
| ---- | ----- | ------------ |
| W+1 | 17/12 → 23/12 | 5 |
| (break) | 24/12 → 03/01 | none planned: end-of-year break, used as slack if a W+1 task slips |
| W+2 | 04/01 → 08/01 | 5 |
| W+3 | 11/01 → 15/01 | 5, ends with the rehearsal; delivery 17/01 |

| # | Task | Dur. | Predecessors | Owner | Dates |
| - | ---- | ---- | ------------ | ----- | ----- |
| | **Common base completion** | | | | |
| F1 | OIDC login (external identity provider) + linking to local accounts | 2 | M13 | Moïse | 17/12 → 23/12 |
| F2 | Remaining services from `docs/services.md`: 5 services (4 OAuth2), A + R = 11 | 5 | M16, M21 | Murchid + Moïse | 17/12 → 08/01 |
| F3 | Meaningful workflow with ≥ 4 reactions demonstrated (W2 "urgent issue escalation") | 0.5 | F2 | Moïse | 04/01 → 08/01 |
| F4 | Builder: data mapping between nodes, condition branches | 3 | M23 | Pacome | 17/12 → 08/01 |
| F5 | Mobile: execution history, feature parity with the web | 3 | M24 | Murchid | 17/12 → 08/01 |
| F6 | i18n: two languages on the whole main flow, web and mobile | 2 + 2 | F4, F5 | Pacome, Murchid | 04/01 → 08/01 |
| F7 | WCAG AA on both clients + accessibility audit report | 2 + 2 | F6 | Pacome, Murchid | 11/01 → 15/01 |
| F8 | OpenAPI conformance tests (spec vs implementation) | 1 | M8 | Moïse | 17/12 → 23/12 |
| F9 | Automated deployment without manual steps | 1 | M6 | Pacome | 04/01 → 08/01 |
| | **Selected features to completion** | | | | |
| F10 | ENG-EXT: last node type added touching only its own files, HOWTOCONTRIBUTE procedure | 1 | F2 | Moïse | 04/01 → 08/01 |
| F11 | SEC-CRYPTO: key rotation doc, tamper detection, no token in logs, evidence note | 2 | M12 | Alexis | 17/12 → 23/12 |
| F12 | SYS-BACKUP: worst-case data loss stated, backups protected (via SEC-CRYPTO) | 1 | M26, F11 | Alexis | 04/01 → 08/01 |
| F13 | SEC-AUTH: redirect allow list, state/replay, PKCE on mobile, rate limits + 429, evidence note | 4 | F1, M15 | Murchid + Moïse | 17/12 → 08/01 |
| F14 | ENG-RETRY: idempotency of side effects, dead letter store + replay | 2 | M27, M11 | Murchid + Alexis | 04/01 → 08/01 |
| F15 | SEC-DEPS: report reachable, accepted findings documented, evidence note | 1 | M7 | Pacome | 04/01 → 08/01 |
| F16 | ENG-ADR: one ADR per member's defended decision, statuses up to date | 1 | M25 | All | 11/01 → 15/01 |
| | **Documentation and defence** | | | | |
| F17 | README (setup, commands, endpoints, artifacts), HOWTOCONTRIBUTE.md | 1 | F10 | Pacome + Moïse | 11/01 → 15/01 |
| F18 | Selected features: where each acceptance criterion is observable | 0.5 | F10–F16 | Alexis | 11/01 → 15/01 |
| F19 | Final planning artifacts reflecting what happened | 0.5 | all | Alexis | 11/01 → 15/01 |
| F20 | Post-mortem | 1 | all | All | 11/01 → 15/01 |
| F21 | Presentation, live demo script, fallback recording, rehearsal | 1.5 | F3, F20 | All | 11/01 → 15/01 |
| F22 | `about.json` publishes a `pattern` and an `example` per parameter, and both builders enforce them | 1 | M9 | Pacome + Moïse | 17/12 → 23/12 |

## Critical path to the MVP

```
P1 back-end stack (02/12) -> M1 skeleton (0.5d) -> M8 OpenAPI v0 frozen (1d)
  -> M16 node interface (1d) -> M17 validation (1d) -> M18 executor (1.5d)
  -> M19 hooks + dedup (1d) -> M28 end-to-end demo (0.5d) -> MVP 16/12
TOTAL: 6.5 working days of 10 available → 3.5 days of slack overall
```

M10 (schema) runs in parallel and joins at M17/M19. A one-day delay on M10
consumes slack but does not move the path.

**Which task moves everything the moment it slips:** P1, the back-end stack
decision. Nothing in phase 2 can start without it, and the OpenAPI contract
(M8) that the three other members code against depends on it.

**Which tasks have slack:** M7 (SEC-DEPS), M25 (ADRs), M26 (backup), M27
(retry), M24 (mobile list): each can slip 2 days without moving the MVP demo,
but each moves the "≥ 4 catalogue points observable" criterion.

**Where two tasks fight over the same person:** Moïse holds M13 (auth), M16–M18
(engine) and M21 (OAuth2) between 08/12 and 11/12. That is the overload of the
plan. Mitigation: Alexis takes M19 (hooks), Murchid takes M20/M22 (connectors),
and M21 is the first task to hand over if M18 is late.

## Parallelism

Clients and server are built in parallel. The OpenAPI description is the contract.

| Blocked member | Waiting on | What unblocks them |
| -------------- | ---------- | ------------------ |
| Pacome (web) | M8 OpenAPI v0, M9 `about.json` | Code against the frozen spec with a mock server until the endpoints exist |
| Murchid (mobile) | M8, M13 | Same: mock from the spec. The login screen can be built before the endpoint. |
| Moïse (engine) | M10/M11 schema and repositories | In-memory repository behind the same interface until M11 lands |
| Alexis (hooks M19) | M18 executor | Hook scheduler and dedup are testable alone against `hook_events` |


### Known gaps carried out of the MVP

Found while getting the MVP working on 14–15/12 and deliberately NOT fixed
before the defence. Each is real, each is explainable, and none is a surprise.

| Gap | Why it matters | Where it goes |
| --- | --- | --- |
| A parameter has no declared format. `Time` accepts "tomorrow", `Weekdays` accepts "monday"; the workflow saves and the trigger then **silently never fires**, because the connector returns "no occurrences" for anything it cannot parse — indistinguishable from "nothing happened yet" | Worse than an error: nothing tells the user. The fix belongs in the catalogue, not the client: hardcoding "Time means HH:MM" would name a connector inside a client built from `about.json` alone | **F22** |
| `discord.send_message` cannot work. It sends the user's OAuth bearer token to `POST /channels/{id}/messages`, which Discord refuses — verified 15/12: 200 from `/users/@me`, 401 from the messages endpoint. It needs the app's **bot** token, a different auth model. The seeded workflows also pass channel *names* where a numeric id is wanted | One of the two REActions M22 counts as done | **F2** |
| `drive.save_attachment` and `notion.create_page` are advertised in `about.json` and throw `NOT_IMPLEMENTED` | A jury that picks one watches it fail | **F2** |
| `effect_claims` exists — table, repository, tests on both storages — and **nothing calls it**. The executor never claims an effect, so the engine's guarantee is *at most once per occurrence*, not *exactly once per node*, and a run interrupted by a crash is not resumed | ENG-RETRY advertises idempotency of side effects; the trigger half (`hook_events`) is real, the REAction half is not | **F14** |
| A workflow stopped by the loop guard carries no reason a client can show — there is no field for one, so it simply appears disabled | The person is not told why their automation stopped | **F14** |
| A 403 meaning "this Google API is not enabled in the project" maps to `SERVICE_NOT_CONNECTED`, so the user is told to reconnect a connection that is fine | Sends someone down the wrong path. Hit on 15/12 testing `calendar.create_event` | **F13** |
| The Android client has no catalogue translation table. Its strings are at parity only because it does not render catalogue names yet | The two-language requirement covers the whole main flow on **both** clients | **F2** |
| OIDC login answers 501, so SEC-AUTH's mobile criteria (redirect handling, authorization-code interception) cannot be shown | 2 catalogue points | **F1**, **F13** |

## Updates

*(A milestone is evidence of progress, not a contract forbidding change.)*

| Date | What changed | Evidence that caused it | Cost |
| ---- | ------------ | ----------------------- | ---- |
| 2026-11-30 | Persistence fixed to PostgreSQL in the plan | `poc/persistence/RESULT.txt` | SQL migrations to maintain (M10) |
| 2026-12-09 | Implementation started on 09/12 instead of 03/12: nothing was pushed between 02/12 and 08/12 | `git log` | The 3.5 days of slack on the critical path are spent. M1–M18 then landed together on 09/12, so the path now waits on M19 (hooks) and M28 (demo) |
| 2026-12-09 | No ORM: the server stores through four repository interfaces, in memory until M11; migrations are plain SQL | `backend/src/*/…repository.ts`, `backend/migrations/` | M11 writes its SQL by hand; no generated migrations. Upside: the schema enforces the contract by itself (`backend/test/schema.test.sql`) |
| 2026-12-10 | The schema is created on the first start of an empty database; the runner that migrates an existing one moves to M11 | `docker-compose.yml` | Until M11, a new migration needs `docker compose down -v` (data lost) or a manual `psql` run |
| 2026-12-10 | Migration 002: a trigger may have any node id, no longer only `trigger` | The server's validator (M16) accepts any id matching `^[a-z][a-z0-9_]{0,39}$`; schema 001 would have refused those workflows | One more migration; 001 is not edited. Caught by writing M11 against the real server types |
| 2026-12-10 | M11 and M12 done: the server stores in PostgreSQL when `DATABASE_URL` is set, OAuth2 tokens encrypted; in memory otherwise | `ops/db/test-repositories.sh` (18 tests on a real database), `npm test` (56, in memory), restart test on the Compose stack | The in-memory mode stays for tests. A connector cannot tell the two apart |
| 2026-12-10 | The server applies the migrations at start-up; the PostgreSQL image no longer creates the schema | `backend/src/persistence/migrations.ts`, `docker-compose.yml`, one line in `backend/Dockerfile` | An existing volume is upgraded by `docker compose up --build`. Removes the `down -v` cost of the row above |
| 2026-12-10 | Migration 003 `effect_claims`: the storage half of F14 (idempotency) brought forward, on Murchid's request | Murchid's spec: a claim written `in_flight` before the provider call, kept 24 h, survives a restart | ~0.5 day of Alexis's W+2 share spent now; the executor side (F14) is still Murchid's. Dead letter store and replay unchanged |
| 2026-12-11 | Final dated: 17/01/2027, Final tasks given dates instead of relative weeks | Plan evaluation: the Final date is in the subject, and "W+1" tasks cannot be tracked | 24/12 → 03/01 planned as a break; a slip in W+1 eats it |
| 2026-12-12 | M19 done, inside its 11–14/12 window: the server polls every enabled workflow every `HOOK_POLL_INTERVAL_SECONDS` (15 s, was 60 in the Compose file) and records each occurrence in `hook_events` before starting the run | `backend/src/hooks/hook-scheduler.spec.ts` (9 tests: never twice, survives a restart, one failing workflow does not stop the others), the hook events test in `ops/db/test-repositories.sh` (4 concurrent inserts, exactly 1 kept), live Compose run: 1 run over 4 passes and none after a restart | At most once: if the server dies between recording the event and starting the run, that occurrence is lost, not repeated. Only `timer.weekly_at` can be polled; M28 waits on real OAuth credentials, not on M19 |
| 2026-12-14 | Account confirmation became a **six-digit code mailed to the address**, replacing a confirmation link that was only ever written to the server log. `MailService` sends by SMTP, or logs the message when no host is configured | The link existed since M13 but nothing sent it, so every manually created account was stuck behind `AUTH_NOT_CONFIRMED` with no way through. Verified end to end against a real mailbox | Five new settings (`SMTP_*`, `MAIL_FROM`). Production refuses to start with confirmation on and no SMTP host, because the accounts it creates could never be used. Contract gained §8.1b |
| 2026-12-14 | Registering an address that **already exists now mails that address** instead of answering 202 and sending nothing | A silent 202 is safe for a stranger and cruel to the owner: they wait on a screen for a code that was never sent, and resend does nothing either. Found by every address on the dev machine already having an account | `register` can now mail an address the caller does not own — a spam vector bounded by the per-IP rate limit, the same trade every provider makes |
| 2026-12-14 | The web client **translates the catalogue itself** (`cat.cap.*`, `cat.field.*`), because `about.json` names everything in English and names parameters not at all | French mode changed the navigation and left the builder reading "New mail received", "Subject contains", "Case sensitive" — 48 names, which is most of what there is to read on that screen | A table per client. Localising `about.json` means `Accept-Language` agreed by all three of us; right answer eventually, wrong size of change two days out. `check-i18n.mjs` now reads the server's connector sources and fails on an untranslated id |
| 2026-12-15 | **Every poller was sending POST**, so no hook could ever fire. `callProvider` defaulted to POST and all four read calls omitted the method; `method` is now required, with no default | `GET .../messages` is Gmail's list and POST to the same path is its SEND endpoint, so each poll returned 400 and the scheduler logged `VALIDATION_FAILED` every 15 s. Both GitHub pollers had it too. The unit tests stayed green because they stub `callProvider` itself | Three tests now stub `fetch`, the only layer where the verb is visible. M19 was marked done on 12/12 on the strength of `timer.weekly_at`, which is the one Action that makes no provider call — the gap this hid |
| 2026-12-15 | A workflow that **feeds itself is switched off** after `LOOP_GUARD_RUNS` runs inside `LOOP_GUARD_WINDOW_SECONDS` | A trigger on "mail from X about money" whose REAction sent exactly such a mail ran ten times and sent ten mails in ninety seconds. Deduplication cannot help: every message genuinely is new | A workflow can be stopped without being told why — there is no field on a workflow to carry a reason, so it goes to the log. Contract §8.3b |
| 2026-12-15 | **M28 done**, and the milestone text read again: it wants *two services and two reactions for each*, which the WBS never said. `gmail.add_label`, `calendar.create_event` and a new `github.label_issue` implemented | Before this, exactly one REAction worked anywhere (`gmail.send_mail`): three of Google's four were stubs, GitHub had no credentials, and `discord.send_message` is refused by Discord — a user OAuth bearer token gets 200 from `/users/@me` and 401 from the messages endpoint | Google now has three working REActions and GitHub two, so the shape is reachable once GitHub has credentials — still **outstanding**. `drive.save_attachment` and `notion.create_page` stay stubs and are advertised in `about.json`: a jury picking one sees it fail |
| 2026-12-15 | The **web client gained its first unit tests** (12, on `builder/model.js`), and `npm test` runs them so CI does | `npm test` ran only the i18n check, while the module deciding duplicate names, legal `{{ }}` references and the exact shape sent to the server had no test at all | Mobile still has none |
| 2026-12-15 | **M31**: the demo is recorded and replayable, and rendered to a playable video (`ops/demo/`) | No browser, screen or ffmpeg on the machine that built it, so the server half was captured with `script` and drawn frame by frame from the real session | It covers the engine only. The web client and the APK still need a screen recording by one of us |
