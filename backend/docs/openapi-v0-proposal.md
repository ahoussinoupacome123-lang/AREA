# OpenAPI v0 — a proposal, to unblock M8

- **Written by:** Murchid (mobile owner), 2026-12-09
- **For:** Moïse, who owns M8 and decides
- **File:** [`openapi-v0-proposal.yaml`](openapi-v0-proposal.yaml) — 15 routes, 12 schemas, OpenAPI 3.1.0
- **Obeys:** [`docs/api-contract.md`](../../docs/api-contract.md)

## Why a client owner wrote a server document

M8 blocks both clients. Rather than wait, this is a first draft of the shape the
two clients need, drawn from `docs/api-contract.md`, `docs/services.md`, the
workflow rules in the subject, and the M8 scope in the WBS.

**It is a proposal, not the contract.** Change anything. And per the contract's
section 1, the description generated from the running server is the single
source of truth for what endpoints exist — this is a starting point for that
description, never a rival to it.

## It obeys the contract, checked rather than claimed

| Contract rule | In this draft |
| ------------- | ------------- |
| Base path `/api/v1` | On the server URL |
| Errors nested under `error` | `ErrorEnvelope`, used by every error response |
| Codes from section 4 only | The `code` field is an `enum` of exactly those eleven |
| Collections are `{items, next_cursor}` | No endpoint returns a bare array |
| `snake_case` everywhere | No capital letter in any property name |
| Cursor pagination, 25 default, 100 max | Shared `limit` and `cursor` parameters |
| UUID v4 identifiers | `format: uuid` on every id |
| ISO 8601 UTC timestamps | Including `about.json`'s `current_time` |
| Absent vs null | `refresh_token` is omitted for web; `connected_at` is nullable |

## What changed after Pacome's contract

The first draft of this file predated `api-contract.md` and disagreed with it on
six points: no base path, a flat error object, bare arrays, different error code
names, a different workflow shape, and a Unix timestamp in `about.json`. All six
now follow the contract. Two things went the other way, and Pacome took them
into the contract: `schema_version` as a string, and the run shape with
per-node outcomes, `error_code` and `attempts`.

## What is deliberately not here

Admin routes (ENG-ADMIN is not selected), metrics (SYS-OBS is not selected), and
anything the MVP does not need. `/runs` is in because mobile shows execution
history at the final milestone, and leaving it out now would mean a breaking
change later — which the contract's section 9 makes expensive on purpose.

## What Pacome asked for, and where it is

Both of his builder blockers are in this draft rather than left as a request:

| Asked for | Where |
| --------- | ----- |
| A type per `publishes` entry | `ComponentSpec.publishes` is now `{id, type}` objects, not bare strings |
| `POST /workflows/validate` | A dry run of the same validation `POST /workflows` performs, writing nothing |

`/workflows/validate` is the clean answer to his architecture question: without
it the builder reimplements the structural rules in JavaScript for immediate
feedback, and the project ends up with two implementations of one
specification — the second being the one the Android client does not have.

Two further points of his were already fixed by the alignment commit and he
read the earlier draft: `ComponentSpec` carries **both** `id` (for references)
and `name` (for the screen), and `about.json`'s `current_time` is ISO 8601 like
every other timestamp. No Unix seconds anywhere.

## The one decision still open that touches this file

Contract section 8.2b leaves **who drives the OIDC login flow** to Murchid with
Moïse. This draft has no OIDC route yet, because the shape differs completely
between the two options:

- **the server drives it** — a route like `/auth/oidc/{provider}/start` and a
  server-side callback, mirroring the service subscription flow in 8.2;
- **the app drives it with PKCE** against a public client, and posts the result
  to something like `/auth/oidc/exchange`.

Both satisfy the contract's two binding rules: no client secret ships in a
client, and PKCE is mandatory on the mobile leg. The mobile login screen (M15)
is built differently in each case, so this is the next thing to settle.

## How to use it

Serve it, or load it in any OpenAPI viewer. If the shape is right, Moïse keeps
it and implements against it. If not, the parts that change are the ones worth
discussing today rather than on 15/12.
