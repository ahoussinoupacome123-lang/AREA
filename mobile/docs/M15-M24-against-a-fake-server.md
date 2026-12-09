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
