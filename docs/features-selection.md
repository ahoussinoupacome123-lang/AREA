# Additional features selection

- **Owner:** Alexis
- **Date:** 2026-11-30
- **Status:** **Accepted** — validated by the whole team on 2026-12-01. Revisable
  once at the MVP milestone, as the subject allows, then frozen.
- **Detailed criteria:** `area-additional_features.pdf` (v6.4.0)
- **Security evidence template:** `area-security_evidence.pdf` — **required**, because three `SEC-*` features are selected

## Quota

The group has 4 members, so `M = 4` and we must select **`D >= 8` points**.

| | Value |
| --- | --- |
| Points selected | **12** |
| Required | 8 |
| Margin | 4 points: losing any **two** features (at most 2 + 2 points) still leaves us at 8 |
| Families covered | ENG, SEC, SYS (AI deliberately not taken, see below) |

## Our selection

| Id | Topic | Points | Owner | Why we chose it (learning rationale) |
| -- | ----- | ------ | ----- | ------------------------------------ |
| ENG-EXT | Extensible connectors | 2 | Moïse | The engine has to receive at least 5 services and 10 Actions/REActions written by several people. A common node interface that registers itself is what lets connectors be added in parallel without touching the engine. It also feeds `HOWTOCONTRIBUTE.md` and the discovery endpoint, which are required anyway. |
| ENG-ADR | Architecture decision records | 1 | Moïse | We already started the practice (`docs/adr/0001`). The final defence asks each member to defend one decision, and ADRs are where that evidence lives. |
| SEC-CRYPTO | Encryption at rest | 2 | Alexis | The common base requires us to store delegated OAuth2 tokens for unattended hooks. Those tokens are the most sensitive data in the product. Encrypting them belongs to the persistence design Alexis owns. |
| SYS-BACKUP | Backup and restore | 2 | Alexis | It is also a persistence concern: schedule, restore script, worst-case data loss. One of its criteria (tokens in backups are protected) comes directly from SEC-CRYPTO. |
| SEC-AUTH | Authentication hardening | 2 | Murchid | The subject requires OIDC and OAuth2 on **both** clients. This feature requires demonstrating the protections on the **mobile** login specifically: the OAuth redirect back into the app and authorization code interception. That is the riskiest part of the Android client. The server-side rate limiting is done with Moïse. |
| SEC-DEPS | Dependency scanning | 1 | Pacome | Three codebases with three dependency trees, two of them JavaScript-heavy. The scan runs in the CI that the MVP already requires on every contribution, so it extends work we must do anyway. |
| ENG-RETRY | Retries and idempotency | 2 | Murchid (with Moïse) | Our services are third-party APIs that fail transiently, and the subject asks for a product that "survives its own failures". A REAction that sends a message must not send it four times on retry. It also gives Murchid real server-side work, so the mobile owner understands the engine behind what the app displays. |
| **Total** | | **12** | | |

Points per member: Moïse 3 · Alexis 4 · Murchid 4 · Pacome 1. Pacome also carries the whole web client, including the builder, i18n and WCAG AA, which is the heaviest client workload.

## Why this selection and not a cheaper one

The subject asks us to choose **against our weaknesses rather than for comfort**, and across several domains.

| Feature | Weakness it targets | Who grows from it |
| ------- | ------------------- | ----------------- |
| ENG-EXT | None of us has designed a stable interface that other people then implement. Five services written by four authors is the first time our code has to survive being extended by someone who did not write it | Moïse, and every connector author |
| ENG-ADR | We argue decisions orally and then forget why we took them. Writing the reason, the alternatives and an accepted negative consequence before the argument is a habit none of us has | Everyone |
| SEC-CRYPTO | No prior practice of authenticated encryption or key management. We have stored secrets; we have never had to answer where the key lives, how it rotates, and what a database dump reveals | Alexis |
| SYS-BACKUP | None of us has ever restored a database under pressure. Taking a backup is easy; stating a worst-case data loss and proving a restore works is what we have never done | Alexis |
| SEC-AUTH | Nobody in the team has secured an OAuth2/OIDC flow on a native client: redirect interception, PKCE, replayed callbacks, rate-limited login. It is the same problem as Murchid's architecture question | Murchid, Moïse |
| SEC-DEPS | We install dependencies without ever looking at what comes with them. Three codebases, two JavaScript-heavy, and no one here has read a scan report or decided what severity should block a merge | Pacome |
| ENG-RETRY | We have never designed a retry that does not repeat its side effect: idempotency keys, growing delays, and a dead-letter store that can be replayed | Murchid, Moïse |

> Each member fills in their own row: the weakness must be real and personal,
> otherwise it cannot be defended.

## Synergies we are counting on

- **SEC-CRYPTO → SYS-BACKUP:** the "tokens in backups are protected" criterion of SYS-BACKUP is satisfied by SEC-CRYPTO, because the dump contains only ciphertext.
- **ENG-EXT → common base:** the `about.json` / discovery criterion and `HOWTOCONTRIBUTE.md` are required by the subject anyway.
- **SEC-DEPS → MVP CI:** the scanner is one more job in the pipeline that runs lint, tests and build.
- **ENG-ADR → final defence:** each member's individual decision becomes one ADR.
- **ENG-RETRY → persistence and demo:** the dead letter store and the idempotency keys live in the database Alexis designs. Bounded retries also make the live demo more robust against flaky third parties.

## Features we considered and rejected

| Id | Why we did not take it |
| -- | ---------------------- |
| AI-NODE, AI-EVAL, AI-PROMPT, AI-GUARD, AI-MULTIMODAL | No workflow we plan has a real use for a language model yet, and the subject warns against features with no concrete use. AI-EVAL also requires AI-NODE (5 points stacked on one domain). |
| AI-REVIEW | Suspended runs that survive a restart are attractive, but they add a third workflow state machine on top of the MVP engine. We may revisit it at the MVP if the engine is ahead. |
| ENG-ASYNC (3) | It requires a broker and a separate worker. That is valuable, but it is a 3-point infrastructure bet before we have a single running workflow. |
| ENG-TEMPLATES (3) | Export/import with re-binding of subscriptions is a large web feature on top of the builder, which already loads the web client. |
| ENG-ADMIN (2) | Useful, but no user need is identified for an admin area in our demo scenario. |
| SEC-GDPR (2) | Overlaps with our persistence work, but export, deletion and backup semantics on top of SYS-BACKUP would concentrate too much on one member. |
| SEC-SSRF (2) | We have no user-supplied URL feature planned (no generic HTTP/webhook REAction). We revisit it if we add one, because SSRF then becomes a real risk. |
| SEC-THREAT (3) | It requires playing a full attack chain with implemented detection. That is too costly next to three other SEC features that each need security evidence. |
| SYS-HEALTH (1) | Cheap. It is the second substitute if we need one extra point at the MVP. |
| SYS-K8S (3) | Nobody has a cluster available for the defence, and Docker Compose already covers the reproducibility requirement. |
| SYS-OBS (3) | Its run records overlap with the execution history the mobile client must show. It is attractive, but 3 points with a provisioned dashboard is a risk for this team size. |
| SYS-RELEASE (2) | It requires an image registry and automatic rollback, on top of the CI we still have to build. |
| SYS-SECRETS (1) | Partly done by good practice anyway (`.env.example`, `.gitignore` already excludes `.env`). It is kept as a cheap fallback. |

**Fallback order if a feature proves too hard at the MVP:** SYS-HEALTH (1), then SYS-SECRETS (1).

## Acceptance criteria tracking

A feature is delivered **only when all of its acceptance criteria can be observed**. An unfinished feature is worth zero points.

### ENG-EXT — Extensible connectors (Moïse)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| Node implementations respect a common, documented interface covering validation and execution | `backend/src/nodes/node.types.ts` (params, publishes, `execute`, `poll`) | Done |
| Node types register at start up, isolated from workflow execution logic, with no dynamic loading of third party code | `nodes/registry.service.ts` reads the static list in `connectors/index.ts`; refuses duplicates at start-up (tested) | Done |
| Adding the last node type did not change the engine: its commit touches only the new node and its registration | git log of the last connector added (F10) | Not yet observable |
| `HOWTOCONTRIBUTE.md` contains a reproducible procedure, and a trivial node type is added from it during the defence | `backend/HOWTOCONTRIBUTE.md` | Procedure written; rehearse it |
| A new Action or REAction appears in `about.json` without a second hard coded catalogue nor a change to the payload shape | `discovery/about.controller.ts` is generated from the registry | Done |

### ENG-ADR — Architecture decision records (Moïse)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| At least three significant ADRs are committed, one of them about the workflow engine, each saying why it deserved a record | `docs/adr/0002` (back-end stack), `0003` (persistence), `0004` (workflow engine), each with a "Why this deserved a record" section | Done (0001 is about the practice itself and is not counted) |
| Each gives context, real alternatives, decision and accepted consequences | 0002–0004, at least one real negative consequence each | Done |
| Rejected alternatives are rejected for this project, not declared universally bad | "Why we did not take it" columns of 0002–0004 | Done, to check in cross review |
| Records are dated and carry a status, and superseded decisions point to their replacement | Header of each ADR | Done (none superseded yet) |
| Any group member can say what the product would look like under a rejected option the evaluator picks | rehearsal | Not started |

### SEC-CRYPTO — Encryption at rest (Alexis)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| The group shows what a database dump exposed before encryption and identifies the sensitive data | PoC T8 in [`token-encryption.md`](token-encryption.md); security evidence note to write | In progress |
| Third party tokens are encrypted at rest with an authenticated cipher, and the evaluator reads ciphertext in the database | `backend/src/crypto/token-cipher.ts` (AES-256-GCM), used by `postgres-subscriptions.repository.ts`; `postgres.spec.ts` reads the column and finds no token | Done; live with the first OAuth connection (M21) |
| The key lives outside the source, the repository and the database, and its provisioning is documented | [`token-encryption.md`](token-encryption.md#where-the-key-lives) | Done |
| No token, in clear or encrypted, appears in the logs of a full AREA run | | Not started |
| Key rotation is documented, including what happens to data encrypted with the previous key | [`token-encryption.md`](token-encryption.md#key-rotation), rotation test in `token-cipher.spec.ts` | Done |
| A tampered token is detected and refused when the evaluator alters one byte | `token-cipher.spec.ts` alters every byte of a blob; `postgres.spec.ts` alters one byte in the database: the service then shows as not connected, and a warning names the row, not the token | Tested; live demo: one `UPDATE` in psql |

### SYS-BACKUP — Backup and restore (Alexis)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| Timestamped database backups run on a schedule and are stored outside the database container | Service `backup` in `docker-compose.yml`, [`docs/backup.md`](backup.md) | Done |
| A single documented command or script restores a backup | `ops/backup/restore.sh <file>` | Done |
| The evaluator destroys data and sees a successful restore, with the product working on the previous data | live demo, `ops/backup/demo.sh` | Data restored; "product working" waits for the server (M1) |
| The worst case data loss is stated and follows from the schedule | [`docs/backup.md`](backup.md#worst-case-data-loss): 24 h | Done |
| Third party tokens in backups are encrypted, or the documentation states what protects them | via SEC-CRYPTO: the dump copies the ciphertext columns; the key is only in the server's environment | Done by design; to show on a real dump once a service is connected (M21) |

### SEC-AUTH — Authentication hardening (Murchid, with Moïse)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| Accepted redirect targets follow an exact allow list, documented with who controls it, and a close but invalid target is rejected | | Not started |
| An unsolicited or replayed callback is rejected, and the group explains what distinguishes the second attempt | | Not started |
| Authorization code interception is mitigated, and the group explains the mechanism and its limits | | Not started |
| The same protections are demonstrated on the mobile login, not only in the browser | | Not started |
| Registration and authentication are rate limited with documented limits | | Not started |
| Exceeding a limit returns the dedicated HTTP status and a retry signal, observed by replaying the attack loop used before the limit existed | | Not started |
| A legitimate user is never locked out permanently, and the recovery behaviour is stated | | Not started |
| Limited attempts are recorded with address and time but never with passwords, and at least two indicators of such an attack are documented | | Not started |

### SEC-DEPS — Dependency scanning (Pacome)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| Dependency vulnerability scanning runs automatically on every contribution across the server and both clients | `.github/workflows/ci.yml`, job `dependency-scan` | **Done for the clients.** The server job is written and skips until `backend/` holds code |
| A stated severity threshold blocks contributions, shown in the automation history or provoked live with a known vulnerable dependency | CI history, run [48329067014](https://github.com/ahoussinoupacome123-lang/AREA/actions/runs/48329067014) | **Done, and not provoked artificially.** The first run of the workflow failed on a genuine high advisory before any product code existed |
| The current report is reachable, and the group explains its most severe open finding | `npm audit` in CI; most severe open finding recorded below | **Done** |
| Accepted findings record rationale and compensating measures | Below | **Done** |
| The group explains how a newly disclosed vulnerability reaches its attention | Below | **Done** |

#### Most severe open finding, and why it is accepted

**GHSA-587h-7wmj-h5pm** — `launch-editor`, **high**, reached transitively through
`vite` ≤ 6.4.3 in `frontend/poc/react-vite` and `frontend/poc/vue-vite`.
An `fs.existsSync()` existence check can be bypassed on Windows.

**Accepted, not fixed.** Three reasons, in order of weight:

1. **It is not in any shipped artefact.** `launch-editor` serves Vite's
   "open this file in my editor" overlay. It runs only under `npm run dev`, never
   in a production build, and never on a user's machine.
2. **It is Windows-only**, and our build and CI run on Linux.
3. **The fix is `vite@8`, a breaking change, on code that must not change.**
   `frontend/poc/` is frozen evidence: the 63-vs-31 package counts and the
   144.00 kB / 69.39 kB bundle figures in
   [`tech-selection/frontend.md`](tech-selection/frontend.md) were measured on
   Vite 5.4. Upgrading to satisfy a scanner would silently invalidate numbers we
   defend at the jury.

**Compensating measure.** The scan is scoped to **product code**, and the
exclusion lives in the `detect` job of the workflow with its reason written
beside it — never as a silenced advisory or a lowered threshold. The moment
`backend/` and the real web client exist, they are scanned with the same
high-and-critical threshold. A PoC that becomes product code loses the exclusion
automatically, because the rule is a path pattern and not a list of advisories.

**Threshold.** High and critical fail the contribution. Moderate and low are
reported and do not block. A threshold nobody can satisfy gets switched off
within a week, and a scan that is switched off scores nothing.

**How a newly disclosed vulnerability reaches us.** `npm audit` resolves against
the GitHub Advisory Database at the moment the job runs, so a vulnerability
disclosed today fails tomorrow's contribution without anyone changing a file —
that is how this one was found. Nothing is pinned to a snapshot of the advisory
list.

### ENG-RETRY — Retries and idempotency (Murchid, with Moïse)

| Acceptance criterion | Where it can be observed | Status |
| -------------------- | ------------------------ | ------ |
| Failed nodes are retried automatically a bounded number of times with growing delays, stated before the evaluator provokes a failure | [`backend/src/workflows/retry.ts`](../backend/src/workflows/retry.ts), [`eng-retry.md`](../backend/docs/eng-retry.md): 3 attempts, 1 s then 2 s, stated in advance. 7 tests in `retry.spec.ts` | Done |
| Retries do not require a broker (never requires ENG-ASYNC) | The loop is inside the executor; no queue, no broker, no new dependency in `package.json` | Done |
| A side effecting REAction is protected against duplicate effects during retry, and the mechanism is explained | Needs an idempotency key per (run, node), persisted — blocked on the schema (M10) | **Not started — see the gap below** |
| Exhausted work is retained in a dead letter store from which it can be inspected and replayed | Needs a `dead_letters` table (M10) | Not started |
| The evaluator removes the cause of failure and replays a dead lettered run successfully | live demo | Not started |
| The retry policy, attempts and delays are configuration | `RETRY_ATTEMPTS`, `RETRY_BASE_DELAY_MS` in `backend/.env.example` | Done |
| The group explains how retry, persistence and idempotence depend on each other in its architecture | [`eng-retry.md`](../backend/docs/eng-retry.md) states the dependency; the explanation is complete once the two blocked criteria are | Partly |

> **The gap, stated rather than hidden.** A retried REAction can still
> duplicate its effect: if a provider accepts a request and the response is
> then lost, the retry sends it again. 3 of 7 criteria are observable, so
> **ENG-RETRY is worth zero points today** — an unfinished feature is worth
> nothing, and the honest number is the one we plan against. The missing piece
> is persistence, not retry logic.

## Security evidence

Each selected `SEC-*` feature gets one evidence note following `area-security_evidence.pdf`: feature and claim, attack scenario, reproduction, observed evidence, protection, verification, limits. Planned location: `docs/security/<feature-id>.md`.

## Revision policy

This selection is justified at the **Plan**, may be revised **once** at the **MVP**, and is **frozen** afterwards. If a feature turns out to be significantly harder than estimated, the local manager must be told **while the selection can still change**, and it must be mentioned again in the post-mortem.
