# Persistence technology selection

- **Owner:** Alexis
- **Date:** 2026-11-30
- **Status:** **Accepted** — PostgreSQL, agreed on 2026-12-01 on the evidence in
  `poc/persistence/`. The choice stands on its own: no criterion in it depends
  on which back-end language is picked in [`backend.md`](backend.md).
- **Practical evidence:** [`poc/persistence/`](../../poc/persistence/): both candidates run in Docker
  Compose against the same AREA scenarios. Raw output: [`RESULT.txt`](../../poc/persistence/RESULT.txt).
  Reproduce with `./poc/persistence/run.sh`.

> The subject requires each selection document to compare **several**
> technologies against relevant criteria **including security**, to document the
> comparison performed, and to conclude with a concise justified choice
> **supported with practical evidence, such as exploratory code**.

## 1. What we actually need

| Requirement | Why it matters here |
| ----------- | ------------------- |
| Store users, delegated OAuth2 credentials, workflows, nodes, hook state and run history | These are the core data of the product. They are strongly linked: a token belongs to a user, a node to a workflow, a run to a workflow. |
| **Structural integrity enforced below the application** | The subject checks structural validity at save time. A node without a workflow, or a token of a deleted user, must not survive a bug in our code. |
| **Atomic save of a whole workflow** | A workflow is saved as several nodes at once. A half-saved workflow would be executed by the hooks. |
| **Deduplication of hook events** | "Hooks must avoid treating the same occurrence as a new event indefinitely." We need a uniqueness guarantee that survives a server restart. |
| Flexible node configuration | Every node type has its own parameters (`{{ trigger.subject }}`, labels, file ids...). The schema must not change for each new connector (ENG-EXT). |
| Clean account deletion | Deleting a user must remove their tokens and workflows (and SEC-GDPR-style expectations, even if not selected). |
| Runs under Docker Compose, backup and restore by script | Required by the subject; SYS-BACKUP is selected. |
| Encrypted tokens at rest | SEC-CRYPTO is selected: whatever we choose, the dump must show ciphertext. |

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| PostgreSQL | 17 (`postgres:17-alpine`) | Alexis | `poc/persistence/postgres.sql`, `RESULT.txt` |
| MongoDB | 8.0 (`mongo:8.0`) | Alexis | `poc/persistence/mongo.js`, `RESULT.txt` |
| SQLite | 3 | Paper only, not run | Eliminated on requirements, see §8 |

Both PoC candidates ran **the same seven scenarios** (T1–T7), plus security
defaults (S0, S1), the dump test (T8) and resource use (S2).

## 3. Criteria

These criteria are aligned with the ones locked in [`../../decision/matrix.md`](../../decision/matrix.md).

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| Data integrity (FK, CHECK, uniqueness) | 3 | Our data is relational by nature, and integrity is what protects the engine from our own bugs |
| Transactions / atomic save | 3 | A workflow is several nodes saved together |
| Flexibility of node configuration | 2 | New connectors without schema migration |
| Security defaults | 3 | Required by the subject; we hold third-party tokens |
| Operations: footprint, backup/restore | 2 | Docker Compose on student machines, SYS-BACKUP |
| Team familiarity and ecosystem | 1 | Every candidate has mature drivers in any back-end language we consider |

Weights: 3 = would change the decision on its own, 2 = important, 1 = tie-breaker.

## 4. Comparison

Scores from 1 to 5, each justified by a PoC result.

| Criterion | Weight | PostgreSQL | MongoDB | Evidence |
| --------- | ------ | ---------- | ------- | -------- |
| Data integrity | 3 | 5 | 2 | T2, T3, T7: Postgres rejects the orphan node and the unknown kind, and the cascade leaves 0 orphans. Mongo accepts both and leaves 1 orphan token and 1 orphan workflow after the user deletion. Mongo could add `$jsonSchema` validators, but no foreign keys. |
| Transactions | 3 | 5 | 2 | T5: Postgres rolls back the half-saved workflow. Mongo refuses the multi-document transaction on the default single-node deployment, because it needs a replica set. Mongo's embedded nodes make T1 a single document, which is atomic, but tokens, runs and events remain separate collections. |
| Config flexibility | 2 | 4 | 5 | T6: both query inside the node config (`jsonb` vs native documents). Mongo is more natural, Postgres is equivalent for our needs. |
| Security defaults | 3 | 4 | 2 | S0: the Postgres image **refuses to start without a password**. S1: the Mongo image starts **without authentication**, and an anonymous client lists the databases. Both dumps show tokens in clear (T8). |
| Operations | 2 | 4 | 3 | S2: image 298 MB vs 952 MB, idle memory 32 MiB vs 100 MiB. Both have a one-command dump and restore (`pg_dump`/`pg_restore`, `mongodump`/`mongorestore`). |
| Familiarity / ecosystem | 1 | 4 | 4 | |
| **Weighted total** | | **62** | **38** | out of 70 |

T4 (deduplication) is a tie: both refuse the second identical event through a
unique key (`ON CONFLICT DO NOTHING` returns 0 rows, Mongo raises `E11000`).

## 5. Security review

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| PostgreSQL 17 | Refuses to initialise without `POSTGRES_PASSWORD` (S0). Listens on the container network only unless a port is published. | Default superuser `postgres` is used by everyone. Tokens are in clear in the dump (T8). | Dedicated application role with least privilege. Port not published outside Compose (or bound to `127.0.0.1`). Tokens encrypted by the application with an authenticated cipher and a key outside the DB (**SEC-CRYPTO**). Password from the environment (`.env`, never committed). |
| MongoDB 8.0 | Starts **without authentication** when no root user is given. An anonymous client lists databases (S1). | A published port is a fully open database: this is the classic cause of public Mongo leaks. No referential integrity, so orphan tokens survive a deletion (T7). | Mandatory `MONGO_INITDB_ROOT_*`, application user, replica set for transactions, application-side cleanup on deletion, same SEC-CRYPTO. |

**Common finding (T8):** with either database, `pg_dump`/`mongodump` reveals
`ya29.FAKE-ACCESS-TOKEN-FOR-POC` in clear. Choosing a database does not protect
the tokens. This is the "before" evidence for SEC-CRYPTO.

## 6. What we ran ourselves

```sh
./poc/persistence/run.sh     # starts both in Docker Compose, runs every scenario, tears down
```

Excerpt of [`RESULT.txt`](../../poc/persistence/RESULT.txt):

```
=== T2 node pointing to a workflow that does not exist (expect: rejected by FK)
ERROR:  insert or update on table "nodes" violates foreign key constraint "nodes_workflow_id_fkey"
=== T5 a save fails halfway (expect: rollback, still 1 workflow)
 workflows
-----------
         1
--- MongoDB ---
=== S1 security default: anonymous client lists databases
admin, config, local
=== T5 multi-document transaction on the default single-node deployment
ERROR: This MongoDB deployment does not support retryable writes. [...]
=== T7 delete the user: what remains?
{ orphan_tokens: 1, orphan_workflows: 1 }
##### T8 what a database dump reveals
pg_dump   : ya29.FAKE-ACCESS-TOKEN-FOR-POC
mongodump : ya29.FAKE-ACCESS-TOKEN-FOR-POC
```

The PoC schema (`users`, `service_connections`, `workflows`, `nodes`,
`hook_events`) is a starting point for the persistence model, not the final one.

## 7. Decision

**We choose: PostgreSQL 17.**

Our data is relational: users own tokens and workflows, workflows own nodes,
runs and hook events. The PoC shows that PostgreSQL enforces this structure
itself (foreign keys, `CHECK`, cascades, transactions) and refuses to start
insecurely. The per-node flexibility we wanted from a document store is covered
by a `jsonb` column. We give up Mongo's more natural nested documents and
accept writing SQL migrations each time the relational schema changes.

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| MongoDB | For this project, the integrity and transaction guarantees we need would have to be rebuilt in our code (validators, cleanup, replica set), and its default deployment is unauthenticated. |
| SQLite | A single file with a single writer does not fit a server where the API and the hooks write concurrently, and SYS-BACKUP / Docker Compose expect a database service we can stop and restore independently. *(Not run: eliminated on requirements.)* |

## 9. What would make us revisit this

- If the node configuration ends up as the bulk of our data and joins become rare,
  a document model would deserve a second look.
- If the back-end choice brings an ORM or driver with poor PostgreSQL support
  (unlikely for every candidate we know of).
- If `jsonb` validation of node configs turns out to need a schema per node type
  that we cannot keep in the application layer.
