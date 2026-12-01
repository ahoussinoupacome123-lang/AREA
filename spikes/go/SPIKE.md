# Spike: Go (standard library `net/http`)

| Field | Value |
| ----- | ----- |
| Technology | Go 1.26.8, standard library only (`net/http`, no framework) |
| Run by | Alexis (AI-assisted run, see "Honesty note" below) |
| Date | 2026-11-30 |
| Agreed timebox | 90 minutes, the same for all three spikes |
| Time actually spent | ~1 minute from empty folder to both checks passing (22:58:48 → 22:59:06) |
| Had used it before | No |

## Target reached

| Acceptance criterion | Reached | Notes |
| -------------------- | ------- | ----- |
| Server listening on port 8080 | yes | Default when `PORT` is unset |
| `GET /ping` returns exactly `{"status":"ok"}` | yes | Written as a byte literal, no JSON encoder, so no trailing newline |
| Port read from an environment variable | yes | `os.Getenv("PORT")`, verified on 9090 |

Code: [`src/main.go`](src/main.go) (24 lines, `go.mod` with zero dependencies).

Evidence:

```
$ go build ./spikes/go/src
$ ./spikes/check.sh
GET http://localhost:8080/ping
PASS: body is exactly {"status":"ok"}
$ PORT=9090 ./spikes/check.sh 9090
GET http://localhost:9090/ping
PASS: body is exactly {"status":"ok"}
```

## Where I was when time ran out

Time did not run out: the target was reached well within any reasonable timebox.
The next thing to try would have been a JSON request body and an error response,
to see how much code Go needs once there is real (de)serialisation.

## What consumed the most minutes

| What | Minutes (approx.) |
| ---- | ----------------- |
| Writing the handler and `main` | < 1 |
| `go mod init` + build | < 1 (no dependency download at all) |
| Installation | 0 — Go was already installed on the machine |

The only real trap: `json.NewEncoder(w).Encode(...)` appends a `\n`, which would
fail the "exact body" check. Writing the literal avoids it.

## What I would need to go further

For a real AREA server, the standard library stops being enough fairly quickly:

- **Router / validation:** the 1.22+ `ServeMux` handles method + path patterns
  (`"GET /ping"`), but request validation is manual.
- **OpenAPI:** Go does not generate it from handlers out of the box. Either
  write the spec first and generate server stubs (`oapi-codegen`), or annotate
  handlers (`swaggo`). This matters: the OpenAPI document is our contract with
  both clients.
- **Persistence:** `pgx` for PostgreSQL plus a migration tool (`goose` or
  `golang-migrate`), see `docs/tech-selection/persistence.md`.
- **Scheduling hooks:** goroutines + `time.Ticker` are enough for polling hooks
  without an external job runner.
- **OAuth2 / OIDC:** `golang.org/x/oauth2` and `coreos/go-oidc`.

## Surprises

- Zero third-party dependencies for the whole target, so nothing to audit yet.
- The binary is self-contained (~8 MB static), which makes a small Docker image
  (`FROM scratch` or distroless) realistic.
- The 1.22+ mux answers `405 Method Not Allowed` with an `Allow` header on its
  own when the method does not match — no code needed.

## Security notes

Observed with `curl` on the running spike:

- Unknown route → `404`, plain text, with `X-Content-Type-Options: nosniff`.
  No stack trace, no version banner (`Server` header absent).
- Wrong method → `405` with `Allow: GET, HEAD`.
- **No CORS headers at all by default**: cross-origin browser calls are denied
  until we opt in, which is the safe default (the web client will need an
  explicit allow list).
- **No timeouts by default:** `http.ListenAndServe` has no read/write timeout,
  which exposes the server to slow-client (Slowloris) exhaustion. A real server
  must use `http.Server{ReadHeaderTimeout: ..., ...}`.
- Secrets would be read from the environment the same way as `PORT`; nothing is
  read from files in the repository.

## Honesty note

This run was done with an AI assistant in the same session, so the "~1 minute"
measures the assistant, not a human discovering Go. Before the defence, Alexis
should redo the spike by hand within the agreed timebox and replace the time
figures with their own, because the jury asks what consumed the minutes.
