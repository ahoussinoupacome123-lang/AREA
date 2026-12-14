# Encryption of delegated tokens at rest (SEC-CRYPTO)

- **Owner:** Alexis
- **WBS:** M12 (module, MVP), F11 (evidence note, logs check, final)
- **Code:** [`backend/src/crypto/token-cipher.ts`](../backend/src/crypto/token-cipher.ts),
  tests in [`token-cipher.spec.ts`](../backend/src/crypto/token-cipher.spec.ts)

## What is protected, and why

Hooks act on behalf of users without any client open, so the server keeps
their OAuth2 access and refresh tokens for Google, GitHub, Discord and Notion.
Whoever holds them can read a user's mail or post in their name.

The persistence PoC showed that a plain dump exposes them, whatever the
database ([`persistence.md`](tech-selection/persistence.md), test T8):

```
pg_dump   : ya29.FAKE-ACCESS-TOKEN-FOR-POC
mongodump : ya29.FAKE-ACCESS-TOKEN-FOR-POC
```

Every backup (SYS-BACKUP) is such a dump. Encrypting the tokens protects the
database, its dumps and its backups at once.

| Data | How it is stored |
| ---- | ---------------- |
| OAuth2 access and refresh tokens | **AES-256-GCM ciphertext** (`service_connections.access_token_enc`, `refresh_token_enc`, `bytea`). The schema has no column that could hold them in clear. |
| Passwords | Hash (server, M13) |
| Refresh and confirmation tokens of our own sessions | SHA-256 hash only (`refresh_tokens.hash`, `confirmation_tokens.hash`) |

## Where to encrypt: in the database or in the application (measured)

Two places can encrypt a token: PostgreSQL itself, with its `pgcrypto`
extension (`pgp_sym_encrypt(token, key)` inside the SQL), or the server before
the query, with `TokenCipher`. The comparison was run, not assumed:
[`ops/db/compare-encryption.sh`](../ops/db/compare-encryption.sh) stores the
same fake token both ways in one PostgreSQL 17, through the server's own
driver with bound parameters, and tries the same four things on each. Raw
output: [`compare-encryption.result.txt`](../ops/db/compare-encryption.result.txt).

| Situation | pgcrypto (in the database) | TokenCipher (in the application) |
| --------- | -------------------------- | -------------------------------- |
| 1. A query carrying the secret fails, default settings | Key not logged | Key not logged |
| 2. Statement logging turned on (`log_statement = all`, a usual debugging step) | **Key and clear token in the PostgreSQL log** | Neither: only ciphertext reaches the database |
| 3. `pg_dump` (what a backup contains) | Ciphertext only | Ciphertext only |
| 4. Someone with SQL access copies Alice's ciphertext onto Mallory's row | **Accepted**: decrypts to Alice's token | Refused (`TokenDecryptError`), the ciphertext is bound to `user_id:service` |

**What the measurement says.** The two are equal on what a dump or a backup
reveals (3), and on the default logs (1): the claim "pgcrypto leaks the key in
the logs" is only true once statement logging is on. The difference is that
with pgcrypto the key and the clear token travel to the database with every
query, so any setting or tool that records queries (statement logs, a
debugging proxy, a slow-query capture) records them (2). In the application,
the database never receives either. Point 4 could be patched on the pgcrypto
side by deriving the passphrase from the user id, but that is code we would
write ourselves; AES-GCM's associated data does it by construction.

**Decision:** encrypt in the application. **What we give up:** the database
cannot decrypt a token on its own (no SQL query can read one, which we do not
need), and the server must be given the key and keep it in memory. Rotation
is ours to implement ([below](#key-rotation)), where pgcrypto would have needed
a SQL re-encryption of every row with both keys.

## How it works

- **Authenticated cipher:** AES-256-GCM, from Node's built-in `node:crypto`
  (no third-party dependency). A fresh random 12-byte IV for each encryption.
- **Bound to its row:** the ciphertext is sealed with a context
  `<user_id>:<service>:access|refresh`. A ciphertext copied to another user or
  swapped between access and refresh is refused.
- **Tamper detection:** changing any single byte of a stored token makes
  decryption fail with `TokenDecryptError`. The test alters every byte of a
  blob, one at a time, and checks that each is refused.
- **Errors never carry the token**, in clear or encrypted (tested).

Stored layout:

```
[1 byte version][4 bytes key id][12 bytes IV][16 bytes tag][ciphertext]
```

The key id is the first 4 bytes of the SHA-256 of the key: it says which key
sealed a token without revealing the key.

## Where the key lives

| | |
| --- | --- |
| Variable | `TOKEN_ENCRYPTION_KEY`, 32 random bytes in base64 |
| Generate | `openssl rand -base64 32` |
| Provided by | the `.env` file next to `docker-compose.yml` (never committed: `.gitignore`), passed to the server container only |
| Never in | the source, the repository, the database, the backups, the logs |
| Missing or wrong size | Compose refuses to start; the server refuses a key that is not 32 bytes, without echoing it |

The database container and the `backup` service never receive the key: a
stolen dump or backup is unreadable on its own.

**Losing the key makes every stored token unreadable.** Users then reconnect
their services; no other data is lost. Keep a copy of `.env` outside the
machine, separately from the backups.

## Key rotation

When to rotate: the key may have leaked, or as routine.

1. Generate a new key: `openssl rand -base64 32`.
2. In `.env`, move the current key to `TOKEN_ENCRYPTION_PREVIOUS_KEYS` and put
   the new one in `TOKEN_ENCRYPTION_KEY`.
3. Restart the server: `docker compose up -d server`.

What happens to data encrypted with the previous key:

- it **stays readable**: each token names the key that sealed it, and the
  server also holds the previous keys;
- new and refreshed tokens are sealed with the **new** key;
- `isCurrent()` reports a token sealed with an old key, so the repository
  re-encrypts it with the new key the next time it writes that connection;
- once no row uses the old key any more, remove it from
  `TOKEN_ENCRYPTION_PREVIOUS_KEYS`. A token still sealed with a removed key
  is refused, and that user must reconnect the service.

If the old key **leaked**, re-encrypting is not enough: the attacker may
already hold old dumps. Revoke the tokens at each provider and ask users to
reconnect.

## Status of the acceptance criteria

| Criterion | State |
| --------- | ----- |
| What a dump exposed before encryption is shown, sensitive data identified | PoC T8, above. Security evidence note to write (F11) |
| Tokens encrypted with an authenticated cipher; the evaluator reads ciphertext in the database | Module done and tested. Visible in the database once the PostgreSQL repository uses it (M11) |
| Key outside source, repository and database; provisioning documented | Done, this page |
| No token in the logs of a full AREA run | To check on a full run (F11) |
| Key rotation documented, with what happens to old data | Done, this page and the rotation test |
| An altered byte is detected and refused | Done: `token-cipher.spec.ts`. Live demo once tokens are in the database |
