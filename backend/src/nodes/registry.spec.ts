import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CONDITIONS, CONNECTORS } from './connectors';
import type { Connector } from './node.types';
import { NodeRegistry } from './registry.service';

describe('NodeRegistry (ENG-EXT)', () => {
  it('loads the real catalogue: 5 services, A + R >= 10, at least 3 behind OAuth2', () => {
    const r = new NodeRegistry(CONNECTORS, CONDITIONS);
    const services = r.allServices();
    const a = CONNECTORS.reduce((n, c) => n + c.actions.length, 0);
    const re = CONNECTORS.reduce((n, c) => n + c.reactions.length, 0);
    assert.equal(services.length, 5);
    assert.ok(services.filter((s) => s.auth === 'oauth2').length >= 3);
    assert.ok(a + re >= 10);
  });

  it('refuses a node type id registered twice', () => {
    const dup: Connector = {
      service: { id: 'dup', name: 'Dup', auth: 'none' },
      actions: [{ id: 'gmail.new_mail', name: 'clash', params: [], publishes: [] }],
      reactions: [],
    };
    assert.throws(() => new NodeRegistry([...CONNECTORS, dup], CONDITIONS), /registered twice/);
  });

  it('refuses a key that is not snake_case', () => {
    const bad: Connector = {
      service: { id: 'bad', name: 'Bad', auth: 'none' },
      actions: [{ id: 'bad.event', name: 'x', params: [], publishes: [{ id: 'fileUrl', type: 'string' }] }],
      reactions: [],
    };
    assert.throws(() => new NodeRegistry([bad], []), /snake_case/);
  });
});
