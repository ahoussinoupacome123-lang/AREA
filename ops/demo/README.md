# M28 — the end-to-end demo workflow

`trigger → condition → two REActions`, running from Compose with no client
open. This folder holds the workflow itself so it can be recreated on any
machine, instead of existing only in one laptop's database.

## What it does

| Node | Component | What it is for |
| --- | --- | --- |
| `trigger` | `gmail.new_mail`, subject contains **AREA demo** | the Action, polled by the scheduler |
| `cond_1` | `text.contains` on `{{ trigger.subject }}`, needle **urgent** | the condition, with two branches |
| `node_1` | `gmail.send_mail` — "Triage result: urgent" | first REAction, on the TRUE branch |
| `node_2` | `gmail.send_mail` — "Triage log entry" | second REAction, chained after the first |

The FALSE branch is empty and ends, which is what "branches terminate and never
merge" means in practice: a mail without *urgent* produces a run containing only
the condition, and that run is a **success**, not a failure.

## Creating it

The owner must be the account whose Google service is connected — the hook polls
*that* mailbox. Replace the two `REPLACE_WITH_THE_CONNECTED_ADDRESS` values with
that address first.

```sh
TOKEN=$(curl -s -X POST localhost:8080/api/v1/auth/login \
  -H content-type:application/json \
  -d '{"email":"<the connected account>","password":"<its password>"}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')

curl -s -X POST localhost:8080/api/v1/workflows \
  -H "Authorization: Bearer $TOKEN" -H content-type:application/json \
  --data @ops/demo/m28-urgent-mail-triage.json
```

Then switch it on in the web client, send yourself a mail with **AREA demo
urgent** in the subject, and watch Runs. `POST /workflows/validate` takes the
same body and writes nothing, if you want to check the shape first.

## Why the subjects are what they are

A workflow can feed itself: a trigger on "mail about X" whose REAction sends a
mail about X runs for ever, and deduplication cannot help because every message
really is new (contract §8.3b). **Neither reaction subject contains the phrase
the trigger matches** — that is deliberate, not decoration. The loop guard
(`LOOP_GUARD_RUNS`) is a backstop, not a licence.

## Observed on 15/12, against the real stack

Two mails were sent to the connected mailbox, one urgent and one not. The
scheduler produced exactly two runs:

```
00:45:35 | success | nodes: cond_1=success                               <- the false branch
00:45:35 | success | nodes: cond_1=success, node_1=success, node_2=success
```

and the two mails arrived with their references substituted — *"Urgent mail
detected. Subject: AREA demo - urgent invoice from a client"* and *"Logged
message 1a277293ae075778"*, from `{{ trigger.subject }}`, `{{ trigger.from }}`
and `{{ trigger.message_id }}`.

## What this demo does NOT use, and why

`discord.send_message` would make a better demo — two different services — but it
cannot work as written. The connector sends the user's OAuth bearer token to
`POST /channels/{id}/messages`, and Discord refuses that endpoint to bearer
tokens: verified on 15/12 with the stored token, which gets **200** from
`/users/@me` and **401** from the messages endpoint. It needs the app's bot
token (`Authorization: Bot …`), which is a different auth model. The two seeded
workflows also pass channel *names* (`dev-alerts`, `general`) where the API wants
a numeric channel id.
