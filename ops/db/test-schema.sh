#!/bin/sh
# Applies every migration to a throw-away PostgreSQL 17, then runs the schema
# checks (backend/test/schema.test.sql). Touches no other database.
#
#   ops/db/test-schema.sh
set -eu
cd "$(dirname "$0")/../.."

NAME="area-schema-test-$$"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" \
    -e POSTGRES_DB=area postgres:17-alpine >/dev/null
trap 'docker stop "$NAME" >/dev/null 2>&1 || true' EXIT

for i in $(seq 1 30); do
    docker exec "$NAME" pg_isready -q -U postgres -d area 2>/dev/null && break
    sleep 1
done
sleep 1   # the image restarts once after initialisation

psql() { docker exec -i "$NAME" psql -q -U postgres -d area -v ON_ERROR_STOP=1 "$@"; }

for f in backend/migrations/*.sql; do
    echo "apply $f"
    psql < "$f"
done
rc=0
out=$(psql -tA < backend/test/schema.test.sql 2>&1) || rc=$?
printf '%s\n' "$out" | sed 's/^psql:[^:]*:[0-9]*: //; s/^WARNING:  //; s/^ERROR:  //' \
    | grep -v '^[[:space:]]*$' || true
exit "$rc"
