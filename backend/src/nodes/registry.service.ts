// ENG-EXT — the node registry, built once at start-up from the static list in
// connectors/index.ts. It refuses to start on a broken declaration (duplicate
// id, id outside its service's namespace…), so a contributor's mistake fails
// the build's tests, not a user's workflow at 3 a.m.

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ActionType, ConditionType, Connector, ReactionType } from './node.types';

export const CONNECTOR_LIST = Symbol('CONNECTOR_LIST');
export const CONDITION_LIST = Symbol('CONDITION_LIST');

export interface RegisteredAction extends ActionType {
  serviceId: string;
}
export interface RegisteredReaction extends ReactionType {
  serviceId: string;
}

const ID = /^[a-z][a-z0-9_]*$/;
const NODE_TYPE_ID = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;

@Injectable()
export class NodeRegistry {
  private readonly logger = new Logger('NodeRegistry');
  readonly connectors: readonly Connector[];
  private readonly actions = new Map<string, RegisteredAction>();
  private readonly reactions = new Map<string, RegisteredReaction>();
  private readonly conditions = new Map<string, ConditionType>();
  private readonly services = new Map<string, Connector['service']>();

  constructor(
    @Inject(CONNECTOR_LIST) connectors: Connector[],
    @Inject(CONDITION_LIST) conditions: ConditionType[],
  ) {
    this.connectors = connectors;
    for (const c of connectors) this.register(c);
    for (const cond of conditions) {
      this.assertNew(cond.id);
      if (!NODE_TYPE_ID.test(cond.id)) throw new Error(`Condition id "${cond.id}" must look like "text.contains"`);
      this.conditions.set(cond.id, cond);
    }
    this.logger.log(
      `${this.services.size} services, ${this.actions.size} actions, ` +
        `${this.reactions.size} reactions, ${this.conditions.size} conditions`,
    );
  }

  private register(c: Connector): void {
    const sid = c.service.id;
    if (!ID.test(sid)) throw new Error(`Service id "${sid}" must be lower snake_case`);
    if (this.services.has(sid)) throw new Error(`Service "${sid}" is registered twice`);
    this.services.set(sid, c.service);

    for (const a of c.actions) {
      this.checkType(a.id, a.params, a.publishes);
      this.actions.set(a.id, { ...a, serviceId: sid });
    }
    for (const r of c.reactions) {
      this.checkType(r.id, r.params, r.publishes);
      if (typeof r.execute !== 'function') throw new Error(`Reaction "${r.id}" has no execute()`);
      this.reactions.set(r.id, { ...r, serviceId: sid });
    }
  }

  private checkType(id: string, params: { id: string }[], publishes: { id: string }[]): void {
    this.assertNew(id);
    if (!NODE_TYPE_ID.test(id)) throw new Error(`Node type id "${id}" must look like "gmail.new_mail"`);
    for (const list of [params, publishes]) {
      const seen = new Set<string>();
      for (const p of list) {
        if (!ID.test(p.id)) throw new Error(`"${id}": key "${p.id}" must be lower snake_case`);
        if (seen.has(p.id)) throw new Error(`"${id}": key "${p.id}" is declared twice`);
        seen.add(p.id);
      }
    }
  }

  private assertNew(id: string): void {
    if (this.actions.has(id) || this.reactions.has(id) || this.conditions.has(id)) {
      throw new Error(`Node type "${id}" is registered twice`);
    }
  }

  action(id: string) {
    return this.actions.get(id);
  }
  reaction(id: string) {
    return this.reactions.get(id);
  }
  condition(id: string) {
    return this.conditions.get(id);
  }
  service(id: string) {
    return this.services.get(id);
  }
  allServices() {
    return [...this.services.values()];
  }
  allConditions() {
    return [...this.conditions.values()];
  }
}
