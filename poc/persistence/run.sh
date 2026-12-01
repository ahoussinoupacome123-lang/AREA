#!/bin/sh
# Runs the whole persistence PoC and prints the evidence. Usage: ./poc/persistence/run.sh
set -u
cd "$(dirname "$0")"
export POC_PG_PASSWORD="poc-only-$(date +%s)"
C="docker compose -f docker-compose.yml"

echo "##### S0 security default: Postgres image without a password"
docker run --rm postgres:17-alpine 2>&1 | grep -m1 -i "superuser password" || echo "(started without password!)"

$C up -d --wait >/dev/null 2>&1 || $C up -d >/dev/null
for i in $(seq 1 30); do $C exec -T postgres pg_isready -q -U postgres && break; sleep 1; done
for i in $(seq 1 30); do $C exec -T mongo mongosh --quiet --eval 1 >/dev/null 2>&1 && break; sleep 1; done

echo; echo "##### PostgreSQL 17"
$C exec -T postgres psql -U postgres -d area -q -f /poc/postgres.sql

echo; echo "##### MongoDB 8.0"
echo "=== S1 security default: anonymous client lists databases"
$C exec -T mongo mongosh --quiet --eval 'db.adminCommand({listDatabases:1}).databases.map(d=>d.name).join(", ")'
$C exec -T mongo mongosh --quiet /poc/mongo.js

echo; echo "##### T8 what a database dump reveals (motivation for SEC-CRYPTO)"
printf 'pg_dump   : '; $C exec -T postgres pg_dump -U postgres area | grep -o 'ya29\.[A-Z-]*' | head -1
printf 'mongodump : '; $C exec -T mongo sh -c 'mongodump --quiet --archive' | grep -ao 'ya29\.[A-Z-]*' | head -1

echo; echo "##### S2 resources after the run"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $($C ps -q)
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' | grep -E '^(postgres:17-alpine|mongo:8.0) '

$C down -v >/dev/null 2>&1
