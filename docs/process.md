# Project management method and tools

- **Owner:** Pacome
- **Date:** 2026-11-28
- **Status:** **accepted** — agreed by the group on 2026-11-28. Every line
  here is something we have to defend, so changes are made deliberately and
  dated.

> You are free to choose the planning tool and methodology that best fit your
> project. **However, you must be able to justify your choice and explain how you
> use it.**

## The constraints this method has to fit

| Fact | Consequence |
| ---- | ----------- |
| 4 members | Ceremonies cost a quarter of the team every time they run |
| About 6 weeks, from 23/11 | A week lost is not recoverable |
| 3 **fixed external deadlines** — 02/12, 16/12, final | The cadence is already imposed on us |
| 3 codebases built **in parallel** by different members | Flow and unblocking matter more than throughput |
| The OpenAPI description is the contract between client and server | One member can block three others |
| Evaluation is **individual** | Everyone must understand work they did not write |

## Our method

**Kanban with work-in-progress limits, planned against the milestones.**

**Why this one.** The three defences already give us a rhythm we cannot change,
so Scrum sprints would add a second, competing cadence on top of a real one. With
four people on three parallel codebases, our failure mode is not "we are not
producing enough" — it is "someone is blocked on someone else and nobody noticed
for three days". WIP limits exist exactly for that: when a column is full, nobody
may pull anything new, so the only way forward is to unblock what is already
there.

The uncomfortable part is the point: the blocked column filling up while nobody
may start anything new makes visible the blockage that would otherwise stay
silent until week three.

**What we rejected:**

| Method | Why not |
| ------ | ------- |
| Scrum | Sprint ceremonies for 4 people, on top of three externally fixed deadlines, duplicate a cadence we already have. The roles do not map onto a team where everyone writes code |
| V-model | Needs a stable specification up front. The subject explicitly expects the plan to change when evidence invalidates it, and says an unchanged plan is not inherently better than a revised one |
| Pure XP | We keep the parts that pay here — timeboxed spikes, collective ownership — without committing to pair programming, which we cannot afford across three parallel codebases |
| No method, just a task list | A task list without dependencies is a wish list |

## How we actually run it

| Practice | Cadence | Who runs it |
| -------- | ------- | ----------- |
| Stand-up: what I finished, what I am on, what blocks me | Every working day, 15 min, same time | Rotating |
| Board review against the critical path | Weekly | Pacome |
| Plan update, with the evidence that caused the change | Weekly, and at every milestone | Alexis |
| Retrospective | After each defence | Rotating |

### Definition of done

A task is done when **all** of this is true:

- it is **pushed to `main`** — not on a branch, not local
- the automation passes on that contribution: linter, tests, build
- if it makes a claim, the document backing that claim exists and is linked
- **its author can explain it**, and at least one other member can too

That last line is not decoration. The jury asks members to explain work they did
not write, and we rehearse exactly that before each defence.

### Work in progress limits

| Column | Limit | Basis |
| ------ | ----- | ----- |
| Doing | **2 per person** | Two lets you switch when you hit a wait; three means nothing finishes |
| Blocked | **No limit, but reviewed first at every stand-up** | Hiding blocked items is the failure we are guarding against |
| In review | **3 total** | Four members: if three things await review, reviewing beats starting |

When *Doing* is full, you do not start anything new. You unblock something, or
you review something.

## Tools

| Need | Tool | Why this one |
| ---- | ---- | ------------ |
| Repository | GitHub — [`EpitechPGE3-2026/G-YEP-500-COT-5-1-area-9`](https://github.com/EpitechPGE3-2026/G-YEP-500-COT-5-1-area-9) | Imposed, and it is where the evaluation happens: only what is on `main` at the deadline is graded. A personal mirror exists for convenience, but it is **not** what is graded |
| Board | **[GitHub Projects — AREA Delivery](https://github.com/orgs/EpitechPGE3-2026/projects/762)**, owned by the Epitech organisation and linked to the repository | Issues, pull requests and the board are the same objects. A board that lives elsewhere drifts from the code within a week — and one on a personal account cannot be opened by the APEs |
| Planning and task split | [Google Sheets](https://docs.google.com/spreadsheets/d/1t2CYLSRqJYRAUSmKdV9rNjzard8Bkqdwa_uCdwHK23g/edit) | Faster than issues for the day-by-day split, and shareable with the APEs. Linked from the README as required |
| Chat | The group's WhatsApp | Already where the group talks. Decisions taken there must be written into the repository, because chat is not documentation |
| CI | GitHub Actions | Required from the MVP: on every contribution, automation runs the linter, the tests and the build, and a failure is visible on that contribution |

> **A rule we hold ourselves to:** a decision taken in chat is not a decision
> until it is in the repository. During the defence, before explaining a
> decision, we show where it is documented. If we cannot find our own
> documentation, the explanation does not count.

## Responsibilities

| Member | Owns |
| ------ | ---- |
| Pacome | Web client · project management method and tools · README and board upkeep |
| Moïse | Application server: workflow engine, hooks, OAuth2, OpenAPI |
| Alexis | Persistence and data model · catalogue feature selection · project WBS |
| Murchid | Android client · weighted decision matrix · planning artifacts |

Owner means *the person who answers when the question is asked*, not the person
who works alone.

## How we track progress and spot delays

The signal is **the critical path in `../planning/project-wbs.md`**, not the
number of closed issues. At the weekly review we ask three questions:

1. Did anything on the critical path move? If yes, the MVP date moved — say so now.
2. Is anything in *Blocked* older than two days? That is a dependency we got wrong.
3. Is anyone's *Doing* column full while their tasks are not progressing? That is
   someone stuck who has not said so.

A task that has been in progress for more than two days with no visible commit is
treated as blocked, whether or not its owner called it that.

## Risks we have already named

| Risk | Likelihood | Impact | What we do about it |
| ---- | ---------- | ------ | ------------------- |
| A third-party API is down or rate-limits us during a demo | Medium | High | Keep a fallback recording of every demo relying on an unreliable third party |
| A member is unavailable for several days | Medium | High | Ownership is named, but no component has exactly one person who understands it. Rehearsals cover each other's parts |
| A selected catalogue feature is harder than estimated | High | Medium | Tell the local manager **while the selection can still change** — it can be revised once, at the MVP — and explain it again in the post-mortem |
| The OpenAPI contract drifts from the implementation | High | High | Tests that fail when the description and the implementation disagree |
| The Android client falls behind the web client | High | High | Quotas are counted on the **less complete** client. Parity reviewed weekly, feature by feature |
| OAuth2 credentials handled carelessly | Medium | High | Delegated credential lifecycle documented and defended; encryption at rest is a candidate catalogue feature |

## What would make us change this method

If the stand-up stops being useful, or the board stops matching reality for more
than a few days, we change the method rather than pretend. Any such change is
written here with the evidence that caused it and what it cost — the same
standard we apply to technical decisions.
