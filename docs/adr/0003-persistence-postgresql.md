# 0003. Persist everything in PostgreSQL, with node parameters in `jsonb`

- **Status:** Accepted
- **Date:** 2026-12-09 (decision taken 2026-11-30)
- **Deciders:** Alexis (owner), Moïse, Murchid, Pacome
- **Informed by:** [`docs/tech-selection/persistence.md`](../tech-selection/persistence.md),
  [`poc/persistence/RESULT.txt`](../../poc/persistence/RESULT.txt)

## Why this deserved a record

Every server component writes through it, the hooks rely on it to never treat
an event twice, and SEC-CRYPTO and SYS-BACKUP are built on top of it. Changing
the database after the MVP means rewriting the schema, the migrations, the
repositories and the backup scripts.

## Context

AREA stores users, delegated OAuth2 tokens, workflows and their nodes, the
events the hooks already saw, and run history. These are linked: a token
belongs to a user, a node to a workflow, a run to a workflow. Two things must
hold even when our own code has a bug: a workflow is saved whole or not at all,
and the same Action occurrence never starts two runs, including after a
restart. At the same time, every node type has its own parameters, and adding a
connector must not need a schema change (ENG-EXT).

## Options considered

| Option | Why it was attractive | Why we did not take it |
| ------ | --------------------- | ---------------------- |
| MongoDB 8.0 | Workflows with embedded nodes are one natural document; a new connector needs no migration | In the PoC it accepted a node pointing to a missing workflow (T2) and an unknown node kind (T3), left an orphan token and workflow after a user deletion (T7), refused a multi-document transaction on the default deployment (T5), and **started without authentication** (S1). For our relational data we would rebuild these guarantees in code |
| SQLite | No server to run | One writer at a time, while the API and the hooks write concurrently; SYS-BACKUP expects a service we can stop and restore on its own. Eliminated on requirements, not run |
| **PostgreSQL 17** | Foreign keys, `CHECK`, cascades and transactions enforced by the database; `jsonb` for per-node parameters; refuses to start without a password (S0) | — (chosen) |

## Decision

We store all server data in PostgreSQL 17. Relations are foreign keys with
cascades; a workflow is saved in one transaction; node parameters live in a
`jsonb` column; hook events are deduplicated by a unique key on
`(workflow_id, external_id)` with `ON CONFLICT DO NOTHING`.

## Consequences

### Positive

- A bug in a handler cannot leave an orphan node, a half-saved workflow or a
  token of a deleted user: the database refuses it (PoC T2, T3, T5, T7).
- Deduplication of hook events survives a restart, because it is a constraint,
  not an in-memory set (PoC T4). This is the base of Moïse's architecture
  question.
- New connectors add no column: their parameters are `jsonb` (PoC T6).
- Lighter than the alternative: 298 MB image and 27 MiB idle against 952 MB and
  100 MiB (S2).

### Negative — at least one, and it must be real

- **Every change to the relational schema is a SQL migration** we write, review
  and apply in order. MongoDB would have let us change shape freely.
- **`jsonb` parameters are not checked by the database.** Their validity rests
  entirely on the application validator (M17). A node saved by a buggy path
  that bypasses it would be stored as is.
- **The database does not protect the tokens** (PoC T8: `pg_dump` shows them in
  clear). Encryption is the application's job (SEC-CRYPTO, M12).

### Neutral

- The server currently runs on in-memory repositories behind the same
  interfaces; M11 swaps them for PostgreSQL without touching the handlers.

## Revisit this if

- Node configuration becomes the bulk of the data and joins become rare.
- The ORM chosen for NestJS turns out to handle `jsonb` or migrations badly.
