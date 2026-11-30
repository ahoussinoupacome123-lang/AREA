# Front-end technology selection

- **Owner:** Pacome
- **Date:** *(fill in the day you confirm this)*
- **Status:** **proposed — the measurements are real, the decision is yours to confirm.**
- **Practical evidence:** [`frontend/poc/`](../../frontend/poc/) — two candidates, the
  same screen in both, calling `GET /ping` on a configurable server address

> The subject requires this document to compare **several** technologies against
> relevant criteria **including security**, to document the comparison performed,
> and to conclude with a concise justified choice **supported with practical
> evidence, such as exploratory code**.

## 1. What we actually need

The web client is where users **build** workflows. The builder exists nowhere
else: the Android client consumes and monitors.

| Requirement | Why it matters here |
| ----------- | ------------------- |
| A **builder**: nodes, edges, one condition with two branches | The hardest screen in the project, and it only exists here |
| Data mapping between nodes (`{{ trigger.subject }}`) | Needs to show what each earlier node publishes |
| **No business logic in the browser** | Rules belong to the server; a rule implemented here is a rule the Android client does not have |
| **WCAG AA**, audited | Required for both clients |
| **Two languages** on the whole main flow | Required for both clients |
| Built and served from Docker Compose | Required |
| Built in parallel with the server by a different member | The OpenAPI description is the contract |

**Full-stack frameworks are excluded before the comparison starts.** The subject
strongly discourages them: a single codebase blurs the client/server boundary
this project is graded on and makes splitting work between members harder. That
removes Next.js and Nuxt, and it is the first thing to say if asked why they are
absent.

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| React + Vite | React 18.3, Vite 5.4 | Pacome | [`frontend/poc/react-vite/`](../../frontend/poc/react-vite/) |
| Vue 3 + Vite | Vue 3.5, Vite 5.4 | Pacome | [`frontend/poc/vue-vite/`](../../frontend/poc/vue-vite/) |

Both are SPA + bundler, so the comparison is about the toolkit and not about the
architecture.

## 3. Criteria

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| Ecosystem for the **builder** (graph/canvas libraries) | **3** | The builder is the hardest screen and the one we cannot avoid |
| Team familiarity | **3** | Six weeks, four members, three codebases in parallel |
| Accessibility story towards WCAG AA | **2** | Required and audited; a toolkit that fights you here costs real days |
| Internationalisation support | **2** | Required on the whole main flow |
| Build and dev-server speed | **1** | Pleasant, rarely decisive |
| Bundle size | **1** | Matters less than it looks for an authenticated tool used on a desktop |
| **Security defaults** | **2** | Required by the subject — see section 5 |

> Weights locked before anyone scored. The individual scores and the divergences
> above two points belong in [`../../decision/matrix.md`](../../decision/matrix.md).

## 4. Comparison

Measured on this machine, Node v22.22.1, npm 9.2.0, cold install, production build.

| Criterion | Weight | React + Vite | Vue + Vite |
| --------- | ------ | ------------ | ---------- |
| Packages installed | — | 63 | 31 |
| Cold `npm install` | — | 12 s | 7 s |
| Production build | — | ~1.0 s | ~0.9 s |
| `node_modules` | — | 43 MB | 40 MB |
| JS bundle | — | 144.00 kB (46.45 kB gzip) | 69.39 kB (27.61 kB gzip) |
| `dist/` total | — | 160 KB | 84 KB |
| Builder ecosystem | 3 | *(score)* | *(score)* |
| Team familiarity | 3 | *(score)* | *(score)* |
| Accessibility | 2 | *(score)* | *(score)* |
| i18n | 2 | *(score)* | *(score)* |
| Build speed | 1 | *(score)* | *(score)* |
| Bundle size | 1 | *(score)* | *(score)* |
| Security defaults | 2 | *(score)* | *(score)* |
| **Weighted total** | | | |

**Both PoCs were verified:** they install, they build, they serve over
`vite preview` (HTTP 200), and a target answering `GET /ping` with exactly
`{"status":"ok"}` was reached over HTTP.

## 5. Security review

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| React + Vite | Escapes interpolated values by default | `dangerouslySetInnerHTML` is the documented escape hatch and is easy to reach for | Ban it in review; it should appear nowhere in this client |
| Vue + Vite | Escapes interpolated values by default | `v-html` is the equivalent escape hatch, and shorter to type | Same ban, same review rule |

Points that apply to **both**, and that matter more than the framework choice:

- **Where the session token lives.** `localStorage` is readable by any script on
  the page; an httpOnly cookie is not. This is a decision to take with the server
  owner, not independently.
- **The OAuth2 redirect.** The browser leg of the flow ends on a URL carrying a
  code. Where it lands and what reads it is a server-side decision we consume.
- **Node substitution.** `{{ trigger.subject }}` is **data substitution only** —
  the subject requires that it never evaluates user-supplied code. No `eval`, no
  dynamic template compilation on user input, in either framework.
- **Dependency surface.** 63 packages against 31 is not a security verdict on its
  own, but it is the surface a dependency scanner will look at. `SEC-DEPS` is a
  1-point catalogue feature that would cover this.

## 6. What we ran ourselves

```sh
cd frontend/poc/react-vite && npm install && npm run build   # 63 pkgs, 12 s, 144 kB
cd frontend/poc/vue-vite   && npm install && npm run build   # 31 pkgs,  7 s,  69 kB
```

Full method, instructions and caveats: [`frontend/poc/README.md`](../../frontend/poc/README.md).

**Attach a screenshot of each PoC showing a PASS before the defence.**

## 7. Decision

**We choose: _(fill in — read the caveat below first)_**

> **What the PoC proves, and what it does not.** The numbers above are real, but
> this screen uses almost none of either framework. Bundle size and install time
> are the **least** important criteria in the table, and they are the only ones
> the PoC measured. The three criteria weighted 3 and 2 — builder ecosystem, team
> familiarity, accessibility — are **not** measured by it.
>
> So either extend the PoC towards a builder prototype before concluding, or
> state here plainly that the decision rests on team familiarity and the builder
> ecosystem, and say what evidence supports that. Both are defensible. Pretending
> a 75 kB bundle difference decided it is not.

*(Three or four sentences: what decided it, and what you are giving up.)*

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| Next.js, Nuxt and other full-stack frameworks | Strongly discouraged by the subject: one codebase blurs the client/server boundary and makes splitting the work harder |
| *(the candidate you do not pick)* | *(fill in)* |
| Svelte, Angular, Solid | *(fill in: not tried, and say why — time, or no team exposure)* |

## 9. What would make us revisit this

- The builder turns out to need a graph library that exists in only one ecosystem
- The accessibility audit finds the toolkit fights us on WCAG AA
- A decision may change when evidence invalidates it, provided the change, its
  reason and its consequences are documented here
