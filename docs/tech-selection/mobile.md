# Mobile technology selection

- **Owner:** Murchid
- **Date:** *(YYYY-MM-DD)*
- **Practical evidence:** *(a PoC per candidate: a screen that calls `GET /ping` on a configurable server address, built to an installable APK)*

> The subject requires each selection document to compare **several**
> technologies against relevant criteria **including security**, to document the
> comparison performed, and to conclude with a concise justified choice
> **supported with practical evidence, such as exploratory code**.
>
> A comparison copied from a blog is not evidence. Only what we ran ourselves is.

## 1. What we actually need

The Android client **consumes and monitors** workflows. It lists them, enables
and disables them, and shows what they did. **Building workflows is out of
scope** — the builder is web only.

| Requirement | Why it matters here |
| ----------- | ------------------- |
| Targets Android | Required. iOS is allowed but is a bonus side quest, not scope |
| The user can configure the **server's network address** | Explicitly required by the subject |
| Produces an **installable APK** from the delivered stack | The documentation must state the command and the resulting artifact |
| Meets **WCAG AA** | An accessibility audit report is committed at the final milestone |
| Usable in **at least two languages** | Across the whole main flow, from registration to creating an AREA |
| Reads the catalogue from the discovery endpoint | Never hard-coded |
| Holds no business logic | Rules belong to the application server |
| Feature parity with the web client | Quotas are counted on the **less complete** client |

> Parity is not a nicety here. If the web client exposes 12 Actions and
> REActions and this one exposes 7, **the project counts 7**.

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| *(e.g. native Android — Kotlin + Jetpack Compose)* | | | |
| *(e.g. Flutter)* | | | |
| *(e.g. React Native)* | | | |

*(Pick at least two you actually build and run. Consider whether sharing code or
tooling with the web client's stack is an advantage for a four-person team, and
whether that advantage survives contact with the Android build.)*

## 3. Criteria

*(The same criteria style as `decision/matrix.md`, so the documents agree.)*

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| Time to a running APK on a device or emulator | | |
| Accessibility support (what the toolkit gives us towards WCAG AA) | | |
| Internationalisation support | | |
| Build reproducibility inside the delivered stack | | |
| Team familiarity, and what we want to learn | | |
| Security | | *(required by the subject — do not drop this row)* |

## 4. Comparison

| Criterion | Weight | Candidate A | Candidate B | Candidate C |
| --------- | ------ | ----------- | ----------- | ----------- |
| | | | | |
| **Weighted total** | | | | |

## 5. Security review

Defaults matter more than features here.

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| | | | |

Points worth checking on every candidate, because this client holds a session
and goes through OAuth2:

- where tokens are stored, and whether that storage is encrypted at rest
- whether cleartext HTTP is allowed by default (it usually is not on modern
  Android, and a configurable server address makes this a real decision)
- how the OAuth2 redirect comes back into the app, and whether another app can
  intercept it
- what ends up in the logs in a release build
- how dependencies are audited, and how heavy the dependency tree is

## 6. What we ran ourselves

*(Link the exploratory code, paste the command and the output or a screenshot.
This is the section the jury asks to see live.)*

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
