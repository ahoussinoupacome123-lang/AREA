# Mobile (Android client)

- **Owner:** *(TO BE ASSIGNED — see note below)*
- **Technology:** *(to decide — record it in a selection document like the other layers)*
- **Status:** not started — Plan milestone

> **Nobody owns this yet.** The Plan split gave front-end to Pacome, back-end to
> Moses, persistence and catalogue to Alexis, planning and spikes to Murchid.
> The mobile client is part of the **common base**, and the delivery quotas are
> counted on the **less complete client** — so whatever the Android app is
> missing, the whole project is missing. Assign an owner before the Plan defence.

## What this client is responsible for

The mobile client **consumes and monitors** workflows. Building them is out of
scope: the builder is web only.

| Responsibility | In scope |
| -------------- | -------- |
| Register and log in | Yes |
| Configure the **application server's network address** | Yes — explicitly required |
| List the user's workflows | Yes |
| Enable and disable workflows | Yes |
| Show what the workflows did (execution history) | Yes |
| Subscribe to services via OAuth2 | Yes |
| **Building or editing workflows** | **No — web only** |
| Any business logic | **No — the server owns it** |

## Hard requirements from the subject

- [ ] Targets **Android** (iOS is allowed but is a bonus side quest, not scope)
- [ ] Lets the user **configure the application server's network address**
- [ ] Meets **WCAG AA**, with a committed accessibility audit report
- [ ] Usable in **at least two languages** across the whole main flow
- [ ] The delivered stack produces an **installable Android application**
- [ ] Discovers the catalogue from the server's discovery endpoint — never
      hard-coded

## Why this client decides the grade

Quotas are counted on the less complete client:

| Quota | Required for M = 4 |
| ----- | ------------------ |
| Services | S ≥ 5, at least half behind OAuth2 |
| Actions + REActions | A + R ≥ 10 |

If the web client exposes 12 Actions and REActions and the Android app exposes 7,
**the project counts 7**. Keep the two clients in step, feature by feature.

| Capability | Web | Mobile | In step |
| ---------- | --- | ------ | ------- |
| | | | |

## The contract with the server

Same OpenAPI description as the web client — it covers every endpoint this client
calls, error responses included. A test fails when the implementation and the
description disagree.

| Item | Value |
| ---- | ----- |
| Default server URL | *(fill in)* |
| Where the user changes it | *(fill in — settings screen)* |
| OpenAPI description | *(fill in)* |

## Setup

```sh
# fill in once the stack is chosen
```

## Building the APK

```sh
# fill in — the documentation must state the commands and the resulting artifact
```

## Project structure

*(Fill in once scaffolded.)*

## Conventions

| Topic | Decision |
| ----- | -------- |
| Linter and formatter | |
| Architecture | |
| State management | |
| Navigation | |
| Testing | |
| i18n approach | |
| Commit scope prefix | `feat(mobile): ...`, `fix(mobile): ...` |

## Open questions

| Question | Owner | Status |
| -------- | ----- | ------ |
| Who owns this client? | | **Blocking — decide before 02/12** |
| Native Android, or a cross-platform toolkit? | | |
