# Frontend (web client)

- **Owner:** Pacome
- **Technology:** *(decided in [../../docs/tech-selection/frontend.md](../../docs/tech-selection/frontend.md))*
- **Status:** not started — Plan milestone

## What this client is responsible for

The web client is where users **build** their workflows. It is the only place the
builder exists: the mobile client consumes and monitors workflows but never
creates them.

| Responsibility | In scope |
| -------------- | -------- |
| Register, confirm an account, log in (local + OIDC) | Yes |
| Subscribe to third-party services via OAuth2 | Yes |
| **The builder**: assemble trigger, reactions and the optional condition | Yes — web only |
| Map data between nodes (`{{ trigger.subject }}`) | Yes |
| List, enable, disable workflows, show execution history | Yes |
| Any business logic or rule evaluation | **No — the server owns it** |

> Clients handle presentation and interaction. Business logic and rules belong to
> the application server. A rule implemented in the browser is a rule the mobile
> client does not have.

## Hard requirements from the subject

- [ ] Supports common browsers
- [ ] Meets **WCAG AA**, with a committed accessibility audit report stating what
      was measured, with which tool, on which screens, what was fixed, and what
      was left unfixed and why
- [ ] Usable in **at least two languages** across the whole main flow, from
      registration to the creation of an AREA
- [ ] Reachable locally from the Docker Compose stack
- [ ] Discovers the catalogue of Services, Actions and REActions from the server's
      discovery endpoint — **never hard-coded**

## The contract with the server

The server serves an **OpenAPI** description of its HTTP API plus a browsable
interface. That description is the contract: it covers every endpoint this client
calls, **error responses included**.

**A test fails when the implementation and the description disagree.** If this
client needs a field that is not in the description, the fix is to change the
description and the server, not to work around it here.

| Item | Value |
| ---- | ----- |
| Server base URL (local) | *(fill in)* |
| OpenAPI description | *(fill in — e.g. `/api/openapi.json`)* |
| Browsable interface | *(fill in)* |
| Discovery endpoint | *(fill in)* |

## Setup

```sh
# fill in once the stack is chosen
```

## Running locally

```sh
# fill in
```

## Project structure

*(Fill in once scaffolded. Keep it shallow and explain what each top-level
directory is for, so a teammate reviewing your work can navigate it.)*

## Conventions

| Topic | Decision |
| ----- | -------- |
| Linter and formatter | |
| Component conventions | |
| State management | |
| Routing | |
| Testing | |
| i18n approach | |
| Commit scope prefix | `feat(web): ...`, `fix(web): ...` |

## The builder

The subject leaves the form of the builder free **but justified**: a canvas, a
list of steps, a form-based wizard are all acceptable. Record the choice and the
reason here, because the jury will ask.

**Our choice:**

**Why:**

**What we rejected:**

### Structural rules the builder must enforce

Validity is checked when the workflow is **saved**:

- the normal chain is linear
- a condition has exactly two successors
- there is **at most one** condition, and conditions are never nested
- branches terminate the workflow and never merge
- a workflow with no condition, or with a single reaction, is still valid
- node references must point at keys the earlier nodes actually declare

> The engine must demonstrate a meaningful workflow with **at least four reaction
> nodes**, and the data model must not encode four as a structural maximum.

## Open questions

| Question | Owner | Status |
| -------- | ----- | ------ |
| | | |
