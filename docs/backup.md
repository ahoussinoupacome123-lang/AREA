# Backup and restore (SYS-BACKUP)

- **Owner:** Alexis
- **WBS:** M26 (step 1, MVP), F12 (completion, final)
- **Files:** [`ops/backup/`](../ops/backup/), service `backup` in [`docker-compose.yml`](../docker-compose.yml)

## How it works

```
 ┌───────────────┐   pg_dump over the     ┌──────────────┐   bind mount   ┌──────────────────┐
 │   postgres    │ ◀── Compose network ── │    backup    │ ─────────────▶ │ ./backups/ (host) │
 │ (data volume) │                        │  (schedule)  │                │ area-<UTC>.dump   │
 └───────────────┘                        └──────────────┘                └──────────────────┘
```

- A dedicated `backup` service, separate from the database container, runs
  [`backup-loop.sh`](../ops/backup/backup-loop.sh): one `pg_dump --format=custom`
  every `BACKUP_INTERVAL_SECONDS` (default **24 h**).
- Each backup is a timestamped file, `area-20261209T133436Z.dump` (UTC), written
  to `BACKUP_DIR` on the host (default `./backups/`, ignored by git). Destroying
  the database container and its volume does not touch them.
- A file is written under a temporary name and renamed only when `pg_dump`
  succeeded, so a half-written file never looks like a backup.
- Files are created with mode `600` and owned by `BACKUP_UID:BACKUP_GID`.
- Retention: the `BACKUP_KEEP` most recent files are kept (default 7, one week).
- Restarting the stack neither skips nor duplicates a backup: on start, the
  service waits until the newest backup is one interval old.

## Commands

```sh
mkdir -p backups                         # once: the folder must belong to you, not root
docker compose up -d --wait              # starts postgres and the backup schedule

docker compose exec backup sh /backup-loop.sh --once    # take a backup now
ls -l backups/                                          # list backups

ops/backup/restore.sh backups/area-20261209T133436Z.dump   # restore one (asks for confirmation)
```

The restore runs `pg_restore --clean --single-transaction`: every table is
replaced by its content in the backup, and if anything fails the database stays
as it was. Once the server exists, stop it during a restore
(`docker compose stop server`) so no write lands between two tables.

## Worst-case data loss

**One backup interval: 24 hours with the default setting.** A disaster just
before the next backup loses everything written since the previous one. The
figure follows directly from `BACKUP_INTERVAL_SECONDS`; lowering it lowers the
loss and raises the number of files (`BACKUP_KEEP` × size).

If the `backup` service is down, no backup is taken: its failures are written
to `docker compose logs backup`.

## Demonstration: destroy, then restore

```sh
ops/backup/demo.sh
```

It runs in a separate Compose project with its own backup folder, so it never
touches real data. Output of a run on 2026-12-09:

```
##### 1. Start the stack and write data
1|written before the disaster
##### 2. Take a backup now (outside the database container)
-rw------- 1 prototype prototype 1662 Dec  9 14:34 /tmp/.../backups/area-20261209T133436Z.dump
##### 3. Disaster: destroy the database container AND its volume
  ERROR:  relation "restore_check" does not exist
##### 4. Restore with the single documented command
restored from /tmp/.../backups/area-20261209T133436Z.dump
1|written before the disaster
```

Also checked by hand: with a 4 s interval and `BACKUP_KEEP=2`, five backups were
taken and only the two newest remained; restarting the service 14 s after a
backup with a 60 s interval printed `next one in 46s` instead of taking a
second backup.

## Tokens in backups

A backup contains everything in the database, including the delegated OAuth2
tokens. Today they would be readable in a backup, exactly as in a dump (PoC T8,
[`persistence.md`](tech-selection/persistence.md)). They become protected when
**SEC-CRYPTO** stores them encrypted with a key that lives outside the database:
the backup then holds only ciphertext, and the key is not in it.

## Not done yet

| What | When |
| ---- | ---- |
| "The product working on the previous data" after a restore: needs the server (M1) | Once the server is in Compose |
| Tokens encrypted in backups | With SEC-CRYPTO (M12) |
| Copy of the backups off the machine (another disk or host) | Final, if time allows: today a lost host loses the backups too |
