# Back-end technology selection

- **Owner:** Moses
- **Date:** *(YYYY-MM-DD)*
- **Practical evidence:** the three timeboxed spikes in `spikes/` and `spikes/DISTANCE.md`

> The subject requires each selection document to compare **several**
> technologies against relevant criteria **including security**, to document the
> comparison performed, and to conclude with a concise justified choice
> **supported with practical evidence, such as exploratory code**.
>
> A comparison copied from a blog is not evidence. Only what we ran ourselves is.

## 1. What we actually need

*(State the requirement before the options. What does AREA need from this layer?
Be concrete: the web client owns the workflow builder, the server owns all
business logic, the stack must run under Docker Compose, work is split across
four members in parallel, full-stack frameworks are strongly discouraged.)*

| Requirement | Why it matters here |
| ----------- | ------------------- |
| | |
| | |

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| | | | |
| | | | |
| | | | |

## 3. Criteria

*(The same criteria as `decision/matrix.md`, so the two documents agree.)*

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| | | |
| Security | | *(required by the subject — do not drop this row)* |

## 4. Comparison

| Criterion | Weight | Candidate A | Candidate B | Candidate C |
| --------- | ------ | ----------- | ----------- | ----------- |
| | | | | |
| **Weighted total** | | | | |

## 5. Security review

*(One short paragraph per candidate. Defaults matter more than features here:
what is exposed out of the box, how secrets are read, what the error pages leak,
how dependencies are audited, what the known CVE history looks like.)*

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| | | | |

## 6. What we ran ourselves

*(Link the exploratory code, paste the command and the output. This is the
section the jury asks to see live.)*

```
```

## 7. Decision

**We choose: _(fill in)_**

*(Three or four sentences. Say what decided it, and say what you are giving up.)*

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| | |

## 9. What would make us revisit this

*(A decision may change when evidence invalidates it, provided the change, its
reason and its consequences are documented.)*
