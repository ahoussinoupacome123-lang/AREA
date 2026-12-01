# Distance travelled

- **Owner:** Moïse (T14)
- **Date:** 2026-12-01
- **Inputs:** [`fastapi/SPIKE.md`](fastapi/SPIKE.md), [`go/SPIKE.md`](go/SPIKE.md),
  [`nestjs/SPIKE.md`](nestjs/SPIKE.md), and a cross-check where all three
  spikes were rebuilt and re-run on one machine on 2026-12-01 (see "Cross-check" below)

## Our definition

> **We define "distance travelled" as: how many checkpoints on the road from
> the spike to the real AREA server a run has *observed* with a reproducible
> output within the timebox. Something a run only *claims* (read in a
> documentation, assumed from experience) does not count.**

The six checkpoints are not arbitrary: C1 is the spike target, and C2 to C6
come from the requirements that cost us most if the stack gets them wrong. Four
of them are the weight-3 criteria of [`decision/matrix.md`](../decision/matrix.md).

| # | Checkpoint | Why it is on the road |
| - | ---------- | --------------------- |
| C1 | Target reached: 8080, exact body, port from the environment (3/3) | The agreed target, [TARGET.md](TARGET.md) |
| C2 | OpenAPI description **and** a browsable UI served by the running server | Required by the subject; it is the contract between server and clients |
| C3 | That description gives the response **body schema** without a second hand-written source | The subject fails a test when spec and implementation disagree: a hand-kept schema is what drifts |
| C4 | A periodic background job runs inside the server while HTTP keeps answering | Hooks must run with no client open |
| C5 | Security defaults probed on the live server (CORS, unknown route, banner, timeouts) | The selection documents must cover security |
| C6 | Dependency footprint measured (what SEC-DEPS will have to watch) | Fewer packages, less to audit; we selected SEC-DEPS |

**Why this definition and not another:**

- **"Time to first response" does not discriminate here.** The first
  recorded runs all reached C1 in about one minute, which is too fast to say
  anything about a technology. The times are being redone by hand (Go is
  pending Alexis's timed run, NestJS is pending Moïse's), and even then a
  20-line target is too small for the clock to separate three mature stacks.
  A metric on which every candidate scores the same carries no information.
- **"Acceptance reached out of 3" does not discriminate either:** 3/3 for all.
- **What does discriminate is what each run found out about the hard parts.**
  A spike is time spent buying information. A checkpoint seen with our own
  eyes is information we bought; a checkpoint known from a blog post is a
  belief we still have to pay for. That is why claims score zero.

Scoring: **Observed = 1, Claimed = 0, Not reached = 0.** Distance is the sum,
out of 6.

**Known bias:** this definition was written after the runs, by the owner of
the spike that scores highest on it. To limit that, the checkpoints are taken
from the matrix criteria locked before anyone scored, and the definition
rewards what any run *could* have done in the remaining 89 minutes, not a
feature specific to one framework. The team should challenge it in the cross
review (T32).

## The timebox we agreed on

| Field | Value |
| ----- | ----- |
| Timebox per technology | 90 minutes, then 20 minutes to write `SPIKE.md` |
| Why this length | Long enough for someone who has never used the language to install a toolchain, read a "getting started" and reach a server; short enough to run the three spikes in parallel in one morning and leave the afternoon for the matrix and the selection documents, which the Plan defence (02/12) is evaluated on. |
| Was it respected on all three | Yes, by a wide margin: the first recorded runs reached the target in about one minute. **That is itself a warning:** a minute does not test a human learning curve. Go and NestJS are being re-run by hand with a timer, and their times will replace the current figures. |

## A limit of this comparison, stated before anyone asks

The exercise asks for three technologies **nobody in the team has already
shipped something with**. That holds for the three *frameworks*: none of us had
written a NestJS, Gin-less Go or FastAPI server before. It does **not** hold for
one of the three *languages*: members of the team have already used Node.js and
TypeScript on other projects, while Go and Python were new to everyone.

We say it here rather than let it be found. Two consequences we accept:

- **The familiarity criterion is not neutral.** NestJS scores highest on it in
  `../decision/matrix.md`, and part of that score comes from the language, not
  the framework. Anyone reading our matrix should know which part they are
  looking at.
- **The "distance travelled" is not measured from the same starting line.** The
  NestJS run started with a known toolchain (`npm`, `tsc`) already understood,
  where Go and Python runs started from zero. That favours NestJS on install
  time and penalises nothing else, so it does not change the ranking on the
  weight-3 criteria, which are about what the running server does.

What we would do differently: pick the three technologies **by language** first,
and only then by framework.

## Comparison

| | Spike 1: NestJS 12 (TypeScript) | Spike 2: Go 1.26, `net/http` | Spike 3: FastAPI 0.165 (Python) |
| --- | --- | --- | --- |
| Run by | Moïse | Alexis | Murchid |
| Acceptance criteria reached (out of 3) | 3 | 3 | 3 |
| Time to the first HTTP response | *(pending Moïse's hand-timed run)* | *(pending Alexis's hand-timed run)* | ~1 min |
| Biggest time sink | Wrong major version (wrote 11, ecosystem on 12): plugin install failed with `ERESOLVE` | Avoiding the `\n` added by `json.Encoder` to keep the body exact | Creating the venv and installing; checker run before the server was up |
| C1 Target 3/3 | **Observed** | **Observed** | **Observed** |
| C2 OpenAPI + UI served | **Observed** (`@nestjs/swagger`, 3 lines) | Claimed: needs `oapi-codegen` or `swaggo`, not tried | **Observed** (built in, no code) |
| C3 Body schema with no second source | Not reached: schema is empty without DTO classes | Not reached | Not reached: schema is `{}` without a return type (see cross-check) |
| C4 Background job running | **Observed** (`@nestjs/schedule`, 3 ticks in 3.5 s) | Claimed: goroutine + `time.Ticker`, not run | Not reached: APScheduler or a worker named, not tried |
| C5 Security defaults probed | **Observed** | **Observed** | **Observed** |
| C6 Dependency footprint | **Observed**: 98 packages, 49 MB | **Observed**: 0 dependencies, 7.9 MB binary | **Observed**: 2 direct, 14 installed packages |
| **Distance travelled (our definition)** | **5 / 6** | **3 / 6** | **4 / 6** |
| Would need next | DTO + `class-validator` on a `POST`, to get validation and schema from one class | Run `oapi-codegen` and a ticker, to turn the two claims into observations | Add a Pydantic response model (closes C3) and run APScheduler next to Uvicorn (C4) |

**Read this table carefully.** Distance measures *what each run taught us*,
not *how good each technology is*. Go scores 3 because two of its strengths
(background jobs, OpenAPI by code generation) were asserted, not shown — not
because they are weak. The quality judgement belongs to the matrix.

## Cross-check

On 2026-12-01, the three spikes were rebuilt from the repository and checked
with `./spikes/check.sh` on one machine. All three PASS. Two things came out
of it that no single `SPIKE.md` recorded:

- **FastAPI's free OpenAPI has an empty body schema too.** For `/ping`, the
  served `openapi.json` contains `"schema":{}`. FastAPI infers the schema only
  when the function declares a return type or `response_model`. It remains the
  cheapest of the three (one annotation versus Nest's decorated DTO class), but
  "comes for free" is true of the route, not of the contract.
- **The Go spike does not build on an older toolchain without network.**
  `go.mod` declares `go 1.26.8`; with Go 1.24 installed, `go build` tries to
  download the 1.26.8 toolchain and fails offline. It built and passed once the
  directive was lowered. For the real server, the Docker image must pin the
  toolchain instead of relying on the developer's machine.

## What this changed in our thinking

- Before the spikes, the matrix framed the choice as **FastAPI for the OpenAPI
  contract against Go for background hooks**. NestJS is the only run that
  observed both C2 and C4, which breaks that either/or.
- FastAPI's lead on OpenAPI is real but smaller than its `SPIKE.md` suggests:
  every framework needs us to declare response types for the contract to be
  useful.
- Go's zero-dependency tree and 8 MB binary are the strongest security and
  packaging evidence of the three. NestJS is the opposite: 98 packages for one
  route.

## Conclusion

On the evidence of the three runs alone, **NestJS travelled furthest (5/6)**:
it is the only candidate where both weight-3 unknowns, the OpenAPI contract
and background hooks, were seen working. It also carries the heaviest
dependency tree, which the matrix's security criterion must weigh. The full
argument, with the security review, is in
[`docs/tech-selection/backend.md`](../docs/tech-selection/backend.md); the
final choice follows the consolidated matrix.
