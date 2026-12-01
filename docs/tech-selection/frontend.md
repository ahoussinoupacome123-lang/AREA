# Front-end technology selection

- **Owner:** Pacome
- **Date:** 2026-11-28
- **Status:** **accepted** — agreed by the group on 2026-11-28.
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
| Builder ecosystem | 3 | **5** | **3** |
| Team familiarity | 3 | **4** | **2** |
| Accessibility | 2 | **4** | **3** |
| i18n | 2 | **4** | **4** |
| Build speed | 1 | **4** | **5** |
| Bundle size | 1 | **3** | **5** |
| Security defaults | 2 | **4** | **4** |
| **Weighted total (max 70)** | | **58** | **47** |

Scores are 1 to 5, the scale locked in
[`../../decision/matrix.md`](../../decision/matrix.md). The rows above the line
are measurements; the rows below are judgements, and each one has to be
defendable:

| Criterion | React | Vue | Reason for the gap |
| --------- | ----- | --- | ------------------ |
| Builder ecosystem | 5 | 3 | React Flow (`@xyflow/react`) is the reference library for node-based editors: nodes, edges, handles, panning and validation hooks out of the box. Vue Flow is a maintained port of it, but with a smaller community and far fewer worked examples. This is the hardest screen we cannot avoid, so a port is a real risk. |
| Team familiarity | 4 | 2 | **Confirm this row as a group before the defence — it is a fact about us, not about the frameworks.** The proposed scores assume React is the more widely known of the two in the team. If that is wrong, invert it and the result changes. |
| Accessibility | 4 | 3 | Neither framework is accessible or inaccessible by itself. The gap is tooling: `eslint-plugin-jsx-a11y` is mature and widely adopted, and accessible primitives (React Aria, Radix) are more established than their Vue equivalents. Useful because WCAG AA is audited, not self-declared. |
| i18n | 4 | 4 | Honest tie. `vue-i18n` and `react-i18next` are both mature, both cover plurals, dates and lazy-loaded locales. Nothing here separates them. |
| Build speed | 4 | 5 | Measured, but ~1.0 s against ~0.9 s on a near-empty project is noise. Vue takes the point; it should not change anybody's mind. |
| Bundle size | 3 | 5 | Measured: 46.45 kB against 27.61 kB gzipped. Real, and almost entirely framework rather than our code. Weighted 1 because both figures converge once the canvas library, the router and i18n are added. |
| Security defaults | 4 | 4 | Tie, for two reasons that cancel out. React's escape hatch is called `dangerouslySetInnerHTML` — self-warning and trivial to grep for in review, where `v-html` is terser and easier to use without thinking. Against that, Vue's 31-package tree is half the supply-chain surface of React's 63, which matters because SEC-DEPS is one of our selected catalogue points. |

### What actually decided it

**React + Vite, 58 against 47.** Eleven points, and they come almost entirely
from the two criteria weighted 3: the builder ecosystem and team familiarity.

The uncomfortable part, which we say before the jury says it: **the two criteria
we measured are the two that barely count.** Bundle size and build speed both
favour Vue, and together they carry weight 2 out of 14. The criteria that decided
are the two the PoC could not measure in an afternoon. That is a deliberate
weighting, not an oversight — a port of a graph library and an unfamiliar
toolkit cost days of calendar time, while 19 kB of gzipped JavaScript costs
nobody anything on this product. But it means the honest summary is: *the
measurements say Vue, the risks say React, and we weighted the risks higher.*

And the familiarity row is load-bearing. Invert it alone — React 2, Vue 4 — and
the result flips to **Vue 53, React 52**. A one-point margin on a 70-point
scale is not a decision, it is a coin toss with extra steps. So this choice
rests on one factual claim about the team, and that claim has to be true. Check
it at the next stand-up before anyone writes a line of builder code.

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

**We choose: React 18.3 + Vite 5.4.** Weighted total 58 against 47.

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

What decided it is the builder. React Flow is the reference library for
node-based editors and Vue Flow is a port of it, so on the hardest screen of the
project — the one the subject makes compulsory and web-only — React lets us
depend on the original rather than on someone's translation of it. Team
familiarity points the same way, and those two criteria carry weight 3 each.

What we give up is measured and real: twice the gzipped bundle (46 kB against
27 kB), twice the dependency count (63 packages against 31), and a marginally
slower build. The dependency count is the one that actually costs us something,
because SEC-DEPS is one of our selected catalogue points, so every package is a
line in a scan report we have to read. We accept that: a bigger dependency tree
is a chore, whereas a graph library that lags behind its upstream is a risk to
the deliverable.

And one caveat we carry forward rather than hide: the familiarity row is
load-bearing. Invert it and Vue wins by a single point. That claim about the
team is checked at the next stand-up, not assumed.

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| Next.js, Nuxt and other full-stack frameworks | Strongly discouraged by the subject: one codebase blurs the client/server boundary and makes splitting the work harder |
| **Vue 3 + Vite** | Built and measured, and it wins on every number we could measure — but it loses both criteria weighted 3: Vue Flow is a port of React Flow with a smaller community and fewer worked examples, and it is the less familiar of the two in this team |
| **Svelte, SolidJS** | Not tried. The timebox allowed two candidates taken to the same working screen, and we judged that worth more than skimming four; both also have thinner node-editor ecosystems, which is our highest-weighted criterion |
| **Angular** | Not tried. Its size and conventions are a poor return over six weeks with one member on the web client, and nobody in the team has used it |

## 9. What would make us revisit this

- The builder turns out to need a graph library that exists in only one ecosystem
- The accessibility audit finds the toolkit fights us on WCAG AA
- A decision may change when evidence invalidates it, provided the change, its
  reason and its consequences are documented here
