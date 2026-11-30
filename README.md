# AREA

An automation platform inspired by IFTTT and Zapier: an application server, a web
client and an Android client. A user connects third-party services, then builds
workflows that run on their own.

> **Status: Milestone 1 — Plan.** No product code yet. This repository currently
> holds the investigation, the decisions and the planning that the Plan defence
> is evaluated on.

## Planning

**[Task split and day plan (Google Sheets)](https://docs.google.com/spreadsheets/d/1t2CYLSRqJYRAUSmKdV9rNjzard8Bkqdwa_uCdwHK23g/edit)**

## Team

### Component ownership

| Component | Owner | Also working on it | Source |
| --------- | ----- | ------------------ | ------ |
| Web client | Pacome | — | `frontend/` |
| Application server | Moses | Alexis — persistence and data model | `backend/` |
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
| Moses | Back-end selection, distance travelled, stack recommendation |
| Murchid | Third spike, weighted matrix, moving WBS, bootstrap catch-up |
| Alexis | Persistence selection, catalogue selection, project WBS |

## Repository map

| Path | What it holds |
| ---- | ------------- |
| `frontend/` | Web client source. Its technology choice is in `docs/tech-selection/frontend.md` |
| `backend/` | Application server source. Its technology choice is in `docs/tech-selection/backend.md` |
| `mobile/` | Android client source. Its technology choice is in `docs/tech-selection/mobile.md` |
| `spikes/` | Three timeboxed backend spikes and the comparison of how far each one got |
| `decision/` | The weighted decision matrix and the stack recommendation |
| `docs/tech-selection/` | One selection document per layer: front-end, back-end, persistence, mobile |
| `docs/features-selection.md` | The additional features chosen from the catalogue, with an owner each |
| `docs/architecture-questions.md` | One significant architecture question per member |
| `docs/process.md` | The project management method and the tools, and why they were chosen |
| `docs/adr/` | Architecture decision records |
| `planning/` | Work breakdown structures, MoSCoW, and the bootstrap exercises |

## Target product (for reference)

| Component | Role |
| --------- | ---- |
| Application server | All business logic. Detects Actions, runs workflows, serves an OpenAPI-described HTTP API |
| Web client | Where users build workflows. The builder is web only |
| Android client | Where users list, enable, disable and monitor their workflows |

The whole stack must be reproducibly buildable and runnable with Docker Compose,
and must produce an installable Android application.

## Delivery quotas

The group has 4 members, so `M = 4`:

- `S >= 1 + M`, that is **at least 5 services**, at least half of them behind OAuth2
- `A + R >= 2 * M + 2`, that is **at least 10** Actions and REActions combined
- `D >= 2 * M`, that is **at least 8 catalogue points**

Quotas are counted on the less complete of the two clients.

## Contributing

See [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md) once the product code exists. It is
required at the final milestone and explains how to add a Service, an Action, a
REAction and a workflow node.
