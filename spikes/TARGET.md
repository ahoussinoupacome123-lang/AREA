# Spike target

Every spike reaches the **same** target, so that the three runs are comparable.

## Acceptance

- [ ] A server listening on port **8080**
- [ ] Answering `GET /ping` with the **exact** body `{"status":"ok"}`
- [ ] Reading the port from an **environment variable**, not a literal in the source

## Check yourself

```sh
curl http://localhost:8080/ping
```

Or run the shared checker, which verifies the exact body and the environment
variable behaviour:

```sh
./spikes/check.sh
PORT=9090 ./spikes/check.sh 9090
```

## What is NOT part of the target

No database, no authentication, no project layout, no tests, no Docker. Anything
beyond the three boxes above is time you are not spending on information.
