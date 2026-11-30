# Backend (application server)

- **Owner:** Moses
- **Persistence owner:** Alexis
- **Technology:** *(decided in [../../docs/tech-selection/backend.md](../../docs/tech-selection/backend.md))*
- **Persistence:** *(decided in [../../docs/tech-selection/persistence.md](../../docs/tech-selection/persistence.md))*
- **Status:** not started — Plan milestone

## What this server is responsible for

**All the business logic.** Both clients are presentation only, so anything that
decides, validates, schedules or persists lives here.

| Responsibility | Notes |
| -------------- | ----- |
| Accounts: creation, confirmation, authentication | Local username and password, **and** OIDC |
| Delegated access to third-party services | OAuth2, with credentials stored for unattended hooks |
| Declaring Services, Actions and REActions | Exposed to clients through the discovery endpoint |
| Detecting Actions — the **hooks** | Must run with no client open |
| Walking workflows and running REActions | Including the condition branch |
| Passing data between nodes | Substitution replaces data only, **never evaluates user code** |
| Validating workflows structurally | At save time |
| Serving an **OpenAPI** description and a browsable interface | This is the contract with both clients |

## Hard requirements from the subject

- [ ] Serves an OpenAPI description covering every endpoint the clients call,
      **error responses included**
- [ ] Serves a browsable interface for that API
- [ ] Exposes a machine-readable discovery endpoint with enough information for
      clients to find identifiers, descriptions and parameters **without
      hard-coding the catalogue**
- [ ] Hooks run **autonomously**, with no client open
- [ ] Hooks do not treat the same occurrence as a new event indefinitely
- [ ] Business logic is isolated behind abstractions
- [ ] Tests prove the OpenAPI description matches the implementation

## Authentication: two different problems

| | Question it answers | Used for |
| --- | --- | --- |
| **OIDC** | *Who is the user?* | Logging into AREA with an external identity |
| **OAuth 2.0** | *What may the application do on the user's behalf?* | Acting inside a service later, unattended |

A provider may participate in both flows, but they solve different problems.
How external identities are linked to local users, and the **lifecycle of
delegated credentials**, belong to our data and security design and must be
documented and defended.

**Our model:**

**Where delegated credentials live, and how they are refreshed and revoked:**

## The workflow engine

Three kinds of node:

- a **trigger** node, representing the Action
- **reaction** nodes, representing REActions
- an optional **condition** node, sending execution into one of two branches

An AREA is the smallest possible workflow: one Action, one REAction.

### Structural rules, checked at save time

- the normal chain is linear
- a condition has exactly two successors
- at most one condition, never nested
- branches terminate the workflow and do not merge
- workflows without a condition, and with a single reaction, remain valid
- the engine must demonstrate a workflow with **at least four reaction nodes**,
  while the data model must **not** encode four as a structural maximum

Decisions the subject leaves open — for example whether an empty branch is valid
— belong to us, and must be documented here and applied consistently.

**Our decisions on the open points:**

| Open point | Our decision | Why |
| ---------- | ------------ | --- |
| Is an empty branch valid? | | |
| What happens when a REAction fails mid-chain? | | |
| What happens when a referenced value is missing at runtime? | | |

### Data between nodes

- each node type **declares** the keys it may publish
- references outside that declaration are **rejected when the workflow is saved**
- missing values at runtime are handled **deterministically**, per our documented model
- substitution replaces data only and **never evaluates user-supplied code**

## Hooks

The essential element: detects Actions and starts the corresponding workflow
without a client being open.

| Decision | Ours | Why |
| -------- | ---- | --- |
| Polling or webhooks, per service | | |
| How an event is identified (dedup key) | | |
| How events are scheduled | | |
| How processed events are persisted | | |
| What happens after a restart | | |

> How events are identified, scheduled and persisted is an architectural decision
> to document and defend. Record it as an ADR in `docs/adr/`.

## Services, Actions and REActions

Quotas for a group of 4 (`M = 4`): **S ≥ 5** services with at least half behind
OAuth2, and **A + R ≥ 10**. Counted on the **less complete client**.

| Service | OAuth2 | Actions | REActions | Owner | Real use case it enables |
| ------- | ------ | ------- | --------- | ----- | ------------------------ |
| | | | | | |

> The value of a connector is the **real use case** it enables, not its presence
> in a count. A service added only to reach the number is worth nothing.

## Setup

```sh
# fill in once the stack is chosen
```

## Running locally

```sh
# fill in
```

## Project structure

*(Fill in once scaffolded.)*

## Conventions

| Topic | Decision |
| ----- | -------- |
| Linter and formatter | |
| Error handling | |
| Migrations | |
| Testing | |
| Commit scope prefix | `feat(server): ...`, `fix(server): ...` |

## Open questions

| Question | Owner | Status |
| -------- | ----- | ------ |
| | | |
