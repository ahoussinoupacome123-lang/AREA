# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** *(fill in)*
- **Deciders:** Pacome, Moses, Murchid, Alexis
- **Informed by:** `area-bootstrap.pdf`, section "Architecture decision records"

## Context

The subject requires us to document important architectural decisions, including
the alternatives considered, the consequences and any later revisions, and the
evaluators ask us to **show where a decision is documented before we explain it**.
Decisions taken in a voice call leave no trace, and by the final defence nobody
remembers which alternatives were rejected or why.

We also need a format that survives the project: each member must be able to
defend one architectural decision they materially contributed to.

## Options considered

| Option | Why it was attractive | Why we did not take it |
| ------ | --------------------- | ---------------------- |
| Nothing written, decisions live in chat | Zero effort | Not searchable, not defensible, and chat history is not accepted as documentation |
| One large architecture document | Single place to look | Rewritten on every change, so the reasoning and the rejected alternatives are lost |
| One ADR per decision, in the repository | Auditable, dated, diffable, sits next to the code | Requires the discipline of actually writing one each time |

## Decision

We record every significant architectural decision as a numbered Markdown file in
`docs/adr/`, starting from `template.md`. Every record states its status
explicitly and names at least one negative consequence we accept.

## Consequences

### Positive

- Every decision can be pointed at during a defence, which is what the evaluators ask for.
- The rejected alternatives survive, so we can answer "why not X" months later.
- `ENG-ADR` is a catalogue feature worth 1 point, so the discipline also scores.

### Negative — at least one, and it must be real

- Writing an ADR costs roughly 20 to 30 minutes each, taken from implementation time.
- Under deadline pressure the habit decays, and a half-maintained ADR directory is
  worse than none because it looks authoritative while being out of date.

### Neutral

- The format is plain Markdown, so it is reviewed through pull requests like code.

## Revisit this if

The directory falls more than two decisions behind reality, in which case we
either restore the discipline or drop the practice explicitly rather than letting
it rot silently.
