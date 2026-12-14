#!/bin/sh
# Where to encrypt the delegated OAuth2 tokens: in the database (pgcrypto) or in
# the application (TokenCipher, AES-256-GCM)? Same token, same table, same
# PostgreSQL 17, same attacks. Prints what leaks for each.
# Architecture question (Alexis), step 2; result in docs/token-encryption.md.
#
#   ops/db/compare-encryption.sh
set -eu
cd "$(dirname "$0")/../.."

NAME="area-enc-compare-$$"
PASSWORD=$(openssl rand -hex 16)
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$PASSWORD" -e POSTGRES_DB=area \
    -p 127.0.0.1::5432 postgres:17-alpine >/dev/null
trap 'docker stop "$NAME" >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 30); do
    docker exec "$NAME" pg_isready -q -U postgres -d area 2>/dev/null && break
    sleep 1
done
sleep 2   # the image restarts once after initialisation

psql() { docker exec -i "$NAME" psql -q -U postgres -d area -v ON_ERROR_STOP=1 "$@"; }
logs() { docker logs "$NAME" 2>&1; }

PORT=$(docker port "$NAME" 5432/tcp | head -n 1 | sed 's/.*://')
export DB="postgres://postgres:$PASSWORD@127.0.0.1:$PORT/area"
export TOKEN="ya29.FAKE-$(openssl rand -hex 6)"
export DB_KEY="pgcrypto-key-$(openssl rand -hex 8)"          # pgcrypto: a passphrase
export APP_KEY=$(openssl rand -base64 32)                     # TokenCipher: 32 random bytes
psql -c 'CREATE EXTENSION pgcrypto' \
     -c 'CREATE TABLE in_db  (user_id text, service text, tok bytea)' \
     -c 'CREATE TABLE in_app (user_id text, service text, tok bytea)'

(cd backend && npx tsc -p tsconfig.test.json)
run() { (cd backend && node -e "$1"); }   # the server's own driver and cipher

mark() { MARK=$(logs | wc -l); }
count() { logs | tail -n "+$((MARK + 1))" | grep -c -- "$1" || true; }

# Both sides send their queries the way the server does: through the pg
# driver, values as bound parameters, never pasted into the SQL text.
PGCRYPTO_FAIL="await c.query('SELECT pgp_sym_decrypt(\$1::bytea, \$2)', [Buffer.from([0]), process.env.DB_KEY]).catch(() => {});"
APP_FAIL="await c.query('SELECT \$1::int', [cipher().encrypt(process.env.TOKEN, 'alice:google:access')]).catch(() => {});"
PGCRYPTO_SAVE="await c.query('INSERT INTO in_db VALUES (\$1, \$2, pgp_sym_encrypt(\$3, \$4))', ['alice', 'google', process.env.TOKEN, process.env.DB_KEY]);"
APP_SAVE="await c.query('INSERT INTO in_app VALUES (\$1, \$2, \$3)', ['alice', 'google', cipher().encrypt(process.env.TOKEN, 'alice:google:access')]);"
sql() { run "
const { TokenCipher } = require('./dist-test/src/crypto/token-cipher');
const { Client } = require('pg');
const cipher = () => new TokenCipher(process.env.APP_KEY);
(async () => { const c = new Client({ connectionString: process.env.DB }); await c.connect(); $1 await c.end(); })();"
sleep 1; }

echo "##### 1. Default PostgreSQL settings. A query that carries the secret fails."
mark; sql "$PGCRYPTO_FAIL"
echo "pgcrypto:    log lines with the key: $(count "$DB_KEY")"
mark; sql "$APP_FAIL"
echo "application: log lines with the key: $(count "$APP_KEY")"
echo "             (a parameter is not logged on error by default: log_parameter_max_length_on_error = 0)"

echo; echo "##### 2. Statement logging on (log_statement = all), as when debugging."
psql -c "ALTER SYSTEM SET log_statement = 'all'" -c 'SELECT pg_reload_conf()' >/dev/null
mark; sql "$PGCRYPTO_SAVE"
echo "pgcrypto:    log lines with the key: $(count "$DB_KEY")   with the clear token: $(count "$TOKEN")"
mark; sql "$APP_SAVE"
echo "application: log lines with the key: $(count "$APP_KEY")   with the clear token: $(count "$TOKEN")"
psql -c "ALTER SYSTEM RESET log_statement" -c 'SELECT pg_reload_conf()' >/dev/null

echo; echo "##### 3. A database dump (pg_dump), the backup's view."
DUMP=$(docker exec "$NAME" pg_dump -U postgres area)
echo "pgcrypto:    clear token in the dump: $(printf '%s' "$DUMP" | grep -c -- "$TOKEN" || true)   key in the dump: $(printf '%s' "$DUMP" | grep -c -- "$DB_KEY" || true)"
echo "application: clear token in the dump: $(printf '%s' "$DUMP" | grep -c -- "$TOKEN" || true)   key in the dump: $(printf '%s' "$DUMP" | grep -c -- "$APP_KEY" || true)"

echo; echo "##### 4. Someone with SQL access copies Alice's ciphertext onto Mallory's row."
psql -c "INSERT INTO in_db  SELECT 'mallory', service, tok FROM in_db  WHERE user_id = 'alice'" \
     -c "INSERT INTO in_app SELECT 'mallory', service, tok FROM in_app WHERE user_id = 'alice'"
GOT=$(psql -tA -c "SELECT pgp_sym_decrypt(tok, '$DB_KEY') FROM in_db WHERE user_id = 'mallory'")
[ "$GOT" = "$TOKEN" ] && echo "pgcrypto:    Mallory's row decrypts to Alice's token (accepted)" \
                     || echo "pgcrypto:    refused"
run "
const { TokenCipher } = require('./dist-test/src/crypto/token-cipher');
const { Client } = require('pg');
(async () => {
  const c = new Client({ connectionString: process.env.DB }); await c.connect();
  const { rows } = await c.query(\"SELECT tok FROM in_app WHERE user_id = 'mallory'\");
  try {
    new TokenCipher(process.env.APP_KEY).decrypt(rows[0].tok, 'mallory:google:access');
    console.log(\"application: Mallory's row decrypts to Alice's token (accepted)\");
  } catch (e) { console.log('application: refused (' + e.constructor.name + ')'); }
  await c.end();
})();"
