# T13 — Front-end PoC

- **Owner:** Pacome
- **Task:** T13 — two options, one screen that calls `GET /ping`
- **Date run:** 2026-11-30

Two candidates, the same screen in both, so the comparison is about the toolkit
and not about the feature.

| Candidate | Folder | Dev port |
| --------- | ------ | -------- |
| React + Vite | [`react-vite/`](react-vite/) | 5173 |
| Vue + Vite | [`vue-vite/`](vue-vite/) | 5174 |

## Why these two

Both are **SPA + bundler**, not full-stack frameworks. The subject strongly
discourages full-stack frameworks, because a single codebase blurs the boundary
this project requires between clients and server and makes splitting the work
between members much harder. That rules out Next.js and Nuxt, and it is the
first thing to say if the jury asks why they are not in the comparison.

Svelte, SolidJS and Angular were not built. The reasoning, and the weakness in
it, is recorded in section 8 of
[`../../docs/tech-selection/frontend.md`](../../docs/tech-selection/frontend.md):
the candidate pair was already filtered by the node-editor ecosystem, which is
the same criterion that then separated the two survivors.

## What the screen does

The same in both, on purpose:

- an input for the **application server address**, defaulting to `http://localhost:8080`
- a **Ping** button that calls `GET {address}/ping`
- a verdict: PASS only when the body is **exactly** `{"status":"ok"}`
- the raw body, the HTTP status and the round trip in milliseconds
- a failed request is caught and shown, it does not crash the page

The address is configurable because the server's address is not a constant: the
Android client is explicitly required to let the user configure it, and the web
client talks to whatever the Docker Compose stack exposes.

## How to run

You need something answering `GET /ping` on port 8080. The three backend spikes
(T10, T11, T12) produce exactly that — point the PoC at whichever one is running.

```sh
cd frontend/poc/react-vite   # or vue-vite
npm install
npm run dev                  # http://localhost:5173  (vue: 5174)
```

Then set the address to the running server and press **Ping**.

> If the browser shows a CORS error rather than a response, that is the spike
> server missing `Access-Control-Allow-Origin`, not the front-end. Worth noting
> in that spike's `SPIKE.md`: it is the kind of default that separates two
> backend frameworks.

## Measurements

Taken on this machine with Node v22.22.1 and npm 9.2.0, from a cold `npm install`
and a production `npm run build`.

| | React + Vite | Vue + Vite |
| --- | --- | --- |
| Packages installed | 63 | 31 |
| Install time | 12 s | 7 s |
| Build time | ~1 s | ~0.9 s |
| `node_modules` | 43 MB | 40 MB |
| JS bundle | 144.00 kB (46.45 kB gzip) | 69.39 kB (27.61 kB gzip) |
| CSS bundle | 1.28 kB (0.58 kB gzip) | 1.28 kB (0.58 kB gzip) |
| `dist/` total | 160 KB | 84 KB |

**Verified:** both build, both serve over `vite preview` (HTTP 200), and a target
answering `GET /ping` with exactly `{"status":"ok"}` was reached over HTTP.

> **Rerun these numbers yourself before the defence.** They depend on the machine
> and on a warm or cold npm cache, and you must be able to say how you obtained
> them. Numbers you cannot reproduce are not evidence.

## What the numbers do NOT say

The bundle difference is real but small in absolute terms, and this screen uses
almost none of either framework. What actually decides the web client is the
part this PoC does not exercise:

| Question | Why it matters for AREA |
| -------- | ----------------------- |
| What does the **builder** look like in each? | It is the hardest screen in the project — nodes, edges, one condition with two branches |
| Is there a mature graph/canvas library? | If you pick a canvas builder, this probably decides the whole choice |
| How good is the accessibility story? | Both clients must meet **WCAG AA**, audited |
| How is internationalisation done? | Both clients must work in **at least two languages** |
| How well does the team already know it? | Four members, six weeks, three codebases in parallel |

Extend the PoC towards the builder before concluding, or state plainly in
`docs/tech-selection/frontend.md` that the decision rests on criteria this PoC
did not measure — and say which.

## Where this goes

Fill in [`../../docs/tech-selection/frontend.md`](../../docs/tech-selection/frontend.md)
with the comparison, the weighted criteria **including security**, the decision
and the rejected alternatives. This folder is the practical evidence that
document points at.

Take a screenshot of each PoC showing a PASS, and attach it there.
