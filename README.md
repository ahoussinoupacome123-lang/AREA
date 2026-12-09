# AREA

An automation platform inspired by IFTTT and Zapier: an application server, a web
client and an Android client. A user connects third-party services, then builds
workflows that run on their own.

> **Status: Milestone 2 — MVP (due 16/12).** The Plan milestone was defended on
> 02/12 and its artefacts are below, unchanged except where evidence has since
> corrected them. Product code is being built now: until the Docker Compose
> stack lands, the only runnable code here is the front-end PoC and the three
> back-end spikes.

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

> In progress for the **MVP milestone (16/12)**. Today the Compose stack runs
> the server, PostgreSQL and its backup schedule; the web client joins it once
> `frontend/Dockerfile` exists.

```sh
cp .env.example .env               # fill in every empty secret, the file says how
mkdir -p backups                   # backups land here, owned by you
docker compose up -d --build --wait
```

| What | Where |
| ---- | ----- |
| Server API | `http://localhost:8080/api/v1` (`GET /api/v1/ping` → `{"status":"ok"}`) |
| OpenAPI (browsable) | `http://localhost:8080/api/v1/docs` |
| OpenAPI (raw JSON) | `http://localhost:8080/api/v1/docs-json` |
| Service discovery | `http://localhost:8080/api/v1/about.json` |
| Web client | *(once `frontend/Dockerfile` exists)* `http://localhost:8081` |
| APK | *(to come)* |

Compose refuses to start while `POSTGRES_PASSWORD`, `JWT_SECRET` or
`TOKEN_ENCRYPTION_KEY` is empty. The database port is not published on the
host: only the server reaches it. Backup and restore (SYS-BACKUP):
[`docs/backup.md`](docs/backup.md).

### Running the front-end PoC today

The only runnable code in the repository so far.

```sh
cd frontend/poc/react-vite   # or frontend/poc/vue-vite
npm install
npm run dev                  # http://localhost:5173  (vue: 5174)
```

It calls `GET /ping` on whatever server address you type in. The three backend
spikes produce exactly such a server.

### Checking a spike

```sh
./spikes/check.sh            # defaults to port 8080
```

Passes only when the body is exactly `{"status":"ok"}`.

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
