# MoSCoW: our own feature list

- **Owner:** Pacome
- **Date:** *(fill in the day the team confirms this)*
- **Status:** **proposed — confirm once the catalogue selection (T20) is settled.**
  The *Must have* bucket is not a judgement call: it is the common base the
  subject imposes. The other three are ours to argue about.
- **Exercise:** `area-bootstrap.pdf`, "A party on a fixed budget"

> Two rules make this work: the **won't have this time** bucket cannot be empty,
> and everything dropped into it has to be **said out loud to the group**, not
> silently deleted.

Our fixed budget is not money. It is **six weeks, four people, three codebases**.

## Must have

Without these there is no product. Every line is imposed by the subject, so
nothing here is negotiable — it is listed so we can see how little room is left.

| Item | Why it cannot be dropped |
| ---- | ------------------------ |
| Account creation, confirmation, local authentication | The whole product is per-user |
| OIDC authentication | Explicitly required |
| OAuth2 delegated access, with credentials stored for unattended hooks | Without it the hooks cannot act on the user's behalf |
| At least **5 services**, at least half behind OAuth2 | `S ≥ 1 + M`, with M = 4 |
| At least **10 Actions + REActions** | `A + R ≥ 2M + 2` |
| Workflow model: trigger, reactions, one optional condition with two branches | The core of the product |
| Structural validation when a workflow is saved | Required behaviour |
| Data passing between nodes, with declared keys and no code evaluation | Required behaviour |
| **Hooks running with no client open**, without re-firing the same occurrence | The essential element of the project |
| Service discovery endpoint | Clients must not hard-code the catalogue |
| OpenAPI description plus a browsable interface | The contract between server and clients |
| Web client with the builder | The builder is web only |
| Android client: list, enable, disable, monitor, configurable server address | Quotas count the less complete client |
| Both clients at **WCAG AA**, in **two languages** | Explicitly required, and audited |
| The whole stack reproducible with Docker Compose, producing an installable APK | Required |
| CI running linter, tests and build on every contribution | Required from the MVP |
| **8 catalogue points**, fully delivered | `D ≥ 2M`. Unfinished is worth zero |
| `README.md` and `HOWTOCONTRIBUTE.md` | Required at the final milestone |
| Accessibility audit report, final planning, post-mortem | Required at the final milestone |

**What this tells us:** the common base alone fills most of the six weeks. The
buckets below are small on purpose.

## Should have

Not required, but the product is noticeably worse without them, and they are
cheap next to the base.

| Item | What we lose without it |
| ---- | ----------------------- |
| Readable execution history: what ran, when, what it produced, why it failed | Users cannot tell a workflow that did nothing from one that broke |
| Clear error messages when a service connection expires or is revoked | The user sees a dead workflow and no reason |
| A builder that shows what each node publishes, so references can be picked rather than typed | Typing `{{ node_2.file_id }}` from memory is where users give up |
| One or two services beyond the five required, if they serve a real use case | Margin if a third-party API turns out to be unusable |
| Seeded demo data, so a demo does not depend on a live third party at the wrong moment | We have a recording, but a live demo is better |

## Could have

Only if the base is finished and the catalogue points are observable.

| Item | What it would add |
| ---- | ----------------- |
| Dark mode and visual polish on both clients | Visual polish supports communication, but never replaces technical evidence |
| Duplicating a workflow | Saves the user retyping a near-identical automation |
| Filtering and searching the workflow list | Only matters once a user has many workflows |
| Showing a dry-run of a workflow before enabling it | Pleasant, genuinely hard to do correctly |

## Won't have this time

**This bucket cannot be empty, and each line was said out loud.**

| Item | Why not now | Would we revisit it |
| ---- | ----------- | ------------------- |
| **An iOS client** | The subject calls it a bonus side quest. Android alone already decides our quotas, since they count the less complete client | Only if both clients are complete well before the final milestone — which will not happen |
| **More than 8 catalogue points** | Nine points half-delivered score less than eight fully delivered, because unfinished is worth zero | No. Depth over count |
| **A collaborative or real-time builder** | Multi-user editing is a project of its own | No |
| **Sharing workflows between users** | That is `ENG-TEMPLATES`, a 3-point catalogue feature. It is in or out as a deliberate catalogue choice, never as a bonus we slip in | Only as a catalogue selection at T20 |
| **A connector count beyond what we can demonstrate** | A service added only to reach a number, with no real use behind it, is worth nothing | No |
| **Our own OAuth2 provider** | We consume OAuth2, we do not implement an authorization server | No |
| **Kubernetes, unless chosen from the catalogue** | `SYS-K8S` is 3 points. Docker Compose is what is required | Only as a catalogue selection |

## Effort split

We choose how much of our effort each bucket may consume, and we justify it.

| Bucket | Share of our effort | Why |
| ------ | ------------------- | --- |
| Must have | **70 %** | The common base plus 8 fully delivered catalogue points. Anything less and the project does not exist |
| Should have | **20 %** | What turns a product that passes into one that is usable |
| Could have | **0–10 %** | Whatever is left, and some weeks there will be nothing left |
| Reserve | *(inside the 70 %)* | At least one week of the six absorbs something going wrong, because something will |

**A plan where everything is a must have is a plan with no room to absorb a
single bad week.** Ours has roughly one week of slack, and it is already spoken
for: a third-party API that changes, a member unavailable, a catalogue feature
harder than estimated.

## What this cost us

*(Fill in after the group discusses it: which item was hardest to move into
"won't have", and who argued for keeping it? The bootstrap debrief asks exactly
this, and the honest answer is worth more than a tidy table.)*

## When this gets revisited

At the **MVP milestone on 16/12** — the last point at which the catalogue
selection can change. If anything moves between buckets, the move and the
evidence that caused it are recorded here, not silently applied.
