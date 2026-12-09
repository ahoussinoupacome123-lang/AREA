# 0004. Workflow engine: a validated tree, data-only references, fail-fast runs

- **Status:** Accepted
- **Date:** 2026-12-09
- **Deciders:** Moïse (owner of the engine), Pacome (builder), Murchid (ENG-RETRY)
- **Informed by:** subject pages 6–7, [`docs/api-contract.md`](../api-contract.md) §6–7,
  `backend/src/workflows/` (validator, executor) and their tests

## Why this deserved a record

The engine is the product. Its model decides what the builder can draw, what
the validator refuses, what a run looks like on both clients, and where ENG-EXT
and ENG-RETRY plug in. It is also where a user's text meets our code, so a
wrong choice here is a security issue, not a cosmetic one.

## Context

The subject imposes the shape (one trigger, a linear chain, at most one
condition with two non-merging branches, at least four reactions possible but
no maximum) and three properties of references: declared keys only, rejected
at save time, never evaluated. It leaves to us how a workflow is represented,
when it is checked, and what happens when a value is missing at runtime.

## Options considered

| Option | Why it was attractive | Why we did not take it |
| ------ | --------------------- | ---------------------- |
| A general graph (edges list) with the rules checked on top | Future-proof if the subject allowed merges or loops | Every rule of the subject becomes a graph check on a model that allows what we must refuse. More code, more ways to be wrong |
| A template language (Handlebars, Jinja-like) for references | Filters and formatting for free | It evaluates expressions: exactly what the subject forbids. One sandbox escape and user text runs on the server |
| Missing value → empty string | The run "succeeds" | A mail sent to a real person with a blank where the subject should be, and nobody notices. Rejected in the contract §7 |
| Validate only in the builder | Instant feedback | The Android client does not have it, and a rule in a client is a rule the server does not enforce |
| **Nodes that each name their successor(s), entry at `nodes[0]`; one validator on the server; single-level `{{ source.key }}` replaced as text; fail-fast on a missing value** | Each subject rule maps to one check; references cannot execute anything | — (chosen) |

## Decision

- A workflow is a trigger plus a list of nodes. **The run starts at `nodes[0]`**;
  a reaction names its `next`, a condition its `on_true` and `on_false` (either
  may be empty, which ends the run).
- **The server validates at save time**, with one implementation also exposed
  as `POST /workflows/validate` for the builder. It requires every node to have
  exactly one predecessor and to be reachable from the entry — which forbids
  merges, cycles and orphans in one rule — at most one condition, known node
  types, valid parameters, and every reference to point at a node that runs
  **before** on every path, on a key it **declares**, with a compatible type.
- **References are `{{ source.key }}`, one level, replaced as text in a single
  pass.** No expression, no function, no re-expansion of substituted values.
- **A reference with no value at runtime fails the node** (`RUN_MISSING_VALUE`)
  and stops the run; a node that throws fails the same way with its own code.
  Each run records per-node `outcome`, `error_code` and `attempts`.

## Consequences

### Positive

- The validator is short and each refusal names a `reason` and a `node_id`, so
  both clients can point at the faulty node in either language.
- Nothing a user types can execute: substitution is a regular expression over a
  fixed grammar, and a value containing `{{ … }}` or `${…}` stays text (tested).
- ENG-EXT falls out of it: a node type is a declaration (params, publishes,
  execute) read by the validator and the executor alike.
- ENG-RETRY has a single place to wrap (`runNode`), and `attempts` is already
  on the wire.

### Negative — at least one, and it must be real

- **No formatting in references**: no `{{ trigger.date | short }}`, no default
  value. A user who wants a different format needs a dedicated node type.
- **Fail-fast stops useful work**: if node 3 of 5 lacks a value, nodes 4 and 5
  do not run even when they would not need it. We chose a visible failure over
  a partial, silent success.
- **The entry is implicit** (`nodes[0]`): reordering the array changes the
  workflow. The builder must keep the entry first.
- **Validation happens again at every save.** For very large workflows this is
  linear work on each edit; acceptable at our sizes.

### Neutral

- Runs are recorded through a repository interface: in memory now, PostgreSQL
  with M11.

## Revisit this if

- The subject or a selected feature requires merging branches or loops.
- Users repeatedly need formatting inside references.
- ENG-RETRY shows that some failures should skip a node instead of stopping the run.
