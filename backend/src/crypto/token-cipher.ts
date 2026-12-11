// SEC-CRYPTO (WBS M12). Owner: Alexis.
//
// Encrypts the delegated OAuth2 tokens before they reach PostgreSQL, so a
// database dump or a backup holds only ciphertext (PoC T8 showed them in clear).
//
// - Cipher: AES-256-GCM, an authenticated cipher: one altered byte, or a
//   ciphertext moved to another row, is refused at decryption.
// - Key: 32 bytes from the environment (TOKEN_ENCRYPTION_KEY, base64), never in
//   the repository, the database or a backup.
// - Rotation: the previous keys stay readable (TOKEN_ENCRYPTION_PREVIOUS_KEYS);
//   every blob names the key that sealed it, and `isCurrent` tells the caller
//   to re-encrypt it with the current key.
//
// Blob layout (stored as bytea):
//   [1 byte version = 1][4 bytes key id][12 bytes IV][16 bytes tag][ciphertext]
// The version and key id are authenticated too (part of the additional data),
// together with a caller-supplied context such as "<user_id>:google:access".

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const VERSION = 1;
const KEY_BYTES = 32;
const ID_BYTES = 4;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 1 + ID_BYTES + IV_BYTES + TAG_BYTES;

/** Raised for any blob that cannot be decrypted. Never carries the token. */
export class TokenDecryptError extends Error {
  constructor(reason: string) {
    super(`stored token rejected: ${reason}`);
    this.name = 'TokenDecryptError';
  }
}

interface Key {
  id: Buffer;
  secret: Buffer;
}

function parseKey(name: string, base64: string): Key {
  const secret = Buffer.from(base64.trim(), 'base64');
  if (secret.length !== KEY_BYTES) {
    // The value itself is never echoed.
    throw new Error(`${name} must be ${KEY_BYTES} bytes encoded in base64 (openssl rand -base64 32)`);
  }
  const id = createHash('sha256').update(secret).digest().subarray(0, ID_BYTES);
  return { id, secret };
}

export class TokenCipher {
  private readonly current: Key;
  private readonly byId = new Map<string, Key>();

  constructor(currentKeyBase64: string, previousKeysBase64: string[] = []) {
    this.current = parseKey('TOKEN_ENCRYPTION_KEY', currentKeyBase64);
    for (const k of [this.current, ...previousKeysBase64.map((p) => parseKey('TOKEN_ENCRYPTION_PREVIOUS_KEYS', p))]) {
      this.byId.set(k.id.toString('hex'), k);
    }
  }

  /** Reads TOKEN_ENCRYPTION_KEY and the optional comma-separated TOKEN_ENCRYPTION_PREVIOUS_KEYS. */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): TokenCipher {
    const current = env.TOKEN_ENCRYPTION_KEY ?? '';
    if (!current) throw new Error('TOKEN_ENCRYPTION_KEY is required (openssl rand -base64 32)');
    const previous = (env.TOKEN_ENCRYPTION_PREVIOUS_KEYS ?? '')
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    return new TokenCipher(current, previous);
  }

  /** `context` binds the ciphertext to its row, e.g. `${userId}:${service}:access`. */
  encrypt(plaintext: string, context: string): Buffer {
    const iv = randomBytes(IV_BYTES);
    const head = Buffer.concat([Buffer.from([VERSION]), this.current.id]);
    const cipher = createCipheriv('aes-256-gcm', this.current.secret, iv);
    cipher.setAAD(Buffer.concat([head, Buffer.from(context, 'utf8')]));
    const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return Buffer.concat([head, iv, cipher.getAuthTag(), body]);
  }

  /** Throws TokenDecryptError when the blob was altered, moved, or sealed with an unknown key. */
  decrypt(blob: Buffer, context: string): string {
    if (blob.length < HEADER_BYTES) throw new TokenDecryptError('too short');
    if (blob[0] !== VERSION) throw new TokenDecryptError('unknown format version');
    const head = blob.subarray(0, 1 + ID_BYTES);
    const key = this.byId.get(blob.subarray(1, 1 + ID_BYTES).toString('hex'));
    if (!key) throw new TokenDecryptError('sealed with a key this server does not hold');
    const iv = blob.subarray(1 + ID_BYTES, 1 + ID_BYTES + IV_BYTES);
    const tag = blob.subarray(1 + ID_BYTES + IV_BYTES, HEADER_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key.secret, iv);
    decipher.setAAD(Buffer.concat([head, Buffer.from(context, 'utf8')]));
    decipher.setAuthTag(tag);
    try {
      return Buffer.concat([decipher.update(blob.subarray(HEADER_BYTES)), decipher.final()]).toString('utf8');
    } catch {
      throw new TokenDecryptError('authentication failed (altered, or stored for another row)');
    }
  }

  /** False when the blob was sealed with a previous key: re-encrypt it on the next write. */
  isCurrent(blob: Buffer): boolean {
    return blob.length >= 1 + ID_BYTES && blob.subarray(1, 1 + ID_BYTES).equals(this.current.id);
  }
}
