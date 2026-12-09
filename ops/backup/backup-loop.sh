#!/bin/sh
# Scheduled PostgreSQL backups (SYS-BACKUP, WBS M26). Runs inside the `backup`
# service of docker-compose.yml, never inside the database container.
#
#   backup-loop.sh          take a backup every BACKUP_INTERVAL_SECONDS, forever
#   backup-loop.sh --once   take one backup now and exit
#
# Connection comes from the standard libpq variables (PGHOST, PGUSER,
# PGPASSWORD, PGDATABASE) set by Compose. Files land in /backups, which Compose
# binds to a folder on the host.
set -eu
umask 077                                  # backups readable by their owner only

INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
KEEP="${BACKUP_KEEP:-7}"
DIR=/backups

take_backup() {
    file="$DIR/area-$(date -u +%Y%m%dT%H%M%SZ).dump"
    # Write to a temporary name first: a half-written file never looks like a backup.
    if pg_dump --format=custom --file="$file.part"; then
        mv "$file.part" "$file"
        echo "backup ok: $file"
    else
        rm -f "$file.part"
        echo "backup FAILED at $(date -u +%FT%TZ)" >&2
        return 1
    fi
    # Retention: keep the KEEP most recent backups.
    ls -1t "$DIR"/area-*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
}

if [ "${1:-}" = "--once" ]; then
    take_backup
    exit
fi

# On start, do not back up again if the newest backup is younger than the
# interval: restarting the stack must neither skip nor multiply backups.
newest=$(ls -1t "$DIR"/area-*.dump 2>/dev/null | head -n 1 || true)
if [ -n "$newest" ]; then
    age=$(( $(date +%s) - $(stat -c %Y "$newest") ))
    if [ "$age" -lt "$INTERVAL" ]; then
        echo "newest backup is ${age}s old, next one in $((INTERVAL - age))s"
        sleep "$((INTERVAL - age))"
    fi
fi

while :; do
    take_backup || true                    # a failed run is logged, the schedule goes on
    sleep "$INTERVAL"
done
