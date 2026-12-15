# AREA — the architecture

**M29.** What the parts are, how a workflow actually runs, and what happens when
something fails. The detail lives in the documents linked from here; this is the
map that was missing.

Written against `main` on 15/12 and verified by running it, so where it says a
thing happens, that thing was observed.

## 1. The parts

```
   browser                     phone
      |                          |
      |  HTTPS, JSON, Bearer     |            one contract for both:
      +------------+-------------+            docs/api-contract.md
                   |
            +------v------+        polls every enabled workflow
            |   server    |  ----> providers (Gmail, GitHub, Discord, Notion)
            |  (NestJS)   |  <----
            +------+------+
                   |
            +------v------+
            | PostgreSQL  |   workflows, nodes, runs, run_nodes,
            +-------------+   users, service_connections, hook_events
```

Four containers, one command (`docker compose up -d --build`): `postgres`, the
`server`, the `web` client behind nginx, and a `backup` sidecar that dumps the
database on a schedule onto the host.

**Neither client knows what a service is.** Both build themselves from
`GET /about.json` at runtime — the catalogue of services, Actions, REActions and
conditions, generated from the server's node registry rather than written by
hand. Adding a connector changes no client code. That is ENG-EXT, and
`pollable` is derived from whether a connector implements `poll()`, so the
catalogue cannot claim a trigger the code cannot deliver.

## 1b. Why React on the web, and native on the phone

Two different answers, and they are not in tension.

**The web client is React + Vite.** The builder is stateful interface — a chain
of steps, an inspector bound to whichever one is selected, validation feedback
arriving from the server — and writing that against the DOM by hand means
writing our own state-to-DOM reconciliation. That is the thing React already
is, so "no framework" would not have been less code, only less tested code. The
recorded comparison in [tech-selection/frontend.md](tech-selection/frontend.md)
is React against Vue, both taken to the same working screen: **58 against 47**
on the weighted matrix, decided by the two criteria weighted highest — the
node-editor ecosystem and the team's familiarity — rather than by bundle size,
which the PoC measured and which mattered least.

**The Android client is Kotlin + Compose, deliberately NOT React Native**,
which was built and measured beside it
([tech-selection/mobile.md](tech-selection/mobile.md)). It lost on security
surface: React Native ships its JavaScript bundle **readable inside the APK**
(`assets/index.android.bundle`, about 1 MB) and brings 859 npm packages to
audit, while Kotlin reaches the Android Keystore directly instead of through a
wrapper. For a client whose whole job is holding a session token on someone
else's device, that is the criterion that decides it.

So: one product, two clients, each written in what its platform actually
rewards. What keeps them consistent is the contract and `about.json`, not a
shared codebase — which is also why neither client had to change when a
connector was added.

## 2. What a workflow is

One **trigger** (an Action), then steps in order, with **at most one condition**
whose two branches each terminate and never merge back. A node publishes
declared keys; a later node reads them as `{{ node_id.key }}`.

Substitution is **data only** — a value that looks like code stays text, and
there is a test that pins exactly that. A reference to a key a node does not
declare, or to a node on the other branch, is refused **when the workflow is
saved**, not discovered during a run.

Shape and rules: [api-contract.md §6 and §7](api-contract.md). Why this shape
and not a general graph: [ADR 0004](adr/0004-workflow-engine.md).

## 3. How a run happens

1. **The scheduler** wakes every `HOOK_POLL_INTERVAL_SECONDS` (15) and asks each
   enabled workflow's Action for occurrences since last time.
2. **Deduplication**: each occurrence carries a provider id. `hook_events` has
   `(workflow_id, external_id)` as its primary key, so an occurrence seen once
   never runs again — across restarts, because it is in the database.
3. **The executor** walks the chain: substitute parameters, run the node,
   record the outcome, follow `next` or the branch the condition chose.
4. **Each node's outcome is recorded** in `run_nodes` as it happens, so a run
   that stops halfway still shows exactly how far it got.

No client is involved in any of this. The demo in [`ops/demo/`](../ops/demo/)
shows it running with every client closed.

## 4. When things fail

| Failure | What happens | Where |
| --- | --- | --- |
| Provider is slow or 5xx | retried with growing delays, bounded by `RETRY_ATTEMPTS` | ENG-RETRY, `workflows/retry.ts` |
| Provider refuses the request (4xx) | **not** retried — sending it again cannot change the answer | `provider-call.ts` |
| Token expired | refreshed once, transparently; a refresh that fails asks the user to reconnect | `subscriptions.service.ts` |
| A node is declared but unimplemented | the run fails at that node with `NOT_IMPLEMENTED`, and says which node | executor |
| A value a node needs is missing | `RUN_MISSING_VALUE`, that node fails, the run stops | executor |
| A workflow feeds itself | switched off after `LOOP_GUARD_RUNS` runs in the window | [§8.3b](api-contract.md) |
| The server dies mid-run | the run is left as it was; the occurrence stays deduplicated, so it is not redone | by design, see below |

**What we accept.** A run interrupted by a crash is not resumed. Resuming it
safely needs per-node effect claims, so a REAction that already sent a message
is not asked to send it again — the `effect_claims` table and its repository
exist for exactly that and **are not yet wired into the executor**. Until they
are, the engine's guarantee is *at most once per occurrence*, not *exactly once
per node*. Said here rather than discovered at a defence.

## 5. Identity and secrets

- **Sessions**: a 15-minute access token in memory, a 30-day refresh token in an
  httpOnly `SameSite=Strict` cookie for the web and in `EncryptedSharedPreferences`
  on Android, rotated on every use ([§8.1](api-contract.md)).
- **Registration** is confirmed by a six-digit code mailed to the address; the
  account cannot sign in before that ([§8.1b](api-contract.md)).
- **Delegated OAuth2 tokens** are encrypted with an authenticated cipher before
  they reach the database, key from the environment — a dump shows ciphertext
  ([token-encryption.md](token-encryption.md), SEC-CRYPTO).
- **Nothing secret is in the repository.** Every setting comes from the
  environment; `.env.example` lists them all.

## 6. Where the detail is

| Question | Document |
| --- | --- |
| What may a client send and expect? | [api-contract.md](api-contract.md) |
| What is in the database, and why? | [persistence-model.md](persistence-model.md) |
| How are tokens protected? | [token-encryption.md](token-encryption.md) |
| Why this stack? | [ADR 0002](adr/0002-backend-stack-nestjs.md), [0003](adr/0003-persistence-postgresql.md) |
| Why this engine? | [ADR 0004](adr/0004-workflow-engine.md) |
| Which services and components? | [services.md](services.md) |
| How do we work? | [process.md](process.md) |
| How is the demo run and recorded? | [ops/demo/](../ops/demo/) |
