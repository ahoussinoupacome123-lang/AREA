# API contract: the rules the server and both clients obey

- **Owner:** Pacome (web client), with Moïse for everything server-side
- **Date:** 2026-12-09
- **Status:** **Decided.** Every open question in this document has been closed, and
  the answers below are what we build. They are binding on all three codebases.
- **How to change it:** section 9. A decision here is revisable on evidence, like
  any other in this repository — but it is revised deliberately and announced,
  never worked around in one client.

> The subject, page 7: *"Business logic and rules belong to the application server
> which serves an **OpenAPI** description of its HTTP API, together with a
> browsable interface. Clients and server are built in parallel by different
> members: **this description is the contract between them.** It covers every
> endpoint the clients call, error responses included. **A test fails when the
> implementation and the description disagree.**"*

## 1. What this document is, and what it is not

**It is not the list of endpoints.** That is the OpenAPI description, task **M8**,
owned by Moïse and generated from the server code. There is exactly one source of
truth for *what endpoints exist and what they return*, and it is the running
server.

**This document holds the conventions that the description and both clients obey.**
The things that do not appear in any single endpoint, but that cause a painful
merge when two people guess differently: casing, identifiers, dates, the shape of
an error, how a breaking change is announced.

The difference matters. If this file ever contradicts the served OpenAPI
description, **the description wins and this file is wrong** — fix it here, do not
patch around it in a client.

## 2. Two rules that prevent most of the pain

**Rule 1 — Clients never hand-write request or response types.** They are
generated from the served OpenAPI description. A hand-written type is a second
copy of the contract that drifts silently; a generated one breaks loudly at build
time, which is what we want.

**Rule 2 — The server is the only place business logic lives.** A rule
implemented in the web client is a rule the Android client does not have, and the
quotas are counted on the **less complete client**. If a client needs to decide
something, the server tells it what to decide.

## 3. Conventions

Each of these needed to be decided *once*. The cost of deciding late is that
someone rewrites working code, so they are decided here.

| Subject | Rule | Why |
| ------- | ------------- | --- |
| Base path | `/api/v1` | Versioned from the first commit; adding v2 later must not break a released APK that users have installed |
| JSON casing | **`snake_case`** everywhere, in both directions | One rule, no exceptions, no mapping layer. Chosen over `camelCase` because the persistence layer is PostgreSQL, whose convention is already `snake_case`: one translation boundary instead of two |
| Identifiers | UUID v4, as strings | No guessable sequential ids, and they can be generated client-side for idempotency (see ENG-RETRY) |
| Dates and times | ISO 8601 with an explicit offset, always UTC on the wire (`2026-12-16T09:00:00Z`) | Formatting for the user is a client concern, and the two clients format differently. The wire never carries a local time |
| Booleans | Real JSON booleans, never `"true"` | — |
| Absent vs null | A field that does not apply is **omitted**; `null` means "known to be empty" | The two mean different things to a generated type |
| Collections | Always an object with a named array, never a bare array: `{"items": [...], "next_cursor": "..."}` | A bare array cannot grow a field later without breaking every client |
| Auth | `Authorization: Bearer <access_token>` | Storage is decided in section 8 |
| Unknown fields | Clients MUST ignore fields they do not know | Lets the server add a field without a coordinated release of two clients |

## 4. Errors — the one section that is not negotiable

Every error response carries this shape, with the same HTTP status semantics:

```json
{
  "error": {
    "code": "AUTH_INVALID_CREDENTIALS",
    "message": "Invalid email or password.",
    "details": { "field": "email" }
  }
}
```

- **`code`** is a stable machine-readable string. It is what the clients switch on.
- **`message`** is English, for developers and logs. **It is never shown to a user.**
- **`details`** is optional and free-form.

**Why this is not negotiable.** The subject requires both clients to work in at
least two languages across the whole main flow. If the server returns
`"Invalid credentials"` as prose, no client can translate it, and a French user
hits an English sentence in the middle of the registration flow — in exactly the
path that is graded. A code can be translated; a sentence cannot.

**Every new error code is added to this table in the same pull request that
introduces it.** A code the clients have never seen falls back to a generic
message, which is a bad user experience, not a crash.

| Code | HTTP | Means |
| ---- | ---- | ----- |
| `AUTH_INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `AUTH_TOKEN_EXPIRED` | 401 | Token expired, client should refresh or re-login |
| `AUTH_NOT_CONFIRMED` | 403 | Right password, but the account is not confirmed yet. Added with M13 |
| `AUTH_FORBIDDEN` | 403 | Authenticated, but not allowed to touch this resource |
| `AUTH_NOT_CONFIRMED` | 403 | Right password, account never confirmed. **Distinct from `AUTH_FORBIDDEN` on purpose:** the user must be told to check their mail, not that they lack a permission |
| `VALIDATION_FAILED` | 422 | Body failed validation; `details` names the fields |
| `WORKFLOW_INVALID_STRUCTURE` | 422 | Fails a structural rule in section 6 |
| `WORKFLOW_UNDECLARED_REFERENCE` | 422 | A `{{ }}` path the source node does not publish |
| `NOT_FOUND` | 404 | No such resource, or not visible to this user |
| `SERVICE_NOT_CONNECTED` | 409 | The workflow needs a service the user has not authorised |
| `RATE_LIMITED` | 429 | Too many requests; `Retry-After` header is set |
| `RUN_MISSING_VALUE` | — | A `{{ }}` reference had no value at runtime. Recorded on the run, not returned to a caller |
| `OAUTH_STATE_INVALID` | 400 | The OAuth2 `state` did not match. The flow is abandoned |
| `NOT_IMPLEMENTED` | 501 | The route is frozen in the contract but its behaviour lands later (OIDC before F1, a provider not configured on this server). Added with M8 |
| `NOT_IMPLEMENTED` | 501 | A connector exists in `about.json` but its reaction is not built yet. Honest, and better than a 500 |
| `INTERNAL` | 500 | Unexpected. Never leaks a stack trace or a path |

> `INTERNAL` never echoes the request path back. `backend.md` records that NestJS
> does this by default and that we turn it off.

**Added on 2026-12-10, after running the clients against the real server.** The
first three codes above were emitted by the server and existed in neither this
table nor either client's map, so both clients would have shown "something went
wrong" for a case they could have explained. They were found by calling the
running stack, not by reading the code — which is the argument for doing that
early rather than at the end.

### Structural failures carry a reason

`WORKFLOW_INVALID_STRUCTURE` and `WORKFLOW_UNDECLARED_REFERENCE` are not enough
on their own: "this workflow is invalid" is not something a user can act on. Both
carry `details.reason`, `details.node_id`, and for a reference failure
`details.param` and `details.reference`.

The reasons come from `backend/src/workflows/workflow.validator.ts` and there are
21 of them — `MERGE`, `CYCLE`, `TOO_MANY_CONDITIONS`, `UNDECLARED_KEY`,
`SOURCE_NOT_BEFORE` and the rest. **Both clients translate every one**, so the
builder can say *"two branches join back together"* and outline the step that
caused it, instead of printing a generic failure.

A reason the client does not know falls back to the generic message. A new one is
added to this contract in the same pull request that introduces it, exactly like
a new code.

## 5. Service discovery — `about.json`

The subject, page 8: the server *"exposes a machine-readable description of the
Services, Actions and REActions available to clients"*, with *"enough information
for clients to discover their identifiers, descriptions and parameters without
hard-coding the catalogue"*, and it *"must be documented, versionable and
consistent with what the clients actually offer."*

**Consequence for both clients: the connector catalogue is never hard-coded.**
The web builder and the Android list are built from this response at runtime. If
`gmail.new_mail` gains a parameter, no client is rebuilt.

Shape, frozen with M8 and M9:

```json
{
  "schema_version": "1.0",
  "server": { "current_time": "2026-12-16T09:00:00Z" },
  "services": [
    {
      "id": "gmail",
      "name": "Gmail",
      "auth": "oauth2",
      "actions": [
        {
          "id": "gmail.new_mail",
          "name": "New mail received",
          "params": [
            { "id": "from", "type": "string", "required": false }
          ],
          "publishes": ["subject", "from", "snippet", "attachment_id", "message_id"]
        }
      ],
      "reactions": [
        {
          "id": "gmail.send_mail",
          "name": "Send a mail",
          "params": [
            { "id": "to", "type": "string", "required": true },
            { "id": "subject", "type": "string", "required": true },
            { "id": "body", "type": "string", "required": true }
          ],
          "publishes": []
        }
      ]
    }
  ]
}
```

### `name` is English, and each client translates it

Every `name` in this response is English, and parameters have **no `name` at
all** — a client builds a parameter's label from its `id`. That is fine for the
contract, which is an interface between programs, but the subject requires both
clients to work in **two languages across the whole main flow**, and the builder
is mostly catalogue text. Translating the chrome and leaving the catalogue in
English leaves a French user reading "New mail received" and "Subject contains"
on the only screen that matters.

**Each client translates it, keyed by id.** The web client does this in
`frontend/src/i18n/catalogue.js`: `cat.cap.<component id>` for an Action,
REAction or condition, `cat.field.<param or published key>` for a parameter.
A missing entry falls back to the server's own `name`, so a connector that
lands before its wording still works and still appears — and
`frontend/scripts/check-i18n.mjs` reads the server's connector sources and
fails the build that added an id nobody translated.

**Android will need the same table** the moment it grows a builder. Its strings
are at parity today only because it does not yet render catalogue names.

**Why not on the server.** Localising `about.json` means `Accept-Language` or a
parallel `name_fr`, agreed by all three of us and sent by every client on every
call. It is the right answer eventually and the wrong size of change two days
before the MVP. If we do it later, the client tables become the fallback rather
than being deleted.

### `pollable` — whether an Action can actually fire

Added 2026-12-15, after three of the four Actions in the catalogue turned
out to be declarations with no implementation behind them.

```json
{ "id": "gmail.new_mail", "name": "New mail received", "pollable": false, ... }
```

**The problem it solves.** `about.json` is what both clients build their
catalogue from, and an Action appears there as soon as a connector declares
it. Whether the hook scheduler can *poll* it is a separate fact that the
description does not carry. A user therefore builds a workflow on
`github.issue_assigned`, saves it, enables it — and it sits at "Never run"
for ever, with nothing anywhere saying why.

On 2026-12-15 that was true of `gmail.new_mail`, `github.issue_assigned` and
`github.review_requested`. Only `timer.weekly_at` has a `poll()`.

**Rule.** An Action carries `pollable: true` when its connector implements
`poll()`, and `false` when it does not. Absent means **true**: the field is
new, and a server that predates it must not have every trigger disabled.

Both clients list a non-pollable Action but refuse to select it, and say
why. The web client already does (`WorkflowEditor.jsx`); it changes nothing
until the server starts publishing the field.

This applies to Actions only. A REAction that is not implemented answers
`NOT_IMPLEMENTED` when it runs, which is a different and already-handled
case.

### `login` — which identity providers this server has configured

Added 2026-12-14, requested by Pacome for the web sign-in screen and needed
identically by the Android one.

```json
"login": {
  "local": true,
  "providers": [
    { "id": "google", "name": "Google" },
    { "id": "github", "name": "GitHub" }
  ],
  "confirmation": { "required": true, "code_length": 6, "code_ttl_seconds": 900 }
}
```

**Implemented 2026-12-14 and `schema_version` is now `"1.2"`** — the block is
additive, and section 9's rule is that an additive change is a minor bump.
`providers` is empty until F1, as below.

`confirmation` is there because the screen that asks for the code **counts down
with it**: how long the code lasts, and therefore when a new one may be asked
for and when the address may be changed. Those are server facts
(`CONFIRMATION_CODE_TTL_SECONDS`, 900 by default), so a client that hardcoded
15 minutes would show a wrong timer on any deployment that changed it, and
`code_length` is published for the same reason — it sizes and validates the
field. Absent, a client falls back to 6 and 900.

**Why it has to come from the server.** A provider needs a client id and secret
that only the deployment knows. A "Sign in with Google" button hard-coded in a
client is a promise the server may not be able to keep — and today it cannot:
the OIDC routes answer `NOT_IMPLEMENTED` until F1. Both clients therefore read
this list and render nothing when it is empty, which is the correct state right
now.

`providers` empty, or `login` absent on an older server, mean the same thing:
no external login is offered. `local: false` would mean password sign-in is
switched off; it is `true` for us.

This is the only field a client needs in order to be finished before F1 is. The
web client already reads it (`loginProviders()` in `frontend/src/api/client.js`)
and will show the buttons the moment the server starts answering with a
non-empty list — no front-end change required.

`schema_version` is a **string** (`"1.0"`), which makes it *versionable* as the
subject requires by name and leaves room for a minor bump that clients tolerate.

`current_time` is **ISO 8601 UTC like every other timestamp**, not Unix seconds.
Section 3 allows no exception: one rule for dates, or clients end up with two
parsers. Connector identifiers come from
[`services.md`](services.md) and must match it exactly.

**`publishes` is the field the builder depends on.** It is how the web client
knows which `{{ }}` references are legal before the user saves, instead of
discovering it from a 422.

## 6. The workflow object

The structural rules below are **imposed by the subject** (page 6) and are not
ours to change:

- the normal chain is linear;
- a condition has **two** successors;
- there is **at most one** condition, and conditions are **not nested**;
- branches **terminate** the workflow and **do not merge**;
- a workflow with no condition, and one with a single reaction, are both valid;
- the engine must demonstrate a workflow with **at least four** reaction nodes,
  and **four must not be a structural maximum** in the data model.

**Structural validity is checked when the workflow is saved**, by the server. The
web client may check the same rules for immediate feedback, but the server's
answer is the one that counts — this is the subject of Pacome's architecture
question in [`architecture-questions.md`](architecture-questions.md).

Shape:

```json
{
  "id": "uuid",
  "name": "Invoice mail triage",
  "enabled": true,
  "trigger": { "node_id": "trigger", "action_id": "gmail.new_mail", "params": {} },
  "nodes": [
    { "id": "node_1", "type": "condition", "expression": "text.contains",
      "params": { "value": "{{ trigger.subject }}", "needle": "invoice" },
      "on_true": "node_2", "on_false": "node_4" },
    { "id": "node_2", "type": "reaction", "reaction_id": "drive.save_attachment",
      "params": { "attachment_id": "{{ trigger.attachment_id }}", "folder": "Invoices" },
      "next": "node_3" }
  ]
}
```

Node ids are what `{{ }}` references point at, so they are **stable for the life
of the workflow** and are never renumbered on edit.

## 7. Data references between nodes

The subject, page 7, states the properties we must have:

- each node type **declares** the keys it may publish;
- references outside that declaration are **rejected when the workflow is saved**;
- missing values at runtime are handled **deterministically** per our documented model;
- **substitution replaces data only and never evaluates user-supplied code.**

Syntax: `{{ trigger.subject }}`, `{{ node_2.file_id }}`.

That last rule binds the clients too: a client must never `eval` a reference, and
never render a substituted value as HTML. React escapes by default and Vue does
too — `dangerouslySetInnerHTML` and `v-html` are banned in this project, as
[`tech-selection/frontend.md`](tech-selection/frontend.md) records.

**Decided — a missing value at runtime fails the node, and the run stops there.**

The run is recorded with `outcome: failed`. In its `nodes` array the offending
node carries `outcome: failed` and `error_code: RUN_MISSING_VALUE`; nodes after
it are not executed. Both clients show the run as failed and name the node.

> **The run shape is the one in 8.3**, and nowhere else. An earlier draft of this
> section used a `status` field with `succeeded`, which 8.3 replaced when we took
> Murchid's richer model. Alexis caught the leftover while writing the M10
> migration — the right place to catch it, since an applied migration cannot be
> edited.

The alternative, substituting an empty string, was rejected: it turns a bug into a
message sent to a real person with a blank where the subject line should be, and
nobody finds out. A visible failure costs a user one run; a silent empty value
costs them trust in the product. The subject requires missing values to be
*handled deterministically according to our documented model* — this is that
model.

Empty branches of a condition are valid and terminate the run with
`outcome: success`. The subject leaves that to us (page 6); doing nothing is a
legitimate outcome of a condition.

## 8. The decisions that were open, and what we chose

### 8.1 Sessions and where the token lives

**Two tokens. A short access token, and a long refresh token.**

| | Lifetime | Web client | Android client |
| --- | --- | --- | --- |
| `access_token` | **15 minutes** | **In memory only.** Never written to `localStorage` or `sessionStorage` | `EncryptedSharedPreferences` |
| `refresh_token` | **30 days** | **httpOnly, Secure, SameSite=Strict cookie**, set by the server | `EncryptedSharedPreferences` |

`POST /api/v1/auth/login` returns the access token in the body. For the web client
it *also* sets the refresh token as a cookie; for Android it returns it in the
body. `POST /api/v1/auth/refresh` accepts the refresh token from either the cookie
or the body — one endpoint, two sources, a few lines on the server.

**Why.** `localStorage` is readable by any script that runs on the page, so one
XSS anywhere in the builder hands an attacker a 30-day session. An httpOnly cookie
is not readable by script at all. Keeping the access token in memory means a page
reload costs one silent refresh call, which is invisible to the user and worth it.

**What we accept.** A cookie brings CSRF exposure, so `SameSite=Strict` is not
optional, and `/auth/refresh` is the only endpoint that reads the cookie. Android
cannot use the cookie path, so the server supports both — a small, deliberate
duplication rather than weakening the web client to match the phone.

This is the server side of **SEC-AUTH**, one of our twelve catalogue points.

### 8.1b Registering: a six-digit code, not a link

A manual registration does not create a usable account. `POST /auth/register`
answers **202**, the server mails a **six-digit code**, and the account cannot sign
in until `POST /auth/confirm` accepts it. Registering through an identity provider
(8.2b) skips all of this: the provider has already proved the address.

| Endpoint | Body | Answers |
| --- | --- | --- |
| `POST /auth/register` | `{ email, password }` | **202**, always — even when the address already has an account |
| `POST /auth/confirm` | `{ email, code }` | **204**; **422 `VALIDATION_FAILED`** with `fields.code` otherwise |
| `POST /auth/confirm/resend` | `{ email }` | **202**, always |
| `POST /auth/login` on an unconfirmed account | | **403 `AUTH_NOT_CONFIRMED`** |

**Registering an address that already exists answers 202 and mails the
address.** It used to answer 202 and send nothing, which is safe for a stranger
and cruel to the owner: they are shown a screen asking for a code that was
never sent, and the resend button does nothing either, because a confirmed
account needs no code. There is no way out of that screen. So the caller still
learns nothing and the address is told instead:

| Existing account | What is sent |
| --- | --- |
| confirmed | "You already have an AREA account", with a link to sign in |
| never confirmed | a fresh code, so whoever closed the page can carry on |

The password on an existing account is **never** touched by a second
registration — that would be account takeover with an email address as the only
credential. This does let `register` send mail to an address the caller does not
own, which is a spam vector bounded by the per-IP rate limit on `/auth`: the
same trade every provider that does this makes. The web client also states the
case on the code screen, to everyone, always, since the server will not.

**A code rather than a link.** A link has to survive a mail client rewriting it and
opens in whichever browser that client prefers, which on a phone is rarely the one
the person registered in. Six digits are read on one device and typed on another.
There is no `?token=` confirmation URL and no `/confirm` page in either client —
the code is typed on the screen that is already waiting for it, which then signs
the person in with the password it still has from a moment earlier.

**The address travels with the code** because the code is stored as
`sha256("confirm:" + user_id + ":" + code)`. Two reasons, both load-bearing: a
six-digit code has only a million values, so a bare hash of one is a table anyone
can precompute; and the salt scopes the stored row to a single account, so a code
issued for one address cannot confirm another. The code itself is never written
down, exactly like a refresh token.

**Every failure answers the same thing.** A wrong code, an expired code and an
address with no account are one 422 with one message. A different answer per case
would tell a stranger which addresses are registered, which is the enumeration hole
that `register` answering 202 unconditionally exists to close. For the same reason
`confirm/resend` answers 202 for an unknown address and sends nothing, and
confirming an **already-confirmed** account answers **204**: pressing the button
twice is not an error, and the end state is the one that was asked for.

**What bounds guessing.** The code lives for `CONFIRMATION_CODE_TTL_SECONDS`
(15 minutes) and the route carries the same rate limit as the rest of `/auth`
(`AUTH_RATE_LIMIT_PER_MINUTE`, 10 per minute per IP). There is no per-account
attempt counter, which is the one thing a bank would add here; it would need a
column and a migration, and we chose the short lifetime plus the rate limit for the
MVP instead. **Written down because it is a real limit, not an oversight.**

**Resending does not revoke the earlier code.** Both work until they expire —
revoking the old one would mean knowing it, which is precisely what is not stored.

**Two waits on the confirmation screen, both in the client.** A new code cannot
be asked for for **three minutes**, and the address cannot be changed while a
code for the current one is still live — it unlocks when that code expires.
Both are shown as a counting clock on the control they gate, rather than a
button that silently does nothing. They exist because mail takes seconds to
arrive and the usual reaction to silence is to press the button again, which
sends a second code and makes the first look broken.

These are **client-side**: the server has no per-account cooldown, and
`POST /auth/confirm/resend` answers 202 to anything inside the per-IP rate
limit. The waits are for impatience; the rate limit is for abuse. Written down
so nobody reads the countdown as a guarantee it is not.

**The three minutes is a client constant, not a published field** — unlike the
code's lifetime, it is a judgement about how long someone will wait, not a fact
about the deployment. Android may pick its own.

**Mail.** `SMTP_HOST` decides: set, the code is really sent; empty, the message is
written to the server log instead. The second is not a stub — it is how the flow is
tested locally, in the e2e suite and during a defence on a laptop with no mail
server (`docker compose logs server`, then type the code). **With confirmation on
and no SMTP host, a production start-up is refused**, because the accounts it would
create could never be used. A mail failure never fails the registration: the
response is 202 regardless and the way back in is the resend button.

### 8.2 Where the OAuth2 redirect lands

> **Two different flows, and this section is about one of them.** *Subscribing to
> a service* (Gmail, Discord) is OAuth2 delegation: the user lets us act on their
> behalf. *Logging in* with an external identity provider is OIDC: it answers who
> the user is. They look alike and are not the same decision. This section covers
> service subscription. OIDC login is **8.2b**.

**It lands on the server, never on a client.**

```
GET /api/v1/oauth/{service}/callback?code=...&state=...
```

The server exchanges the code, encrypts the token (**SEC-CRYPTO**) and stores it,
then redirects the user back to whichever client started the flow. The `state`
parameter carries which one, and is verified on return.

- web → back to the web client, with no secret in the URL
- Android → to the custom scheme `area://oauth/done?status=...`

**PKCE is mandatory on the mobile flow.** A custom scheme can be registered by
another installed app, so without PKCE an intercepted authorization code is
usable. This is exactly the attack Murchid's architecture question is about.

**Why not let the client receive the code.** The exchange needs the client secret.
A secret in a web bundle is public; a secret in an APK is extractable in minutes.
The code never reaches our clients at all.

### 8.2b OIDC login — the contract's constraint, not the design

The design belongs to **Murchid's architecture question**, and his mobile login
screen (M15) is built differently depending on it. The contract fixes only two
things, because both are security properties rather than design preferences:

1. **No client secret ever ships in a client.** It is public in a web bundle and
   extractable from an APK in minutes. Any flow that needs one is driven by the
   server.
2. **PKCE is mandatory on the mobile leg**, whichever flow is chosen. A custom
   scheme such as `area://` can be registered by another installed app, so without
   PKCE an intercepted authorization code is usable by that app.

Everything else — whether the server drives the whole exchange and hands the app
a session, or the app drives it with PKCE against a public client — is open, and
Murchid decides it with Moïse. Both satisfy the two rules above.

### 8.3 Hooks: what the contract guarantees

Polling intervals, scheduling and the dedup mechanism are the server's design and
belong to Moïse's architecture question. What this contract fixes is only what the
clients can see:

- **An Action occurrence triggers at most one run.** Clients may rely on it. How
  it is guaranteed is server-side.
- Every run is readable at `GET /api/v1/runs`, newest first, with `workflow_id`,
  `outcome` (`success` / `failed` / `rejected` / `running`), `started_at`,
  `finished_at`, and a `nodes` array giving each node's `outcome`, its
  `error_code` when it failed, and `attempts`.

  *(This shape comes from Murchid's OpenAPI draft and replaces the single
  `status` + failing-node-id I first wrote. Per-node outcomes let a client show
  which step failed without a second request, `rejected` distinguishes a
  workflow the engine refused from one that ran and failed, and `attempts` is
  where **ENG-RETRY** becomes observable.)*
- **Default polling interval: 60 seconds**, configurable per service by
  environment variable. Named here so both clients can tell a user what "soon"
  means rather than inventing a number.

### 8.2c Discord posts with a bot token, not the user's

Every other provider here takes the user's OAuth2 access token as a bearer
token. **Discord does not for messages.** `POST /channels/{id}/messages` is a
bot endpoint: with the user's token it answers **401**, while `/users/@me` with
the same token answers 200 — measured on 15/12, which is how a REAction counted
as implemented since M22 turned out never to have worked.

So `discord.send_message` sends `Authorization: Bot <DISCORD_BOT_TOKEN>`, the
application's own credential, configured per deployment.

**The user's grant still matters.** The authorize call asks for the `bot` scope
with the Send Messages permission, which is what installs the bot in *their*
server; without connecting Discord there is nowhere to post. The connection is
the permission, the bot token is the credential — they are not the same thing,
and conflating them is what the first implementation did.

**`channel` is a numeric id, not a name.** `general` is refused before the call,
because Discord answers a name with a 404 that reads as "no such channel"
rather than "wrong kind of value".

Without `DISCORD_BOT_TOKEN` the REAction answers `NOT_IMPLEMENTED` and says what
is missing, rather than failing with a 401 the user cannot act on.

### 8.3b A workflow that feeds itself is switched off

A workflow can be its own trigger. "When mail arrives from X with *money* in
the subject" whose REAction sends exactly such a mail to X produces a **new**
message on every poll, so every occurrence id is new, so `hook_events` correctly
lets each one through. The deduplication is working perfectly and the loop runs
for ever. One did this on 15/12: ten runs and ten emails in ninety seconds.

Nothing in the data distinguishes that from a genuinely busy mailbox, so the
only honest signal is the rate. **A workflow that starts more than
`LOOP_GUARD_RUNS` runs (10) inside `LOOP_GUARD_WINDOW_SECONDS` (300) is switched
off**, and the reason is logged at error level. `LOOP_GUARD_RUNS=0` turns the
guard off.

**It switches the workflow off rather than quietly declining to poll it.** A
workflow that reads "On" and is never polled is a lie told by the interface, and
the person needs to know their automation was stopped. A missing or malformed
limit means *no* guard rather than a guard that fires on everything: the failure
mode of this code is switching off somebody's working automation, so it errs
towards doing nothing.

**What it does not do.** It cannot tell you *why*, because a workflow has no
field to carry a reason — the client shows it as simply disabled. Giving a
stopped workflow a reason the UI can show is the obvious next step. The count
also lives in memory, so a server restart rebuilds it; a loop still running is
caught again within one window.

### 8.4 Pagination

**Cursor-based, on every collection, from the first endpoint.**

```
GET /api/v1/workflows?limit=25&cursor=<opaque>
→ {"items": [...], "next_cursor": "..."}
```

`limit` defaults to **25** and is capped at **100**. `next_cursor` is absent on
the last page. The cursor is opaque: clients pass it back and never parse it.

**Why not `?page=2`.** Offset pagination skips or repeats rows when the list
changes between requests, and a run list changes constantly. Cursors do not. It
costs nothing to do now and is a breaking change to retrofit.

### 8.5 Rate limiting

`429` with a `Retry-After` header and the code `RATE_LIMITED`. Applied to
`/auth/login` and `/auth/refresh` first, because credential stuffing is the attack
**SEC-AUTH** must demonstrate protection against. Both clients honour
`Retry-After` and never retry in a tight loop.

### 8.6 What remains genuinely open

Only one thing, and it is not ours to close:

| Question | Who | When |
| -------- | --- | ---- |
| **ORM and migration tool for the server** | Moïse owns it; Alexis is blocked on it for M10 | **Tonight.** See 8.7 |
| Who drives the OIDC login flow (see 8.2b) | Murchid with Moïse | With M13 and M15 |
| A type for each entry in `publishes` | Moïse, requested by Pacome | With M9 |
| Whether `POST /workflows/validate` exists | Moïse, requested by Pacome | With M8 |

Everything else in this document is decided.

### 8.7 ORM and migrations — not decided, and here is how not to be blocked by it

The choice belongs to the server owner. Alexis needs it for M10, and an applied
migration cannot be edited, so it cannot simply wait.

**What is NOT blocked, and can be written today:** the schema itself. Tables,
columns, types, nullability, foreign keys, indexes. None of that depends on the
tool. In particular the contract already fixes several of them:

- UUID primary keys, not sequential ids (section 3)
- `timestamptz`, never `timestamp`, because the wire is always UTC (section 3)
- an index supporting `(created_at DESC, id DESC)` on every listable table,
  because pagination is by cursor (section 8.4)
- `runs.outcome` as `success` / `failed` / `rejected` / `running`, with per-node
  rows carrying `outcome`, `error_code` and `attempts` (section 8.3)
- a **hash** of the refresh token, never the token, with an expiry and a way to
  revoke it (section 8.1)
- the OAuth2 token column encrypted at rest, which is SEC-CRYPTO and Alexis's
  own M12

**The recommendation, to confirm with Moïse and not to impose:** **Prisma**.

| Why | |
| --- | --- |
| Migrations are plain SQL files | Reviewable in a pull request, and the thing that must be right first time is readable by all four of us |
| `$transaction` | `persistence.md` requires a whole workflow to be saved atomically, several nodes at once |
| Generated types | They sit beside the OpenAPI-generated types the clients use, in the same language |
| `@map` | Keeps `snake_case` in the database and in the JSON, which section 3 requires anyway |

What we would be accepting: an extra `prisma generate` step in CI, and a raw-SQL
escape hatch for anything the query builder cannot express.

TypeORM is the more conventional NestJS pairing and is a defensible answer too.
The one thing that is not defensible is **starting the migration before the
answer**, because that is the one artefact we cannot take back.

## 9. Changing the contract without breaking the other two

This is the part that makes merges calm.

**Additive changes** — a new endpoint, a new optional field, a new error code —
need no coordination. Section 3 requires clients to ignore unknown fields, so the
server may ship first.

**Breaking changes** — removing or renaming a field, changing a type, changing an
error code — follow three steps, in this order:

1. Say it in the group chat **before** writing the code, naming the endpoint and
   the field.
2. Add the new form **alongside** the old one, and ship it.
3. Remove the old form only once both clients have merged their side.

A breaking change pushed to `main` without step 1 is the one thing that will cost
us a day we do not have.

**Who owns which files**, so two people do not edit the same thing:

| Area | Owner | Nobody else edits |
| ---- | ----- | ----------------- |
| `backend/` and the OpenAPI description | Moïse | the spec, ever — it is generated |
| `backend/` persistence, migrations | Alexis | migrations already applied |
| `frontend/` | Pacome | — |
| `mobile/` | Murchid | — |
| `docs/api-contract.md` (this file) | Pacome, accepted by Moïse | — |

## 10. Definition of done for an endpoint

An endpoint is done when all five hold. Anything less is not done, whatever the
board says:

1. It appears in the served OpenAPI description, generated from the code.
2. Its error responses are in that description, with codes from section 4.
3. Both clients can call it against the Docker Compose stack.
4. A test fails if the implementation and the description disagree — the subject
   requires this by name for the final milestone.
5. No business rule needed to use it lives in a client.
