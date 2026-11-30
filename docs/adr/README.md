# Architecture decision records

An ADR captures **one decision, its context and its consequences**, and lives in
the repository next to the code. It is what turns "we picked Postgres" into
something a newcomer can evaluate.

## Rules

Two constraints are non-negotiable:

- each record states its **status** explicitly;
- each record names **at least one negative consequence** you are accepting.

> An ADR with no cost attached to it is a press release, not a decision record.

## Self-check

Hand one ADR to someone from another team who was not in the room. They must be
able to restate **your decision and its cost** without asking you a single
question. If they cannot, the record is incomplete.

## Naming

`docs/adr/0001-short-slug.md`, `docs/adr/0002-short-slug.md`, and so on. Start
from [template.md](template.md).
