# Significant architecture questions

Each member identifies **at least one significant technical question to
investigate or contribute to**. By the final milestone, each member must be able
to explain one architectural decision they materially contributed to, covering
the need, the alternatives, the evidence, the decision, the trade-offs and the
observed result.

> Each member writes their own section. This one cannot be delegated: it is the
> basis of the individual defence.

---

## Pacome

> **Confirmed on 2026-12-01.** This question comes from the component I own
> (the web client and its builder), and I defend it alone.

**Question:**

The builder must reject an invalid workflow, but the rules that decide validity
belong to the application server. Where do we put that validation so the user
gets immediate feedback in the browser **without** the rules existing in two
places that can drift apart?

**Why it matters for AREA:**

The subject is explicit on both sides of the tension. Structural validity is
checked when the workflow is saved — at most one condition, never nested, two
successors, branches that terminate and never merge, references that point only
at keys earlier nodes actually declare. And business logic belongs to the
application server: clients handle presentation and interaction.

A builder that only learns a workflow is invalid after a round trip is unusable:
you drag a node, you wait, you get a rejection with no idea which rule you broke.
A builder that reimplements the rules in JavaScript is two implementations of one
specification, and the second one is the one the Android client does not have.
By week four they disagree, and the disagreement is silent.

**How I intend to investigate it:**

- Read what the OpenAPI description can express about the workflow shape, and
  whether the client can derive checks from the schema rather than restate them
- Prototype the two ends: a browser-side validator duplicating the rules, and a
  server `POST /workflows/validate` called as the user edits
- Measure the round trip on the real stack, because the whole argument for
  duplication is latency
- Look at how the data-passing declaration works: each node type declares the
  keys it may publish, so *that* part of validation may be derivable from the
  catalogue the discovery endpoint already serves

**What evidence would settle it:**

A measured round trip on the Docker Compose stack. If server-side validation
answers fast enough to run as the user edits, duplication buys nothing and costs
a second source of truth. If it does not, the question becomes *which* subset of
rules is cheap and safe to mirror in the browser — and the server still has the
final say at save time, whatever the browser believed.

---

## Moïse

> **Confirmed on 2026-12-01.** This question comes from the component I own
> (the server: hooks and engine), and I defend it alone.

**Question:**

How does a hook detect an Action **exactly once**: how is an occurrence
identified, how is polling scheduled, and what is persisted so that a server
restart, a slow third-party API or two overlapping polls never turn the same
mail, issue or file into a second workflow run — nor silently lose one?

**Why it matters for AREA:**

The subject says it in one line — "hooks must avoid treating the same
occurrence as a new event indefinitely" — and leaves the design to us, as a
decision to document and defend. It is the part of the server that runs with
nobody watching:

- **Most services only offer polling.** Webhooks need a public URL that a
  Docker Compose stack on a laptop does not have. So the server asks each API
  "what is new since last time?", and "since last time" must survive a restart.
- **Providers identify events differently.** Gmail gives message ids, GitHub
  gives issue numbers and `updated_at`, a calendar gives events that change.
  A timestamp cursor alone misses events with the same second, or replays them
  after a clock skew.
- **A duplicate is a visible bug.** If "new issue" fires twice, the user gets
  two Discord messages. That ties straight into ENG-RETRY, which I share with
  Murchid: a retry must not look like a new event, and a new event must not be
  swallowed as a retry.
- **Many users × many workflows.** Polling every workflow every few seconds
  hits API rate limits; one poll per (user, service, Action) shared by several
  workflows changes the data model.

**How I intend to investigate it:**

1. `docs/services.md` already writes "Polling, dedup on `message_id`" (and
   similar) for each Action. For each one, check what the API really offers:
   webhook, `since` cursor, stable ids, ETag, and its rate limit. For
   `github.issue_assigned`, decide what "the same occurrence" means when an
   issue is unassigned then reassigned.
2. Compare three ways to identify an occurrence: a cursor per hook (last
   timestamp or id), a table of seen event ids with a unique key (Alexis's
   persistence PoC already showed `ON CONFLICT DO NOTHING` refusing a
   duplicate), and both together.
3. Prototype in NestJS: a `@nestjs/schedule` poller against a fake service
   that returns the same event twice, events with identical timestamps, and
   that is killed between "event detected" and "run recorded".
4. Decide what is written in the same transaction as the run, so a crash in
   between leads to a replay that is caught, not to a loss.

**What evidence would settle it:**

- A test where the fake service returns the same occurrence on three polls
  and exactly one run is recorded.
- A test where the server is stopped mid-poll and restarted: no duplicate run
  and no missed event.
- A measured number of API calls per minute for N workflows on one service,
  compared with that service's rate limit.
- An ADR (planned 0004, workflow engine and hooks) recording the chosen
  identification scheme, the rejected one and its cost.

---

## Murchid

**Question:**

How does the Android client log a user in through an external identity provider
(OIDC), and keep that session safely on the phone, when the application
server's address is only known at runtime because the user types it in?

**Why it matters for AREA:**

The subject asks for three things that pull against each other on mobile:

- **Login through OIDC must work from the phone**, not only from the browser.
- **The server address is configurable** in the app. A provider such as Google
  or GitHub only redirects to a callback URL registered in advance, and it will
  not accept whatever LAN address the user typed (`http://192.168.1.20:8080`).
  So the redirect cannot simply point at "the server", wherever it is.
- **The app holds no business logic and no third-party secret.** Delegated
  OAuth2 tokens for Gmail, GitHub and the others must stay on the server. The
  phone should only ever hold its own session with our server.

Getting the return trip wrong is a security bug, not a usability one: a custom
URL scheme such as `area://callback` can be claimed by another app on the same
phone, which then receives the authorization code. And a session token stored
in plain `SharedPreferences` can be read from a device backup.

**How I intend to investigate it:**

- In the mobile PoCs of `docs/tech-selection/mobile.md` (Kotlin + Compose,
  Flutter, React Native), open the login page in the system browser (Custom
  Tabs) and come back to the app through a redirect. Record how much code each
  toolkit needs and which library it relies on.
- Register a test OAuth app with Google and GitHub, and record which redirect
  URIs each provider accepts: custom scheme, `localhost`, private IP address.
- With Moïse, compare two flows:
  1. **The app talks to the provider directly** with PKCE, then sends the result
     to our server.
  2. **The server runs the whole OIDC flow** and hands the app a one-time code
     through the app's redirect, which the app exchanges for its own session.
- Store a session token with each toolkit's secure storage (Android Keystore
  behind it) and check, through `adb backup` or the app's data folder, whether
  it can be read in clear.

**What evidence would settle it:**

- An APK that completes a login against the Docker Compose stack, with the
  server address set to the laptop's LAN IP.
- A callback replayed or sent with a wrong `state` is rejected, from the phone.
- The session token cannot be read in clear from the device's storage.
- A short table of the redirect URIs each provider accepted, which decides
  between the two flows above.

**Decided on 2026-12-09: the server drives the flow.**

The app opens `/auth/oidc/{provider}/start` in the system browser, the provider
redirects to the **server's** callback, and the app is sent back to
`area://oauth/done?code=<one-time>` which it trades for a session at
`/auth/oidc/exchange`, holding the PKCE verifier it generated before starting.
The routes are drafted in
[`backend/docs/openapi-v0-proposal.yaml`](../backend/docs/openapi-v0-proposal.yaml);
Moïse owns the implementation.

**What decided it, in order of weight:**

1. **It is the only shape that survives a user-typed server address.** A
   provider redirects only to a callback registered in advance. It will never
   redirect to `http://192.168.1.20:8080`, which is the whole difficulty this
   question started from. With the server as the callback, one URI is
   registered once and the typed address stays a client-side concern.
2. **One mechanism instead of two.** Service subscription (OAuth2 delegation)
   is already server-driven, decided in `api-contract.md` section 8.2 because
   the exchange needs a client secret. Driving OIDC from the app would mean two
   different redirect mechanisms in one product, two things to secure and two
   to explain.
3. **No client secret anywhere near a client**, which the contract requires and
   which an APK cannot honour otherwise: a secret in an APK is extractable in
   minutes.

**What we give up, and how we survive it.** The app-driven flow with PKCE is
what the standards recommend for native clients, and an evaluator may well ask
why we did not take it. The honest answer is that its advantage — no server
round trip and no server-held secret — is worth less to us than registering a
single callback, because our server address is not fixed. We keep its essential
protection: **PKCE is mandatory on the mobile leg**, so the one-time code
returned on `area://` is useless to another app that registers the same scheme
without holding the verifier.

**What this does not settle.** That the custom scheme can be hijacked at all is
a property of Android, not of our choice. PKCE makes the stolen code worthless;
it does not stop the theft. App Links over HTTPS would, and are the next step
if SEC-AUTH shows the scheme is the weak point.

---

## Alexis

**Question:** Where do the delegated OAuth2 credentials live, how are they
protected at rest, how are they refreshed for unattended hooks, and what
happens to the workflows when a user revokes access or deletes their account?

**Why it matters for AREA:** hooks run without any client open, so the server
must hold long-lived third-party tokens (access and refresh) for every user.
They are the most valuable data in the product. The persistence PoC
(`poc/persistence/RESULT.txt`, T8) showed that a plain database dump reveals
them in clear, whatever the database. The question touches three things I own
or share: the persistence model, SEC-CRYPTO and SYS-BACKUP (backups contain
the tokens too).

**How I intend to investigate it:**

1. Model `service_connections` (one row per user and service, with token,
   refresh token, expiry, scopes, status) and its link to the workflows that
   depend on it.
2. Compare where to encrypt: in the database (`pgcrypto`, key sent with each
   query) or in the application (authenticated cipher such as AES-GCM, key from
   the environment, never in the DB). Measure what each leaks in a dump and in
   the logs.
3. Prototype the refresh path: a hook finds an expired token, refreshes it,
   stores the new one atomically, and two hooks refreshing at the same time do
   not overwrite each other.
4. Define the revocation behaviour: a refresh refused by the provider marks the
   connection as revoked, disables the dependent workflows and tells the user
   in both clients instead of failing silently forever.

**What evidence would settle it:**

- A dump of the database where the evaluator reads only ciphertext, and a
  tampered byte refused at decryption (SEC-CRYPTO criteria).
- A full AREA run whose logs contain no token, clear or encrypted.
- A test where an expired token is refreshed transparently by a hook.
- A demo where access is revoked at the provider and the dependent workflow
  ends in a documented, visible state rather than an endless retry loop.
- An ADR recording the decision (encryption location, key provisioning and
  rotation), with the rejected alternative and its cost.


**Progress (11/12, before the MVP):**

| Step | Status | Evidence |
| ---- | ------ | -------- |
| 1. Model `service_connections` | Done | `backend/migrations/001_initial_schema.sql`: ciphertext columns only, `status` active/revoked, deleted with the account |
| 2. Encrypt in the database or in the application | **Done, measured.** Application side chosen | [`token-encryption.md`](token-encryption.md#where-to-encrypt-in-the-database-or-in-the-application-measured), `ops/db/compare-encryption.sh` and its raw output: equal on dumps and default logs; with statement logging, pgcrypto puts the key and the clear token in the PostgreSQL log; a ciphertext copied to another user is accepted by pgcrypto, refused by our cipher |
| 3. Refresh for unattended hooks, no two hooks overwriting each other | Not started | Needs the OAuth2 flow (M21) and the hook scheduler (M19) |
| 4. Revocation | Not started. Today a connection that cannot be read shows as "not connected" | — |

Evidence already observable: ciphertext only in the database and in a dump,
a tampered byte refused, a stolen ciphertext refused, key rotation
(`ops/db/test-repositories.sh`). Still to produce: a full run whose logs
contain no token, the refresh test, the revocation demo, the ADR.
