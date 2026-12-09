# OpenAPI v0 — what changed from the proposal

- **Owner:** Moïse (M8)
- **Date:** 2026-12-09
- **Frozen description:** [`openapi.json`](openapi.json), generated from the code and served at `/api/v1/docs-json`
- **Starting point:** Murchid's [`openapi-v0-proposal.yaml`](openapi-v0-proposal.yaml) — thank you, it saved a day

The generated description has **the same 22 operations** as the proposal, on the
same paths. Everything below is either additive (clients that ignore unknown
fields are unaffected, contract §3) or fills a gap the proposal left open.

## For both clients

| # | Change | Why | Client impact |
| - | ------ | --- | ------------- |
| 1 | **Paths carry `/api/v1`** in the description; the server entry is `/` | That is how NestJS generates a global prefix. Same URLs as the proposal | Point your base URL at `http://<address>:8080/api/v1`. **`/about.json` outside the prefix answers 404.** `/ping` outside the prefix still works, only for the existing skeletons and `check.sh` |
| 2 | Two error codes added: **`AUTH_NOT_CONFIRMED`** (403) and **`NOT_IMPLEMENTED`** (501) | Login with the right password on an unconfirmed account needed its own message; frozen routes whose behaviour lands later (OIDC, unconfigured providers) need an honest answer | Add two translation keys. Both are in the contract table now |
| 3 | `details` on validation errors: `{ "fields": { "<field>": ["isEmail", …] } }` — constraint **names**, never sentences | Translatable, and it names the input to highlight | Map constraint names if you want field-level messages |
| 4 | Workflow errors carry `details.reason` (`MERGE`, `SOURCE_NOT_BEFORE`, `TYPE_MISMATCH`… 22 values) and `details.node_id` | The builder can point at the faulty node and explain why | Optional: translate `reason` for precise messages, else use the code |
| 5 | OpenAPI **3.0.0**, not 3.1.0 | `@nestjs/swagger` generates 3.0. `nullable: true` instead of `type: [..., null]` | Generators handle both |

## Auth

| # | Change | Why |
| - | ------ | --- |
| 6 | `POST /auth/login` takes an optional **`client: "web" \| "android"`** (default `web`) | The proposal said Android gets the refresh token in the body, but not how the server knows it is Android. **Murchid: send `"client": "android"`** |
| 7 | `POST /auth/refresh`: the presence of `refresh_token` in the body means Android; otherwise the cookie is read | Same rule, no extra field. The refresh token **rotates**: the old one stops working |
| 8 | `POST /auth/logout` needs **no bearer token** | It must work after the access token expired. It reads the cookie or `refresh_token` in the body |
| 9 | `POST /auth/register` answers `202` **even when the email exists** | Otherwise anyone can test which emails have an account |
| 10 | OIDC routes exist and answer `501 NOT_IMPLEMENTED` until F1 | Frozen now so M15 can be built against them |

## Discovery

| # | Change | Why |
| - | ------ | --- |
| 11 | `schema_version` is **`"1.1"`**: a top-level **`conditions`** array lists the expressions a condition node may use (`text.contains`, `text.equals`, `number.gt`) with their params | The builder could not offer conditions without hard-coding them. Additive, hence a minor bump |
| 12 | The Google service id is **`google`**, not `gmail` | `services.md` counts one Google service (one consent for Gmail, Drive, Calendar). Node ids are unchanged: `gmail.new_mail`, `drive.save_attachment`… |
| 13 | `params[].description` and component `description`, optional | Help text for the builder |

## Workflows and runs

| # | Change | Why |
| - | ------ | --- |
| 14 | **The run starts at `nodes[0]`** (documented on `WorkflowInput.nodes`) | The proposal's trigger has no `next`, so the entry node was implicit |
| 15 | Node ids must match `^[a-z][a-z0-9_]{0,39}$` | They appear inside `{{ }}` references |
| 16 | `Workflow` gains `updated_at`; `enabled` is always present in responses | — |
| 17 | `last_run` is **omitted** when the workflow never ran | Contract §3: absent means "does not apply" |
| 18 | `Subscription` gains `id` (equal to `service`) | Every paginated item needs an id for the cursor |
| 19 | `POST /oauth/{service}/start` takes an optional **`?client=android`** | So the callback knows where to send the user back |
| 20 | `GET /oauth/{service}/callback` accepts the provider's `error` parameter, and redirects with `?service=<id>&status=connected\|denied\|error` | A user who clicks "Refuse" at Google must land back in the app with a message, not on a JSON error |
