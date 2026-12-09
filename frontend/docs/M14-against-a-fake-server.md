# M14 — register and sign in, built against a fake server

- **Owner:** Pacome
- **Date:** 2026-12-09
- **Mirrors:** `mobile/docs/M15-M24-against-a-fake-server.md`, which arrives on `main` when `feat/mobile` is merged

## Why

M1 and M8 are not delivered. Waiting for them would leave the web client with
nothing to show at the MVP, so it is written against the **contract** instead of
against a running server — the same decision Murchid took on Android, so both
clients are exercised against the same shapes before the server exists.

The switch is one environment variable. `VITE_USE_FAKE_API=false` sends the same
calls to the real server, and **nothing outside `src/api/client.js` knows which
answered**.

## What the fake refuses, on purpose

A client built only on the happy path does not survive a demo. Every refusal
below is a case the real server will produce, and each one is a screen state we
have now actually seen:

| Case | Code | What it proves |
| ---- | ---- | -------------- |
| Wrong password | `AUTH_INVALID_CREDENTIALS` | The error is readable in both languages, from a code |
| Account never confirmed | `AUTH_FORBIDDEN` + `reason` | A 403 is not always "you are not allowed" — the detail changes the message |
| Password under 12 characters | `VALIDATION_FAILED` + `fields` | The message points at the field rather than saying "something is wrong" |
| Malformed email | `VALIDATION_FAILED` + `fields` | The server validates; the browser check is a convenience, not the authority |
| Six login attempts | `RATE_LIMITED` + `retry_after` | SEC-AUTH: credential stuffing is the attack this feature must resist |

The last one matters beyond this screen: **SEC-AUTH** is one of our twelve
catalogue points, and a rate-limited login is one of the behaviours it has to
demonstrate. The client side of it is built and visible now.

## What the fake does NOT fake

`refresh_token` is **absent** from the session it returns, not null. On the web
the refresh token arrives as an httpOnly cookie that JavaScript cannot read —
contract 8.1 — and section 3 says an inapplicable field is omitted. A fake that
returned one would teach the client a habit the real server will refuse.

## Accessibility, built in rather than retrofitted

- Every input has a real `<label>`, bound by `htmlFor`. A placeholder is not a label.
- On failure, focus **moves to the error**, which carries `role="alert"`. Without
  that a screen-reader user submits the form and is told nothing at all.
- Fields named by `VALIDATION_FAILED` get `aria-invalid` and an `aria-describedby`
  pointing at their own message.
- `autoComplete` is `current-password` when signing in and `new-password` when
  registering, so password managers behave.

## What is left

The real server. When M8 is frozen, the generated types replace the hand-written
shapes in `src/api/client.js`, the fake is deleted, and the screens do not change.
