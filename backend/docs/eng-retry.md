# ENG-RETRY, step 1: bounded retries with growing delays

- **Owner:** Murchid (with Moïse) · **WBS:** M27 · **Date:** 2026-12-10
- **Code:** [`src/workflows/retry.ts`](../src/workflows/retry.ts), applied in
  [`executor.service.ts`](../src/workflows/executor.service.ts)
- **Tests:** [`retry.spec.ts`](../src/workflows/retry.spec.ts) — 7 cases
- **Configuration:** `RETRY_ATTEMPTS`, `RETRY_BASE_DELAY_MS`

## What it does

A node that fails is attempted again, up to `RETRY_ATTEMPTS` times in total,
waiting `RETRY_BASE_DELAY_MS` and then double that. Shipped default: 3 attempts,
1 s then 2 s. The attempt count is recorded per node on the run, so both clients
can already show "failed after 3 attempts" — the Android client reads
`attempts` today.

**Only the node is repeated.** Not the run, and not the detection. This is the
constraint ENG-RETRY shares with the hook owner's dedup question: *a retry must
not look like a new event, and a new event must not be swallowed as a retry.*
One run row is written whatever happens, which `retry.spec.ts` asserts directly.

## Which failures are repeated, and why

The verdict comes from the code that made the request, not from a guess made
afterwards — [`provider-call.ts`](../src/nodes/connectors/provider-call.ts)
returns it with the error.

| Failure | Retried | Reason |
| ------- | ------- | ------ |
| 429 rate limited | **yes** | The provider is asking us to wait. A growing delay is exactly that |
| 5xx, 408, network, timeout | **yes** | Their side or the network. The request was well formed |
| 401, 403 | no | The grant is gone. Our refresh already ran before the call, so a second attempt sends the same dead token |
| other 4xx | no | Our request is wrong. Sending it again cannot change the answer, and it burns the user's rate limit |
| `RUN_MISSING_VALUE` | no | A reference with no value. Waiting two seconds does not create it |
| `NOT_IMPLEMENTED` | no | A node nobody has written. It will not write itself |
| Anything else | no | An unrecognised failure is treated as permanent on purpose: the default has to be the one that fails visibly rather than the one that hides a bug behind three identical attempts |

Retrying a 401 is the intuitive choice and it is the wrong one. It turns
"reconnect your Google account" into three identical failures spread over three
seconds, and the user still learns nothing.

## What this step does **not** do yet

ENG-RETRY has seven acceptance criteria. This step satisfies three. Stating the
rest plainly, because a feature is worth zero points until all of them can be
observed, and because the gap below is a real defect rather than missing polish.

**A retried REAction can still duplicate its effect.** If Gmail accepts a
message and *then* the response is lost — a 502 from a proxy, a timeout after
delivery — this code sees a retryable failure and sends the mail again. The
user gets two mails. The feature's own description names this: *"a REAction that
sends a message must not send it four times on retry."*

It is not fixed yet because fixing it properly needs somewhere to remember "I
have already performed this effect for this run and this node", keyed so that
the record survives a restart. That is a table, and the schema (M10, Alexis) is
not landed. Writing an idempotency key against the in-memory repository would
demonstrate nothing: the duplicate it prevents is the one that happens *across*
a restart.

| Remaining criterion | What it needs |
| ------------------- | ------------- |
| A side-effecting REAction is protected against duplicate effects | An idempotency key per (run, node), persisted — needs M10 |
| Exhausted work is retained in a dead-letter store, inspectable and replayable | A `dead_letters` table and two routes — needs M10 |
| The evaluator removes the cause and replays a dead-lettered run | The store above, plus a client action |
| Retry, persistence and idempotence explained as dependent on each other | This file, once the three above exist |

## How to see it

```sh
cd backend && npm test        # ENG-RETRY: 7 cases
RETRY_BASE_DELAY_MS=5000 npm start   # slow enough to watch during a demo
```

The logs name each attempt:
`node step of workflow wf-1 failed (RATE_LIMITED), attempt 1 of 3`.
