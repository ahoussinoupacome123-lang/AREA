import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import { TokenCipher, TokenDecryptError } from './token-cipher';

const newKey = () => randomBytes(32).toString('base64');
const TOKEN = 'ya29.FAKE-ACCESS-TOKEN-FOR-TESTS';
const CTX = '00000000-0000-4000-8000-000000000001:google:access';

describe('TokenCipher (SEC-CRYPTO)', () => {
  it('round-trips a token', () => {
    const c = new TokenCipher(newKey());
    assert.equal(c.decrypt(c.encrypt(TOKEN, CTX), CTX), TOKEN);
  });

  it('never stores the token in clear', () => {
    const blob = new TokenCipher(newKey()).encrypt(TOKEN, CTX);
    assert.ok(!blob.includes(Buffer.from('ya29')));
    assert.ok(!blob.toString('latin1').includes(TOKEN));
  });

  it('gives a different ciphertext each time (random IV)', () => {
    const c = new TokenCipher(newKey());
    assert.notDeepEqual(c.encrypt(TOKEN, CTX), c.encrypt(TOKEN, CTX));
  });

  it('refuses a blob where any single byte was altered', () => {
    const c = new TokenCipher(newKey());
    const blob = c.encrypt(TOKEN, CTX);
    for (let i = 0; i < blob.length; i++) {
      const bad = Buffer.from(blob);
      bad[i] ^= 0x01;
      assert.throws(() => c.decrypt(bad, CTX), TokenDecryptError, `byte ${i} altered but accepted`);
    }
  });

  it('refuses a ciphertext copied to another row (context is authenticated)', () => {
    const c = new TokenCipher(newKey());
    const blob = c.encrypt(TOKEN, CTX);
    assert.throws(() => c.decrypt(blob, 'another-user:google:access'), TokenDecryptError);
    assert.throws(() => c.decrypt(blob, CTX.replace(':access', ':refresh')), TokenDecryptError);
  });

  it('refuses a blob sealed with a key it does not hold', () => {
    const blob = new TokenCipher(newKey()).encrypt(TOKEN, CTX);
    assert.throws(() => new TokenCipher(newKey()).decrypt(blob, CTX), /key this server does not hold/);
  });

  it('refuses truncated blobs', () => {
    const c = new TokenCipher(newKey());
    assert.throws(() => c.decrypt(Buffer.alloc(10), CTX), TokenDecryptError);
  });

  it('never puts the token in an error message', () => {
    const c = new TokenCipher(newKey());
    const bad = c.encrypt(TOKEN, CTX);
    bad[bad.length - 1] ^= 0xff;
    assert.throws(() => c.decrypt(bad, CTX), (e: Error) => !e.message.includes(TOKEN) && !e.message.includes('ya29'));
  });

  it('rotation: still reads data sealed with a previous key, and flags it for re-encryption', () => {
    const oldKey = newKey();
    const oldBlob = new TokenCipher(oldKey).encrypt(TOKEN, CTX);
    const rotated = new TokenCipher(newKey(), [oldKey]);
    assert.equal(rotated.decrypt(oldBlob, CTX), TOKEN);
    assert.equal(rotated.isCurrent(oldBlob), false);
    const resealed = rotated.encrypt(rotated.decrypt(oldBlob, CTX), CTX);
    assert.equal(rotated.isCurrent(resealed), true);
  });

  it('refuses a key that is not 32 bytes, without echoing it', () => {
    const short = Buffer.from('too-short-key').toString('base64');
    assert.throws(() => new TokenCipher(short), (e: Error) => /32 bytes/.test(e.message) && !e.message.includes(short));
  });

  it('fromEnv requires TOKEN_ENCRYPTION_KEY and reads the previous keys', () => {
    assert.throws(() => TokenCipher.fromEnv({}), /TOKEN_ENCRYPTION_KEY is required/);
    const oldKey = newKey();
    const blob = new TokenCipher(oldKey).encrypt(TOKEN, CTX);
    const c = TokenCipher.fromEnv({ TOKEN_ENCRYPTION_KEY: newKey(), TOKEN_ENCRYPTION_PREVIOUS_KEYS: ` ${oldKey} ,` });
    assert.equal(c.decrypt(blob, CTX), TOKEN);
  });
});
