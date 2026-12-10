# AREA

An automation platform inspired by IFTTT and Zapier: an application server, a web
client and an Android client. A user connects third-party services, then builds
workflows that run on their own.

> **Status: Milestone 2 — MVP (due 16/12).** The Plan milestone was defended on
> 02/12 and its artefacts are below, unchanged except where evidence has since
> corrected them. **The product runs:** `docker compose up -d --build --wait`
> brings up PostgreSQL, the application server, its backup schedule and the web
> client. See [Running the project](#running-the-project).

## Planning

- **[Whole-project plan — every task to the MVP and the final, with owner, duration, dependencies and the critical path](planning/project-wbs.md)**
- **[Task split and day plan (Google Sheets)](https://docs.google.com/spreadsheets/d/1t2CYLSRqJYRAUSmKdV9rNjzard8Bkqdwa_uCdwHK23g/edit)**
- **[Board — AREA Delivery (GitHub Projects)](https://github.com/orgs/EpitechPGE3-2026/projects/762)** — day-to-day state of every task, with WIP limits

## Team

### Component ownership

| Component | Owner | Also working on it | Source |
| --------- | ----- | ------------------ | ------ |
| Web client | Pacome | — | `frontend/` |
| Application server | Moïse | Alexis — persistence and data model | `backend/` |
| Android client | Murchid | — | `mobile/` |

Two people are on the server because all the business logic lives there:
autonomous hooks, the workflow engine, OAuth2, the OpenAPI contract and service
discovery.

> **Owner does not mean alone.** An owner is the person who answers when a
> question is asked about that component. Every member must still be able to
> explain the whole architecture — the evaluation is individual.

### Plan milestone deliverables

| Member | Responsible for |
| ------ | --------------- |
| Pacome | Front-end selection, project management method and tools, README |
| Moïse | Back-end selection, distance travelled, stack recommendation |
| Murchid | Third spike, mobile selection, weighted matrix |
| Alexis | Persistence selection, catalogue selection, project WBS |

## Document index

### Decisions

| Document | What it answers |
| -------- | --------------- |
| [docs/tech-selection/frontend.md](docs/tech-selection/frontend.md) | Which web stack, and why |
| [docs/tech-selection/backend.md](docs/tech-selection/backend.md) | Which server stack, and why |
| [docs/tech-selection/persistence.md](docs/tech-selection/persistence.md) | Which database and data model, and why |
| [docs/tech-selection/mobile.md](docs/tech-selection/mobile.md) | Which Android toolkit, and why |
| [decision/matrix.md](decision/matrix.md) | The weighted matrix, scored individually, and where we disagreed |
| [decision/RECOMMENDATION.md](decision/RECOMMENDATION.md) | The stack recommendation in 250–300 words |
| [docs/adr/](docs/adr/) | Architecture decision records, each with an accepted negative consequence |

### Investigation

| Document | What it answers |
| -------- | --------------- |
| [spikes/README.md](spikes/README.md) | How the three timeboxed spikes were run |
| [spikes/TARGET.md](spikes/TARGET.md) | The identical target all three had to reach |
| [spikes/DISTANCE.md](spikes/DISTANCE.md) | What "distance travelled" means to us, and the comparison |
| [frontend/poc/README.md](frontend/poc/README.md) | The front-end PoC: two candidates, measurements, and what they do not prove |

### Planning

| Document | What it answers |
| -------- | --------------- |
| [docs/process.md](docs/process.md) | Our method, our tools, and why we chose them |
| [planning/project-wbs.md](planning/project-wbs.md) | Every task to the MVP: owner, duration, dependencies, critical path |
| [planning/moscow-features.md](planning/moscow-features.md) | What we will not build this time, and what that costs |
| [planning/replan-2026-12-09.md](planning/replan-2026-12-09.md) | Why the plan changed seven days before the MVP, and what we cut |

### Scope and people

| Document | What it answers |
| -------- | --------------- |
| [docs/features-selection.md](docs/features-selection.md) | The 12 catalogue points we selected (quota: 8), with a reason and an owner each |
| [docs/architecture-questions.md](docs/architecture-questions.md) | One significant architecture question per member |
| [docs/api-contract.md](docs/api-contract.md) | The rules the server and both clients obey, so three codebases merge without surprises |

## Repository layout

```
frontend/   web client source · frontend/poc/ holds the exploratory code
backend/    application server source
mobile/     Android client source
spikes/     three timeboxed backend spikes and their comparison
decision/   weighted matrix and stack recommendation
docs/       technology selections, ADRs, process, features, questions
planning/   work breakdown structures and prioritisation
```

## Running the project

Everything below was run on 2026-12-10 against `main`. Where a command prints
something, the output is what it actually printed.

### What you need

Docker with Compose v2. Nothing else: Node, the JDK and PostgreSQL all live
inside the images.

### Start it

```sh
cp .env.example .env               # fill in every empty secret, the file says how
mkdir -p backups                   # backups land here, owned by you
docker compose up -d --build --wait
```

Two secrets have no default and Compose refuses to start without them:

```sh
openssl rand -base64 32            # JWT_SECRET
openssl rand -base64 32            # TOKEN_ENCRYPTION_KEY
```

That refusal is deliberate — a stack that boots with an empty signing key is
worse than one that will not boot.

### What is then running

| What | Where |
| ---- | ----- |
| Web client | `http://localhost:8081` |
| Server API | `http://localhost:8080/api/v1` |
| OpenAPI, browsable | `http://localhost:8080/api/v1/docs` |
| OpenAPI, raw | `http://localhost:8080/api/v1/docs-json` |
| Service discovery | `http://localhost:8080/api/v1/about.json` |
| Database | not published on the host. `docker compose exec postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB"` |

```
SERVICE    STATUS
postgres   Up (healthy)
server     Up (healthy)
web        Up (healthy)
backup     Up
```

### Check it works, in one minute

```sh
curl -s http://localhost:8080/api/v1/ping          # {"status":"ok"}
curl -s http://localhost:8080/api/v1/about.json    # the connector catalogue
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8081/   # 200
```

Then open `http://localhost:8081`, create an account, sign in, and build a
workflow. The builder is filled from `about.json`, so every service, action and
reaction you see came from the server — nothing is hard-coded in the client.

**Two things that are the product behaving correctly, not failing:**

- **Registering answers `202`, not `200`.** The account exists but is not
  confirmed. Set `REQUIRE_CONFIRMATION=false` in `.env` for a local run.
- **Enabling a workflow can answer `409 SERVICE_NOT_CONNECTED`.** A workflow
  that uses Gmail cannot run until you have connected Google. The server
  refuses rather than enabling something that would fail silently at 3am.

Switch the interface between English and French with the selector in the
header; the whole flow is translated, including every server error.

### The same thing without a browser

```sh
API=http://localhost:8080/api/v1
curl -s -X POST $API/auth/register -H 'Content-Type: application/json' \
     -d '{"email":"you@epitech.eu","password":"a-long-enough-password"}'
TOKEN=$(curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"you@epitech.eu","password":"a-long-enough-password"}' \
     | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')
curl -s $API/workflows -H "Authorization: Bearer $TOKEN"
```

`POST /workflows/validate` takes the same body as `POST /workflows` and writes
nothing, which is what lets the builder check a workflow as you edit it.

### Tests

```sh
cd backend  && npm ci && npm test     # 45 tests, 8 suites
cd frontend && npm ci && npm test     # the two locales must agree
```

The front-end test is the i18n check: it fails the build if a key exists in one
language and not the other, if a French string was left in English, if a
component uses a key nobody defined, or if the server's workflow validator gains
a failure reason that neither client can translate. The subject requires two
languages across the whole main flow; this is how we know we still have them.

```
i18n ok: 88 keys in both locales, 42 used by components, 21 validator reasons translated
```

Backup and restore (SYS-BACKUP): `bash ops/backup/demo.sh`, explained in
[`docs/backup.md`](docs/backup.md). Schema checks: `bash ops/db/test-schema.sh`.

### The Android client

```sh
cd mobile && ./build-apk.sh          # or: ./gradlew assembleDebug
```

The APK is also kept as an artifact by every CI run, so it can be downloaded
from a pull request without building it.

On a phone, set the server address to your machine's LAN address — not
`localhost`, which on a phone means the phone.

### Stopping

```sh
docker compose down                  # keeps the data
docker compose down -v               # deletes the database volume too
```

## Target product

| Component | Role |
| --------- | ---- |
| Application server | All business logic. Detects Actions, runs workflows, serves an OpenAPI-described HTTP API |
| Web client | Where users build workflows. The builder is web only |
| Android client | Where users list, enable, disable and monitor their workflows |

## Delivery quotas

The group has 4 members, so `M = 4`:

- `S >= 1 + M` — **at least 5 services**, at least half of them behind OAuth2
- `A + R >= 2 * M + 2` — **at least 10** Actions and REActions combined
- `D >= 2 * M` — **at least 8 catalogue points**, fully delivered

Quotas are counted on the **less complete** of the two clients.

## Milestones

| Milestone | Date | What must exist |
| --------- | ---- | --------------- |
| Plan | **02/12** | Technology selections, catalogue selection, one architecture question per member, task breakdown, method and tools |
| MVP | **16/12** | Reproducibly deployable product, one workflow running end to end with a trigger, two REActions and a condition, first technical documentation, updated plan, visible progress on a third of the catalogue points |
| Final | **(not yet given — see [`planning/project-wbs.md`](planning/project-wbs.md))** | Complete product with every selected feature, accessibility audit, final planning, post-mortem, presentation |

## Contributing

`HOWTOCONTRIBUTE.md` is required at the final milestone and will explain how to
extend Services, Actions, REActions and workflow nodes. It will be written once
those abstractions exist.
