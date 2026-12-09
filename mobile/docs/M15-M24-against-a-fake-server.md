# M15 and M24, built before the server existed

- **Owner:** Murchid
- **Date:** 2026-12-09
- **Tasks:** M15 (mobile login screen), M24 (list workflows, enable/disable)

## Why these were built against a fake server

Both tasks depend on the server: M15 on M13 (local auth) and M8 (the frozen
OpenAPI), M24 on M8 and M15. Neither had landed, and the MVP is on 16/12.

Waiting would have cost the two tasks. Instead the screens are built against
[`FakeAreaApi`](../app/src/main/java/com/area/mobile/data/FakeAreaApi.kt),
which answers exactly the shapes drafted in
[`backend/docs/openapi-v0-proposal.yaml`](../../backend/docs/openapi-v0-proposal.yaml),
itself aligned with [`docs/api-contract.md`](../../docs/api-contract.md).

**Swapping in the real server is one line**, `USE_FAKE_SERVER` in
`MainActivity`. `HttpAreaApi` is written and compiled; it has simply never
been pointed at a running server, because there is none.

## The fake is not a happy path

A screen built only against success does not survive a demo. The fake refuses
things, on purpose:

| What the fake does | What it exercises |
| ------------------ | ----------------- |
| Wrong password → `AUTH_INVALID_CREDENTIALS` | The error path of the login screen |
| Not signed in → `AUTH_TOKEN_EXPIRED` | What the list does without a session |
| "Urgent issue escalation" failed its last run at `node_2`, 3 attempts | The failed-run row, and where **ENG-RETRY** becomes visible |
| "Review requested" refuses to be enabled → `SERVICE_NOT_CONNECTED` | The optimistic switch springing back |
| 450 ms of latency on every call | The loading states, which are designed rather than assumed |

## Three decisions in this code worth defending

**1. The client never shows a sentence the server wrote.** Every failure
carries the contract's error **code**, and
[`ErrorMessages.kt`](../app/src/main/java/com/area/mobile/ui/ErrorMessages.kt)
is the single place it becomes a sentence, in the user's language. A code this
client has never seen falls back to a generic message instead of crashing, so
the server may add one without a coordinated release. This is the client half
of `api-contract.md` section 4.

**2. The toggle is optimistic, with a rollback.** Flipping the switch updates
the row immediately and calls the server; if the server refuses, the row
springs back and the reason is announced. A switch that waits for a round trip
feels broken on a phone, and one that never springs back lies about the state
of the product.

**3. Tokens go to the Android Keystore.** `SessionStore` uses
`EncryptedSharedPreferences`, as `api-contract.md` section 8.1 requires, so a
device backup or a pull of the app's data folder yields ciphertext. That is the
first claim **SEC-AUTH** has to demonstrate, and the reason `allowBackup` is
off in the manifest.

## What this does not prove

The screens have not been driven against a real server, because none exists.
`HttpAreaApi` compiles and implements the drafted contract, and that is all
that can honestly be said today. The moment M8 and M13 land, the flag flips and
the same screens are exercised for real — and that is the test that counts.

## Addendum, 9 December: aligned to the frozen description

M8 landed the same day (`1319aee`, OpenAPI v0 frozen in
[`backend/docs/openapi.json`](../../backend/docs/openapi.json)). The server
owner started from this client's proposal and documented his 20 departures from
it in [`openapi-v0-changes.md`](../../backend/docs/openapi-v0-changes.md).

Three of them reach this client. None of them changed a screen.

| Change | What it required here |
| ------ | --------------------- |
| 6 — `POST /auth/login` takes `client: "web" \| "android"` | `login` now sends `"client": "android"` |
| 7 — the refresh token rotates, and its presence in the body identifies Android | `refresh()` added; it writes the rotated token back before returning |
| 2 — two new error codes, `AUTH_NOT_CONFIRMED` and `NOT_IMPLEMENTED` | Two keys in each language, mapped in `ErrorMessages.kt` |

**Change 6 was a real break, not a cosmetic one.** The default is `web`, and a
web client receives its refresh token as an httpOnly cookie rather than in the
body. Had this client kept quiet about being Android, login would have
succeeded, the response would have carried no `refresh_token`, and the session
would have ended fifteen minutes later with no way to renew it — on a screen
that showed no error at any point. One missing field, failing silently, a
quarter of an hour after the demo starts.

**Change 7 has the same shape.** The refresh token is single-use: the exchange
returns a new one and kills the old one. A client that sends its stored token
and forgets to store the answer works exactly once. `SessionStore.save` now
also keeps an absent field rather than overwriting it with `null`, because a
refresh response carries no `user` object, and erasing the stored email on
every renewal would have logged the user out of their own name.

`FakeAreaApi` rotates its token too, and refuses a replay. A fake server that
only ever says yes would have hidden both of these.

**What is still unproven.** The screens have still not run against the real
server. It is now built, but it stores everything **in memory** — its own
`users.repository.ts` says so, pending M10/M11 — so a restart drops every
account. The flag in `MainActivity` stays on the fake until the stack comes up
with a database behind it.
