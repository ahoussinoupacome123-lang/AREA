# Persistence model

- **Owner:** Alexis
- **WBS:** M10 (schema), M29 (this document)
- **Schema:** [`backend/migrations/001_initial_schema.sql`](../backend/migrations/001_initial_schema.sql)
- **Checks:** [`backend/test/schema.test.sql`](../backend/test/schema.test.sql), run with `ops/db/test-schema.sh`
- **Why PostgreSQL:** [`tech-selection/persistence.md`](tech-selection/persistence.md), [ADR 0003](adr/0003-persistence-postgresql.md)

The subject asks for "the persistence model and important data structures".
This page explains what is stored, how the tables relate, and which rules the
database enforces by itself, so that a bug in the server cannot break them.

## Tables and links

```
users ──┬── confirmation_tokens        (hash only)
        ├── refresh_tokens             (hash only)
        ├── service_connections        (OAuth2 tokens, ciphertext only)
        ├── workflows ──┬── nodes      (trigger, condition, reactions)
        │               ├── hook_events (occurrences already seen)
        │               └── runs ──┬── run_nodes
        │                          └── effect_claims (side effects already started)
        └── runs        (user_id copied for fast, scoped listing)

Every arrow is a foreign key with ON DELETE CASCADE:
deleting a user deletes everything below.
```

| Table | One row is | Key | Server interface it backs |
| ----- | ---------- | --- | ------------------------- |
| `users` | an account | `id` (UUID) | `UserRepository` |
| `confirmation_tokens` | a pending account confirmation | `hash` (SHA-256) | `UserRepository` |
| `refresh_tokens` | an open session (30 days) | `hash` (SHA-256) | `UserRepository` |
| `service_connections` | a user's access to one service | `(user_id, service)` | `SubscriptionRepository` |
| `workflows` | a workflow | `id` (UUID) | `WorkflowRepository` |
| `nodes` | one node of a workflow, trigger included | `(workflow_id, node_id)` | `WorkflowRepository` |
| `hook_events` | an occurrence a hook already handled | `(workflow_id, external_id)` | hook scheduler (M19) |
| `runs` | one execution of a workflow | `id` (UUID) | `RunRepository` |
| `run_nodes` | the result of one node in one run | `(run_id, node_id)` | `RunRepository` |
| `effect_claims` | a side effect a REAction has started, for 24 h | `key`, from `(run_id, node_id)` | `EffectClaimRepository` |

The conventions of [`api-contract.md`](api-contract.md) §3 hold in the
database too: UUID identifiers, `snake_case` names, every time a `timestamptz`.

## How a workflow is stored

The API sends a workflow as a `trigger` plus a `nodes` array
([`api-contract.md`](api-contract.md) §6). The database keeps **one row per
node**, the trigger included (stored at `position` 0, with the `node_id` the
client chose), so every `{{ mail.subject }}` reference names a row of the same
table.

| Column | Holds |
| ------ | ----- |
| `type` | `trigger`, `condition` or `reaction` |
| `component_id` | the `action_id`, `reaction_id` or condition `expression` |
| `params` | the node's parameters, as a `jsonb` object: a new connector needs no schema change (ENG-EXT) |
| `next` | the linear successor |
| `on_true`, `on_false` | the two branches of the condition (empty branch = `NULL`) |
| `position` | 0 for the trigger, then the node's place in the API's `nodes` array plus one, to give it back in the same order |

A workflow is saved in **one transaction**: its old nodes are deleted and the
new ones inserted. The links between nodes are checked at the end of the
transaction (deferred foreign keys), so the nodes can be inserted in any order
and a half-saved workflow never exists (PoC T5).

## Rules the database enforces

The server validates a workflow before saving it (M17). The database checks
again, so a bug in the server cannot store a broken workflow. Each rule below
is tried for real by `schema.test.sql`.

| Rule | Source | How |
| ---- | ------ | --- |
| Exactly one trigger per workflow | subject p. 6 | unique partial index on `type = 'trigger'` |
| A node id is a short identifier (`^[a-z][a-z0-9_]{0,39}$`, the server's rule) | contract §6 | `CHECK` (migration 002) |
| At most one condition | subject p. 6 | unique partial index |
| Only a condition has two branches; a condition has no linear successor | subject p. 6 | `CHECK nodes_branches` |
| No link to a node that does not exist, or to another workflow's node | subject p. 6 | composite foreign keys on `next`, `on_true`, `on_false` |
| No node points at itself | — | `CHECK` |
| **No maximum** on the number of reactions | subject p. 6 | no limit anywhere (a 10-reaction branch is tested) |
| Node parameters are an object | — | `CHECK jsonb_typeof(params) = 'object'` |
| An occurrence triggers at most one run | contract §8.3 | primary key of `hook_events` + `ON CONFLICT DO NOTHING` |
| A run's outcome is `success`, `failed`, `rejected` or `running` | contract §8.3 | `CHECK` |
| A finished run has a `finished_at`; a running one has none | — | `CHECK` |
| A failed node names its error code | contract §4 | `CHECK` |
| One account per e-mail, stored in lower case | M13 | `UNIQUE` + `CHECK` |
| OAuth2 tokens never in clear | SEC-CRYPTO | only `bytea` ciphertext columns exist |
| Deleting an account leaves nothing behind | GDPR-style hygiene, PoC T7 | `ON DELETE CASCADE` everywhere |

Cycles longer than one node (`node_2 → node_3 → node_2`) are refused by the
server's validator (M17), not by the database: checking them would need a
trigger, and the validator already walks the graph.

## Hooks and deduplication

When a hook detects an occurrence (a mail, an issue), the server runs:

```sql
INSERT INTO hook_events (workflow_id, external_id) VALUES ($1, $2)
ON CONFLICT DO NOTHING
RETURNING 1;
```

One row back: a new occurrence, start a run. No row: already handled, do
nothing. Because the answer comes from the primary key, it survives a server
restart and two overlapping polls cannot both win.

## Side effects are claimed before they happen

A retried REAction must not send the mail twice (ENG-RETRY). Before calling the
provider, the executor inserts an `effect_claims` row in state `in_flight`,
`ON CONFLICT DO NOTHING`. The key comes from `(run_id, node_id)` and never from
the attempt number, so every attempt of a node lands on the same row:

- the insert succeeds: this attempt calls the provider, then marks the row
  `done` with what the provider returned (e.g. the Gmail message id);
- the row already exists: the effect may have happened (Gmail accepted the
  mail, the answer was lost), so nothing is sent again and the node ends with
  the stored result.

Unlike the in-memory version, the row survives a server restart. It lives
24 h (`expires_at`); expired rows are deleted when the server starts.

## Runs and pagination

`runs` carries `user_id` as well as `workflow_id`, so `GET /api/v1/runs`, the
newest runs of a user, is one indexed query. Lists are paged with a cursor
([`api-contract.md`](api-contract.md) §8.4) on `(started_at, id)`: rows added
while a user scrolls are neither skipped nor repeated, unlike `?page=2`.

## Secrets

| Data | Stored as | Why |
| ---- | --------- | --- |
| OAuth2 access and refresh tokens | AES-256-GCM ciphertext | [`token-encryption.md`](token-encryption.md) |
| Our own refresh and confirmation tokens | SHA-256 hash | the server only needs to recognise them; a stolen database gives no session |
| Passwords | hash (server, M13) | — |

## Backups

The whole database is dumped on a schedule, outside the database container:
[`backup.md`](backup.md). Tokens in a backup are ciphertext, and the key is
not in it.

## How the server uses it

The server picks its storage at start-up (`backend/src/persistence/storage.ts`):

- `DATABASE_URL` set (Docker Compose): the PostgreSQL repositories of
  `backend/src/persistence/`. `TOKEN_ENCRYPTION_KEY` is then required, and the
  server refuses to start without a valid one.
- `DATABASE_URL` absent (`npm test`, quick local runs): the in-memory
  repositories. Nothing survives a restart.

Handlers and services only see the four repository interfaces; the SQL lives
in the repositories. `ops/db/test-repositories.sh` runs them against a
throw-away PostgreSQL (`postgres.spec.ts`): round trips, the transaction of a
workflow save, ciphertext in `service_connections`, a tampered byte, a stolen
ciphertext, key rotation, and the migration runner.

## Migrations

- One numbered SQL file per change in `backend/migrations/`.
- A file that has been applied anywhere is **never edited**: changes go in a
  new file ([`api-contract.md`](api-contract.md) §9). Example: 002 lifts 001's
  rule that the trigger is called `trigger`, which the server never required.
- The **server applies them at start-up** (`backend/src/persistence/migrations.ts`),
  on an empty database as on an existing one. It records each file in
  `schema_migrations`, applies the pending ones in one transaction, and takes a
  lock so two servers starting together do not both migrate. A failed
  migration leaves the database unchanged and the server does not start.
- A database created before M11 (001 applied by the PostgreSQL image, no
  `schema_migrations`) is taken as being at 001: `docker compose up --build`
  brings it up to date, no `down -v` needed.
- A backup holds `schema_migrations` with the tables, so a restored database
  says which migrations it has.
