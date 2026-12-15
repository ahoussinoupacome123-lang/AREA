# M31 — the fallback recording, and the rehearsal

The milestone asks for a recording of the demo to fall back on, and a rehearsal.
This folder holds **the server-side half, recorded and replayable**. The web and
Android half needs a screen, so it needs one of you.

## The web client's video

**`web-demo-2026-12-15.webm`** — 56 seconds, 1024x640, 2.1 MB. Plays in any
browser and in VLC. It is the **real application**, served by the web container
and talking to the server on 8080: nothing here is a mock-up or a slide.

In order: the public page, signing in, building a workflow from the catalogue
the server published (trigger, a condition with its two branches, an action,
with `{{ trigger.subject }}` references offered as chips), the server checking
the shape, saving it, the services page, and the whole application switched to
French.

It is recorded by `record-web-demo.js`, which drives a real Chromium with
Playwright. To re-record it:

```sh
npm init -y && npm i playwright && npx playwright install chromium   # outside the repo
TAKE=take1 node ops/demo/record-web-demo.js
```

Playwright is deliberately NOT a dependency of the web client: it would add a
browser download to every CI run for a file that is made once.

It signs in as `demo@area.local`, a throwaway local account, so **no personal
address appears in a committed video** — the first take showed a real mailbox in
the sidebar, which is why that take was discarded. Create the account with the
server's own hashing if your database does not have it (see the README in this
folder for the snippet used).

## The server's video

**`demo-2026-12-15.gif`** — 22 frames, about 12 seconds, 1020x604, 561 KB. It
plays in any browser, in VLC, in Slack and in a slide, with no tooling. Open it
and you watch the real demo run: the containers, the catalogue, the workflow as
the server stores it, two mails going out, the scheduler picking them up **with
no client open**, the runs with their per-node outcomes, and a green `DEMO OK`.

It was built by `render-recording.py` from the terminal session below, so it is
a drawing of a real run rather than a re-enactment. One frame per real burst of
output, in the recorded order and pacing. **The single edit is that a wait
longer than 2.2 s is shortened** — the demo spends up to two minutes waiting for
a poll and nobody watches that. The timestamps printed inside the frames are the
real ones, so the true elapsed time stays visible on screen.

Rebuild it after a fresh run with:

```sh
ops/demo/run-demo.sh                       # or record a new session, below
python3 ops/demo/render-recording.py recording-2026-12-15 demo-2026-12-15.gif
```

**It shows the server. It does not show the web client or the phone** — the
machine that made it has no browser, no screen and no ffmpeg. That half still
needs one of you with a screen recorder; see the last section.

To capture a new session to render from:

```sh
script -q --log-timing ops/demo/new.timing --log-out ops/demo/new.cast \
       -c "bash ops/demo/run-demo.sh"
```

## What is already recorded

`recording-2026-12-15.cast` with `recording-2026-12-15.timing` is a real
terminal session: the full M28 flow against the running stack, finishing
`DEMO OK`. Replay it at the original speed, from the repository root:

```sh
scriptreplay --timing ops/demo/recording-2026-12-15.timing \
             --log-out ops/demo/recording-2026-12-15.cast
```

`--divisor 2` plays it twice as fast; `transcript-2026-12-15.txt` is the same
thing as plain text if a terminal is not available.

It shows, in order: the four containers healthy, `about.json` with 5 services
and 11 components (every Action `pollable=True`), the demo workflow as the
server stores it, two mails arriving, the scheduler noticing them **with no
client open**, and the runs — one through the condition's true branch with both
REActions, one through the false branch, no failures.

**What it does not cover:** the web client and the Android app. Nothing here can
record a screen, so if the jury wants to see the builder or the APK, that has to
be the live demo or a video one of you records.

## Re-running it live

```sh
ops/demo/run-demo.sh            # sends two mails and waits for the runs
ops/demo/run-demo.sh --no-send  # shows the existing evidence, sends nothing
```

It exits non-zero if any check fails, so it is also a smoke test. It never
prints the mailbox address — it is replaced with `<the connected mailbox>`
wherever it would appear, because these files are committed.

## Before you present — pre-flight

| Check | Command | Wanted |
| --- | --- | --- |
| Stack up | `docker compose ps` | four services, `healthy` |
| Google still connected | `ops/demo/run-demo.sh --no-send` | no FAIL lines |
| Poll interval | `docker compose logs server \| grep Polling` | `every 15s` — at 60s the demo has a minute of silence |
| Mail really sends | `cd backend && npm run mail:test -- you@example.com` | `250 OK`, and it arrives |
| Loop guard | `docker compose exec server printenv LOOP_GUARD_RUNS` | `10` |

The one that bites on a campus network is SMTP: port 587 outbound is often
blocked. Test it **in the room**, and if it fails, fall back to
`SMTP_HOST=` (empty), which logs the confirmation code instead of mailing it —
the sign-up flow then still works end to end.

## Rehearsal order — about 10 minutes

The subject's rule is that a decision you cannot show is a decision you did not
make, so each person opens the file they are talking about.

1. **Alexis — one command starts everything.** `docker compose up -d --build`,
   then `docker compose ps`. Say what the four containers are. Show
   `.env.example` and that no secret is in the repository.
2. **Moïse — the contract.** `docs/api-contract.md`, then the live
   `about.json`: the catalogue the clients build themselves from, versioned at
   `1.2`, with `pollable` derived from the code rather than hand-written.
3. **Pacome — the web client.** Register with an address nobody has used, take
   the six-digit code from the mail (or from `docker compose logs server` if
   SMTP is blocked), then build the demo workflow in the builder: trigger,
   condition, two REActions. Show that the editor refuses a shape the engine
   would refuse. Switch languages to French on the same screen.
4. **Murchid — the phone.** Install `client.apk` from the web client, sign in
   against the same server, list the workflows, toggle one, and show it
   reflected on the web client.
5. **Anyone — the engine does it without us.** Close every client. Send the
   trigger mail. Wait one poll. Show Runs: the condition evaluated, both
   REActions executed, and the mails in the inbox. If the network fails here,
   this is where you replay the recording above.
6. **Moïse — what we chose to accept.** One ADR with its negative consequence,
   and one honest limitation: a stopped workflow carries no reason a client can
   show (contract §8.3b).

## Recording the screen half

Nothing in this repository can do it. OBS Studio, or a phone pointed at the
screen, is enough — the point is a fallback, not production. Record step 3 and
step 5 at minimum, since those are the ones a dead network destroys. Keep it
under five minutes, say what you are doing as you do it, and store the file
outside the repository (it is large and binary) with a link from the WBS.
