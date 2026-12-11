import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { InMemoryEffectClaimRepository, effectKey } from './effect-claims.repository';

describe('InMemoryEffectClaimRepository', () => {
  it('the key ignores the attempt: same run and node, same key', () => {
    assert.equal(effectKey('r1', 'send'), effectKey('r1', 'send'));
    assert.notEqual(effectKey('r1', 'send'), effectKey('r2', 'send'));
  });

  it('claims once; a retry sees in_flight, then done with the result', async () => {
    const claims = new InMemoryEffectClaimRepository();
    const first = await claims.claim('r1', 'send');
    assert.equal(first.claimed, true);
    assert.equal((await claims.claim('r1', 'send')).claim.state, 'in_flight');
    await claims.complete(first.claim.key, { message_id: 'm1' });
    const again = await claims.claim('r1', 'send');
    assert.equal(again.claimed, false);
    assert.deepEqual(again.claim.result, { message_id: 'm1' });
  });

  it('deleteExpired keeps live claims', async () => {
    const claims = new InMemoryEffectClaimRepository();
    await claims.claim('r1', 'send');
    assert.equal(await claims.deleteExpired(), 0);
    assert.ok(await claims.get(effectKey('r1', 'send')));
  });
});
