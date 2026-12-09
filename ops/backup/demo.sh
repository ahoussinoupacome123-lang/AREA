#!/bin/sh
# Destroy-and-restore demonstration (SYS-BACKUP acceptance criterion 3).
# Runs in its own throw-away Compose project and backup folder, so it never
# touches the real database or the real backups.
#
#   ops/backup/demo.sh
set -eu
cd "$(dirname "$0")/../.."

WORK=$(mktemp -d)
export COMPOSE_PROJECT_NAME=area-backup-demo
export BACKUP_DIR="$WORK/backups"
mkdir -p "$BACKUP_DIR"
sed "s/^POSTGRES_PASSWORD=$/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env.example > "$WORK/.env"
export COMPOSE_ENV_FILES="$WORK/.env"
C="docker compose"
sql() { $C exec -T postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB" -tA -v ON_ERROR_STOP=1' ; }
cleanup() { $C down -v >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

echo "##### 1. Start the stack and write data"
$C up -d --wait postgres backup >/dev/null 2>&1
echo "CREATE TABLE restore_check(id int PRIMARY KEY, note text);
      INSERT INTO restore_check VALUES (1, 'written before the disaster');
      SELECT * FROM restore_check;" | sql

echo; echo "##### 2. Take a backup now (outside the database container)"
FILE=$($C exec -T backup sh /backup-loop.sh --once | sed -n 's/^backup ok: \/backups\///p')
ls -l "$BACKUP_DIR/$FILE"

echo; echo "##### 3. Disaster: destroy the database container AND its volume"
$C down -v >/dev/null 2>&1
$C up -d --wait postgres >/dev/null 2>&1
echo "SELECT count(*) FROM restore_check;" | sql 2>&1 | sed 's/^/  /' || true

echo; echo "##### 4. Restore with the single documented command"
ops/backup/restore.sh --yes "$BACKUP_DIR/$FILE"
echo "SELECT * FROM restore_check;" | sql
