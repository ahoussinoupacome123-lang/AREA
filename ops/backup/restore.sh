#!/bin/sh
# Restore the database from one backup file (SYS-BACKUP, WBS M26).
#
#   ops/backup/restore.sh backups/area-20261209T101500Z.dump
#   ops/backup/restore.sh --yes <file>       # no confirmation prompt
#
# Every table in the backup replaces the current one, in a single transaction:
# if anything fails, the database is left as it was.
set -eu

YES=no
if [ "${1:-}" = "--yes" ]; then YES=yes; shift; fi
FILE="${1:?usage: ops/backup/restore.sh [--yes] <backup file>}"
[ -f "$FILE" ] || { echo "no such file: $FILE" >&2; exit 1; }

cd "$(dirname "$0")/../.."                 # repository root, where docker-compose.yml lives

if [ "$YES" != yes ]; then
    printf 'Replace the current database with %s? [y/N] ' "$FILE"
    read -r answer
    [ "$answer" = y ] || [ "$answer" = Y ] || { echo "aborted"; exit 1; }
fi

docker compose exec -T postgres sh -c \
    'pg_restore --clean --if-exists --no-owner --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    < "$FILE"
echo "restored from $FILE"
