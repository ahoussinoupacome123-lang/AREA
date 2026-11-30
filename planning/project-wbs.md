# AREA: work breakdown structure

- **Owner:** Alexis
- **Scope:** from today to the MVP defence on **16/12**, then to the final defence
- **Exercise:** `area-bootstrap.pdf` — "Then do it again, on the weeks between
  today and your own first deadline. The second one is always the one people get
  wrong, and it is rarely because the project is harder."

> The subject requires a task breakdown of the whole project **where every task
> is actionable, scheduled, assigned and has its dependencies identified**, and
> the plan must cover the common base, the selected features, documentation,
> verification and the MVP deadline.

## Milestones

| Milestone | Date | What must exist |
| --------- | ---- | --------------- |
| Plan | 02/12 | Technology selections, feature selection, architecture questions, task breakdown, method and tools |
| MVP | 16/12 | Reproducibly deployable product, one workflow running end to end with a trigger, two REActions and one condition, first technical documentation, updated plan, visible progress on a third of the catalogue points |
| Final | *(date)* | Complete product with every selected feature, accessibility audit, final planning, post-mortem, presentation |

## Tasks

| # | Task | Duration | Predecessors | Owner | Due | Milestone |
| - | ---- | -------- | ------------ | ----- | --- | --------- |
| | **Common base — server** | | | | | |
| | Authentication: local username and password | | | | | MVP |
| | Authentication: OIDC | | | | | |
| | OAuth2 delegated access and credential storage | | | | | |
| | Service / Action / REAction model | | | | | MVP |
| | Workflow model: trigger, reaction, condition nodes | | | | | MVP |
| | Structural validation at save time | | | | | MVP |
| | Data passing between nodes (`{{ trigger.subject }}`) | | | | | MVP |
| | Hook execution without a client open | | | | | MVP |
| | Event deduplication | | | | | |
| | Service discovery endpoint | | | | | MVP |
| | OpenAPI description served, plus a browsable interface | | | | | MVP |
| | **Common base — web client** | | | | | |
| | Registration and login | | | | | MVP |
| | Service subscription | | | | | |
| | Workflow builder (web only) | | | | | MVP |
| | Internationalisation, two languages | | | | | |
| | WCAG AA accessibility | | | | | |
| | **Common base — Android client** | | | | | |
| | Configurable server address | | | | | MVP |
| | List, enable, disable workflows | | | | | MVP |
| | Execution history | | | | | |
| | Internationalisation and accessibility | | | | | |
| | **Infrastructure** | | | | | |
| | Docker Compose: everything up with one command | | | | | MVP |
| | APK build | | | | | MVP |
| | CI: linter, tests and build on every contribution | | | | | MVP |
| | **Connectors** — at least 5 services, half behind OAuth2 | | | | | |
| | | | | | | |
| | **Selected catalogue features** | | | | | |
| | | | | | | |
| | **Documentation** | | | | | |
| | README.md | | | | | |
| | HOWTOCONTRIBUTE.md | | | | | Final |
| | Workflow model and failure semantics | | | | | MVP |
| | Persistence model and important data structures | | | | | MVP |
| | Accessibility audit report | | | | | Final |
| | Post-mortem | | | | | Final |

## Critical path to the MVP

```
Task -> Task -> Task -> ...   TOTAL: __ days
```

**Which task moves everything the moment it slips:**

**Which tasks have slack:**

**Where two tasks fight over the same person:**

## Parallelism

The clients and the server are built **in parallel by different members**, and
the OpenAPI description is the contract between them. Note here who is blocked on
whom, and what the contract must freeze first so nobody waits.

| Blocked member | Waiting on | What unblocks them |
| -------------- | ---------- | ------------------ |
| | | |

## Updates

*(A milestone is evidence of progress, not a contract forbidding change. Record
every meaningful change here with the evidence that caused it and the cost of the
decision. An unchanged plan is not inherently better than a revised one.)*

| Date | What changed | Evidence that caused it | Cost |
| ---- | ------------ | ----------------------- | ---- |
| | | | |
