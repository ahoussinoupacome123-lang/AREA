#!/usr/bin/env bash
# M28/M31 — runs the end-to-end demo against the running stack and prints what
# it observed. This is the FALLBACK: if a provider is down or the network fails
# on the day, replay the recording made with this script instead of improvising.
#
#   ops/demo/run-demo.sh            # run it
#   ops/demo/run-demo.sh --no-send  # evidence only, send no mail
#
# It reads .env for the SMTP settings and never prints the mailbox address.
set -uo pipefail

cd "$(dirname "$0")/../.."
API=http://127.0.0.1:${SERVER_PORT:-8080}/api/v1
WF=a28d0000-0000-4000-8000-000000000a28
SEND=yes
[ "${1:-}" = "--no-send" ] && SEND=no

env_of() { grep -E "^$1=" .env | cut -d= -f2- | tr -d '\r'; }
PGUSER_=$(env_of POSTGRES_USER); PGDB_=$(env_of POSTGRES_DB)
BOX=$(env_of SMTP_USER)
psql_() { docker compose exec -T postgres psql -U "$PGUSER_" -d "$PGDB_" -tAc "$1" 2>/dev/null; }
# Never print the address, in a file that gets committed and shown.
hide() { sed "s/${BOX//\//\\/}/<the connected mailbox>/g"; }
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
fail=0
check() { if [ "$1" = "$2" ]; then printf '   ok   %s\n' "$3"; else printf '   FAIL %s (got %s, wanted %s)\n' "$3" "$1" "$2"; fail=1; fi; }

step "1. The stack answers"
check "$(curl -s -o /dev/null -w '%{http_code}' $API/ping)" 200 "GET /ping"
check "$(curl -s -o /dev/null -w '%{http_code}' $API/about.json)" 200 "GET /about.json"
docker compose ps --format '   {{.Service}}: {{.Status}}'

step "2. The catalogue the clients build themselves from"
curl -s $API/about.json | python3 ops/demo/catalogue.py

step "3. The demo workflow, as the server stores it"
psql_ "select '   ' || node_id || ' | ' || type || ' | ' || component_id
         || ' | next=' || coalesce(next,'-') || ' | on_true=' || coalesce(on_true,'-')
       from nodes where workflow_id='$WF' order by position;" | hide
check "$(psql_ "select enabled::text from workflows where id='$WF';")" true "the workflow is switched on"

before=$(psql_ "select count(*) from runs where workflow_id='$WF';")
echo "   runs so far: $before"

if [ "$SEND" = yes ]; then
  step "4. Two mails arrive: one urgent, one not"
  node ops/demo/send.js .env "AREA demo - urgent invoice from a client" "AREA demo - routine newsletter" | hide

  step "5. The scheduler notices, with no client open"
  for _ in $(seq 1 24); do
    now=$(psql_ "select count(*) from runs where workflow_id='$WF';")
    [ "$now" -ge "$((before + 2))" ] && break
    sleep 5
  done
  docker compose logs server --since 3m 2>&1 | grep -E "starting a run" | tail -4 | sed 's/^/   /' | hide
fi

step "6. What the runs did"
psql_ "select '   ' || r.started_at::timestamp(0) || ' | ' || r.outcome || ' | '
         || (select string_agg(rn.node_id || '=' || rn.outcome, ', ' order by rn.node_id)
               from run_nodes rn where rn.run_id = r.id)
       from runs r where r.workflow_id='$WF' order by r.started_at desc limit 4;"

urgent=$(psql_ "select count(*) from runs r where r.workflow_id='$WF' and (
  select count(*) from run_nodes rn where rn.run_id=r.id and rn.outcome='success') = 3;")
plain=$(psql_ "select count(*) from runs r where r.workflow_id='$WF' and (
  select count(*) from run_nodes rn where rn.run_id=r.id) = 1;")
step "7. Verdict"
check "$([ "$urgent" -ge 1 ] && echo yes || echo no)" yes "a run took the TRUE branch: condition + two REActions"
check "$([ "$plain" -ge 1 ] && echo yes || echo no)" yes "a run took the FALSE branch and still succeeded"
check "$(psql_ "select count(*)::text from runs r where r.workflow_id='$WF' and r.outcome <> 'success';")" 0 "no failed run"

if [ "$fail" = 0 ]; then printf '\n\033[32m   DEMO OK\033[0m — trigger -> condition -> two REActions, from Compose.\n\n'
else printf '\n\033[31m   DEMO FAILED\033[0m — see the FAIL lines above.\n\n'; fi
exit $fail
