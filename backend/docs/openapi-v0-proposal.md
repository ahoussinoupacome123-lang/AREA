# OpenAPI v0 — a proposal, to unblock M8

- **Written by:** Murchid (mobile owner), 2026-12-09
- **For:** Moïse, who owns M8 and decides
- **File:** [`openapi-v0-proposal.yaml`](openapi-v0-proposal.yaml) — 13 routes, 11 schemas, OpenAPI 3.1.0

## Why a client owner wrote a server document

M8 blocks both clients. Rather than wait, this is a first draft of the shape
the two clients need, drawn from what the team already decided:
`docs/services.md` for the catalogue, the workflow rules from the subject,
`planning/project-wbs.md` for what M8 is meant to cover.

**It is a proposal, not the contract.** Change anything. What the clients need
is that the shape stops moving, not that it is this exact one.

## Three properties the clients depend on, whatever the routes become

1. **Every error carries a machine-readable `code`** such as
   `AUTH_INVALID_CREDENTIALS`, plus an English `message` for developers and
   logs. Both clients are bilingual, so an English sentence from the server
   cannot be shown to a user. This is the point Pacome raised, and it is the
   one change that is expensive to retrofit: every error path would have to be
   revisited.
2. **The catalogue is discovered, never hard-coded.** `/about.json` is the only
   place a client learns which services, Actions and REActions exist, and each
   component declares the keys it may publish — so the builder can offer
   exactly those and the server can refuse a key path to anything else.
3. **Node ids are chosen by the client and stable**, so `{{ node_2.file_id }}`
   can be written before the workflow ever runs.

## Two decisions this draft takes, that are really the team's

- **Bearer token rather than an httpOnly cookie.** The Android client cannot
  use a cookie it may not read. The server can accept both; the mobile client
  cannot work with cookies alone.
- **The server drives the OIDC flow** (`/auth/oidc/{provider}/start`) and hands
  the client a one-time code. The alternative is the client talking to the
  provider with PKCE. Both are defensible, and it is the subject of Murchid's
  architecture question. **Either is fine — it has to be decided, not left
  open**, because the mobile login screen (M15) is built differently in each
  case.

## What is deliberately not here

Admin routes (ENG-ADMIN is not selected), metrics (SYS-OBS is not selected),
and anything the MVP does not need. `/runs` is in because the mobile client
shows execution history at the final milestone, and because leaving it out now
would mean changing the contract later.

## How to use it

Serve it, or load it in any OpenAPI viewer. If the shape is right, Moïse keeps
it and implements against it; if not, the parts that change are the ones worth
discussing today rather than on 15/12.
