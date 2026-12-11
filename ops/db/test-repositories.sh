#!/bin/sh
# Runs the PostgreSQL repository and migration runner tests
# (backend/src/persistence/postgres.spec.ts) against a throw-away PostgreSQL 17.
#
#   ops/db/test-repositories.sh
set -eu
cd "$(dirname "$0")/../.."

NAME="area-repo-test-$$"
PASSWORD=$(openssl rand -hex 16)
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$PASSWORD" -e POSTGRES_DB=area \
    -p 127.0.0.1::5432 postgres:17-alpine >/dev/null
trap 'docker stop "$NAME" >/dev/null 2>&1 || true' EXIT

for i in $(seq 1 30); do
    docker exec "$NAME" pg_isready -q -U postgres -d area 2>/dev/null && break
    sleep 1
done
sleep 1   # the image restarts once after initialisation
psql() { docker exec -i "$NAME" psql -q -U postgres -v ON_ERROR_STOP=1 "$@"; }
for f in backend/migrations/*.sql; do
    psql -d area < "$f"
done
# For the migration runner: two empty databases, and one created the way the
# Compose stack did before M11 (001 applied by initdb, no schema_migrations).
psql -d area -c 'CREATE DATABASE area_fresh' -c 'CREATE DATABASE area_race' \
    -c 'CREATE DATABASE area_legacy'
psql -d area_legacy < backend/migrations/001_initial_schema.sql

PORT=$(docker port "$NAME" 5432/tcp | head -n 1 | sed 's/.*://')
cd backend
npx tsc -p tsconfig.test.json
BASE="postgres://postgres:$PASSWORD@127.0.0.1:$PORT"
TEST_DATABASE_URL="$BASE/area" TEST_FRESH_DATABASE_URL="$BASE/area_fresh" \
TEST_LEGACY_DATABASE_URL="$BASE/area_legacy" TEST_RACE_DATABASE_URL="$BASE/area_race" \
    node --test --test-concurrency=1 dist-test/src/persistence/postgres.spec.js
