# Spike: Python + FastAPI

| Field | Value |
| ----- | ----- |
| Technology | Python 3.12.3, FastAPI 0.165.0, served by Uvicorn 0.55.0 |
| Run by | Murchid, pair-programming with an AI coding assistant |
| Date | 2026-12-01 |
| Agreed timebox | 90 minutes, the same for all three spikes |
| Time actually spent | About 1 minute of timer to reach the target (see below) |
| Had used it before | No |

## How to run it

```sh
cd spikes/fastapi
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python main.py              # listens on 8080
PORT=9090 .venv/bin/python main.py    # listens on 9090
```

## Target reached

| Acceptance criterion | Reached | Notes |
| -------------------- | ------- | ----- |
| Server listening on port 8080 | yes | Default when `PORT` is not set |
| `GET /ping` returns exactly `{"status":"ok"}` | yes | A returned `dict` is serialised as compact JSON |
| Port read from an environment variable | yes | `PORT=9090` moves the server to 9090 |

Evidence:

```
$ ./spikes/check.sh
GET http://localhost:8080/ping
PASS: body is exactly {"status":"ok"}
$ PORT=9090 ... && ./spikes/check.sh 9090
GET http://localhost:9090/ping
PASS: body is exactly {"status":"ok"}
```

## Where I was when time ran out

Time did not run out: the target was reached about 1 minute after the timer
started. The rest of the timebox was used to probe the defaults (404 body,
OpenAPI, CORS, response headers) recorded below.

**Comparability warning for `DISTANCE.md`:** the code was written with an AI
assistant, so the minutes measure how fast the framework installs and starts,
not how fast a person learns it. Compare the three spikes on that basis, or
redo the timing by hand.

## What consumed the most minutes

| What | Minutes (approx.) |
| ---- | ----------------- |
| Creating the virtual environment and installing FastAPI + Uvicorn | 0.6 |
| First check failed: the checker ran before the server had finished starting | 0.2 |
| Writing `main.py` (11 lines) | 0.2 |

## What I would need to go further

To get from here to the AREA application server:

- **Persistence:** an ORM (SQLAlchemy or SQLModel) and a migration tool (Alembic).
- **Hooks running with no client open:** a scheduler or job queue (APScheduler
  in-process, or a worker such as Celery/arq if we pick ENG-ASYNC).
- **OAuth2 and OIDC:** a client library such as Authlib.
- **Tests:** pytest with FastAPI's `TestClient`.
- **Packaging:** a Dockerfile and a pinned lock file.

## Surprises

- **The OpenAPI description and a browsable interface come for free.**
  `/openapi.json` (OpenAPI 3.1.0) and `/docs` (Swagger UI) are served with no
  code. The subject requires exactly this, so it is a strong point for the
  back-end choice.
- **The Uvicorn command line ignores `PORT`.** `uvicorn main:app` listens on
  8000 by default and only reads `UVICORN_PORT`. To honour `PORT`, the server
  is started from Python with `uvicorn.run(..., port=int(os.environ["PORT"]))`.
- **Startup is not instant** (about one second), so scripts must wait for the
  port before checking it.

## Security notes

- **CORS is closed by default:** a request with `Origin: http://evil.example`
  gets no `Access-Control-Allow-*` header. The web client will need
  `CORSMiddleware` with an explicit origin list, never `*`.
- **Unknown routes return a neutral body** `{"detail":"Not Found"}`, with no
  stack trace.
- **The `server: uvicorn` header** reveals the server software. Disable it with
  `server_header=False` in production.
- **`/docs` and `/openapi.json` are public by default.** That is wanted here
  (the subject asks for a browsable description), but it should be a
  deliberate choice.
- **The spike binds to `0.0.0.0`,** every interface. That is needed inside a
  container, but on a laptop it exposes the server to the local network.
