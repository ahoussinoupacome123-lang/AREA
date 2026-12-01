# Spike: Go (standard library `net/http`)

| Field | Value |
| ----- | ----- |
| Technology | Go 1.26.8, standard library only (`net/http`, no framework) |
| Run by | Alexis |
| Date | 2026-11-30 |
| Agreed timebox | 90 minutes, the same for all three spikes |
| Time actually spent | *(fill in: minutes on your own timed run)* |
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

*(fill in from your own run: was the target reached before the timer rang, and
at which minute?)*

The next thing to try would have been a JSON request body and an error response,
to see how much code Go needs once there is real (de)serialisation.

## What consumed the most minutes

| What | Minutes (approx.) |
| ---- | ----------------- |
| Installation | *(fill in)* |
| Reading the `net/http` documentation | *(fill in)* |
| Writing the handler and `main` | *(fill in)* |
| `go mod init` + build (no dependency download at all) | *(fill in)* |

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
