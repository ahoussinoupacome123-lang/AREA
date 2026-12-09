# API contract: the rules the server and both clients obey

- **Proposed by:** Pacome (web client)
- **Must be accepted by:** Moïse (application server) before it binds anyone
- **Date:** 2026-12-09
- **Status:** **Proposed.** Nothing here is agreed until Moïse signs it off, because
  the server owner carries the cost of every rule in it.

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

These are proposals. Each one only needs to be decided *once*, and the cost of
deciding late is that someone rewrites working code.

| Subject | Proposed rule | Why |
| ------- | ------------- | --- |
| Base path | `/api/v1` | Versioned from the first commit; adding v2 later must not break a released APK that users have installed |
| JSON casing | `snake_case` everywhere, in both directions | One rule, no exceptions, no mapping layer. Pick the other one if Moïse prefers — but pick one today |
| Identifiers | UUID v4, as strings | No guessable sequential ids, and they can be generated client-side for idempotency (see ENG-RETRY) |
| Dates and times | ISO 8601 with an explicit offset, always UTC on the wire (`2026-12-16T09:00:00Z`) | Formatting for the user is a client concern, and the two clients format differently. The wire never carries a local time |
| Booleans | Real JSON booleans, never `"true"` | — |
| Absent vs null | A field that does not apply is **omitted**; `null` means "known to be empty" | The two mean different things to a generated type |
| Collections | Always an object with a named array, never a bare array: `{"items": [...], "next_cursor": "..."}` | A bare array cannot grow a field later without breaking every client |
| Auth | `Authorization: Bearer <token>` | Where the token is *stored* is a client decision and is NOT settled — see section 7 |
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
| `AUTH_FORBIDDEN` | 403 | Authenticated, but not allowed to touch this resource |
| `VALIDATION_FAILED` | 422 | Body failed validation; `details` names the fields |
| `WORKFLOW_INVALID_STRUCTURE` | 422 | Fails a structural rule in section 6 |
| `WORKFLOW_UNDECLARED_REFERENCE` | 422 | A `{{ }}` path the source node does not publish |
| `NOT_FOUND` | 404 | No such resource, or not visible to this user |
| `SERVICE_NOT_CONNECTED` | 409 | The workflow needs a service the user has not authorised |
| `RATE_LIMITED` | 429 | Too many requests; `Retry-After` header is set |
| `INTERNAL` | 500 | Unexpected. Never leaks a stack trace or a path |

> `INTERNAL` never echoes the request path back. `backend.md` records that NestJS
> does this by default and that we turn it off.

## 5. Service discovery — `about.json`

The subject, page 8: the server *"exposes a machine-readable description of the
Services, Actions and REActions available to clients"*, with *"enough information
for clients to discover their identifiers, descriptions and parameters without
hard-coding the catalogue"*, and it *"must be documented, versionable and
consistent with what the clients actually offer."*

**Consequence for both clients: the connector catalogue is never hard-coded.**
The web builder and the Android list are built from this response at runtime. If
`gmail.new_mail` gains a parameter, no client is rebuilt.

Proposed shape, to be frozen with M8 and M9:

```json
{
  "schema_version": 1,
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

`schema_version` is what makes it *versionable*, which the subject requires by
name. Connector identifiers come from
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

Proposed shape:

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

**Open, not decided:** what the engine does when a value is missing at runtime —
abort the run, substitute empty, or skip the node. It must be one of those, chosen
once and documented, because both clients display the outcome.

## 8. What is deliberately NOT settled here

| Question | Who decides | Why it is not here |
| -------- | ----------- | ------------------ |
| Where the session token is stored | Pacome + Murchid **with** Moïse | `localStorage` is readable by any script; an httpOnly cookie is not; Android has its own store. A security decision, not a formatting one |
| Where the OAuth2 redirect lands | Moïse, consumed by both clients | The browser leg ends on a URL carrying a code. Server-side design |
| Polling intervals and dedup | Moïse + Alexis | Moïse's architecture question |
| Pagination defaults | Moïse | Cheap to add once `next_cursor` exists in the envelope |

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
