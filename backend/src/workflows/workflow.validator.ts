// M17 — structural validation, run when a workflow is saved and by
// POST /workflows/validate. The ONE implementation of the rules: clients may
// mirror them for feedback, but this answer is the one that counts.
//
// Rules imposed by the subject (page 6), contract section 6:
//  - the normal chain is linear; the run starts at nodes[0];
//  - at most one condition, never nested; a condition has two successors,
//    each of which may be empty;
//  - branches terminate and never merge (every node has one predecessor);
//  - no structural maximum on the number of reactions.
// And section 7: every `{{ source.key }}` must name a node that runs BEFORE
// this one, on every path, and a key that node declares.
//
// Errors carry a machine-readable `reason` and the `node_id`, so the builder
// can point at the faulty node in either language.

import { Injectable } from '@nestjs/common';
import { ApiError, ErrorCode } from '../common/errors';
import { NodeRegistry } from '../nodes/registry.service';
import type { ParamSpec, PublishSpec } from '../nodes/node.types';
import { isWholeReference, parseReferences } from './references';
import type { Node, WorkflowInput } from './workflow.dto';

type Reason =
  | 'NO_REACTION'
  | 'DUPLICATE_NODE_ID'
  | 'UNKNOWN_ACTION'
  | 'UNKNOWN_REACTION'
  | 'UNKNOWN_EXPRESSION'
  | 'MISSING_REACTION_ID'
  | 'MISSING_EXPRESSION'
  | 'MISPLACED_FIELD'
  | 'TOO_MANY_CONDITIONS'
  | 'UNKNOWN_SUCCESSOR'
  | 'SELF_LOOP'
  | 'MERGE'
  | 'CYCLE'
  | 'UNREACHABLE_NODE'
  | 'MISSING_PARAM'
  | 'UNKNOWN_PARAM'
  | 'INVALID_PARAM_VALUE'
  | 'MALFORMED_REFERENCE'
  | 'UNKNOWN_SOURCE'
  | 'SOURCE_NOT_BEFORE'
  | 'UNDECLARED_KEY'
  | 'TYPE_MISMATCH';

const structure = (reason: Reason, node_id: string, extra: Record<string, unknown> = {}) =>
  new ApiError(ErrorCode.WORKFLOW_INVALID_STRUCTURE, `Invalid workflow: ${reason}`, { reason, node_id, ...extra });

const reference = (reason: Reason, node_id: string, extra: Record<string, unknown>) =>
  new ApiError(ErrorCode.WORKFLOW_UNDECLARED_REFERENCE, `Invalid reference: ${reason}`, {
    reason,
    node_id,
    ...extra,
  });

const successors = (n: Node) =>
  (n.type === 'condition' ? [n.on_true, n.on_false] : [n.next]).filter((x): x is string => !!x);

@Injectable()
export class WorkflowValidator {
  constructor(private readonly registry: NodeRegistry) {}

  /** Throws an ApiError describing the first rule broken. */
  validate(wf: WorkflowInput): void {
    const triggerId = wf.trigger.node_id;
    const action = this.registry.action(wf.trigger.action_id);
    if (!action) throw structure('UNKNOWN_ACTION', triggerId, { action_id: wf.trigger.action_id });

    // ---- node declarations
    const byId = new Map<string, Node>();
    for (const n of wf.nodes) {
      if (n.id === triggerId || byId.has(n.id)) throw structure('DUPLICATE_NODE_ID', n.id);
      byId.set(n.id, n);
    }
    if (!wf.nodes.some((n) => n.type === 'reaction')) throw structure('NO_REACTION', triggerId);

    const conditions = wf.nodes.filter((n) => n.type === 'condition');
    if (conditions.length > 1) throw structure('TOO_MANY_CONDITIONS', conditions[1].id);

    for (const n of wf.nodes) {
      if (n.type === 'reaction') {
        if (!n.reaction_id) throw structure('MISSING_REACTION_ID', n.id);
        if (!this.registry.reaction(n.reaction_id)) throw structure('UNKNOWN_REACTION', n.id, { reaction_id: n.reaction_id });
        if (n.expression || n.on_true || n.on_false) throw structure('MISPLACED_FIELD', n.id);
      } else {
        if (!n.expression) throw structure('MISSING_EXPRESSION', n.id);
        if (!this.registry.condition(n.expression)) throw structure('UNKNOWN_EXPRESSION', n.id, { expression: n.expression });
        if (n.reaction_id || n.next) throw structure('MISPLACED_FIELD', n.id);
      }
    }

    // ---- shape: a tree rooted at nodes[0], every node with one predecessor
    const predecessors = new Map<string, string>();
    for (const n of wf.nodes) {
      for (const s of successors(n)) {
        if (s === n.id) throw structure('SELF_LOOP', n.id);
        if (!byId.has(s)) throw structure('UNKNOWN_SUCCESSOR', n.id, { successor: s });
        if (predecessors.has(s) || s === wf.nodes[0].id) throw structure('MERGE', s);
        predecessors.set(s, n.id);
      }
    }
    // Walk from the entry: anything not reached is an orphan. With one
    // predecessor per node and the entry having none, a cycle can only live
    // among unreached nodes, so it is reported by the same walk.
    const order: string[] = [];
    const ancestors = new Map<string, Set<string>>();
    const walk = (id: string, before: Set<string>) => {
      order.push(id);
      ancestors.set(id, before);
      const n = byId.get(id)!;
      const next = new Set(before).add(id);
      for (const s of successors(n)) walk(s, next);
    };
    walk(wf.nodes[0].id, new Set([triggerId]));
    for (const n of wf.nodes) {
      if (!ancestors.has(n.id)) throw structure(predecessors.has(n.id) ? 'CYCLE' : 'UNREACHABLE_NODE', n.id);
    }

    // ---- params and references
    const publishes = new Map<string, PublishSpec[]>([[triggerId, action.publishes]]);
    for (const n of wf.nodes) {
      publishes.set(n.id, n.type === 'reaction' ? this.registry.reaction(n.reaction_id!)!.publishes : []);
    }

    this.checkParams(triggerId, action.params, wf.trigger.params ?? {}, new Set(), publishes);
    for (const id of order) {
      const n = byId.get(id)!;
      const spec =
        n.type === 'reaction' ? this.registry.reaction(n.reaction_id!)!.params : this.registry.condition(n.expression!)!.params;
      this.checkParams(n.id, spec, n.params ?? {}, ancestors.get(n.id)!, publishes);
    }
  }

  private checkParams(
    nodeId: string,
    spec: ParamSpec[],
    values: Record<string, string>,
    before: Set<string>,
    publishes: Map<string, PublishSpec[]>,
  ): void {
    const declared = new Map(spec.map((p) => [p.id, p]));
    for (const key of Object.keys(values)) {
      if (!declared.has(key)) throw structure('UNKNOWN_PARAM', nodeId, { param: key });
    }

    for (const p of spec) {
      const value = values[p.id];
      if (value === undefined || value === '') {
        if (p.required) throw structure('MISSING_PARAM', nodeId, { param: p.id });
        continue;
      }

      const { refs, malformed } = parseReferences(value);
      if (malformed) throw reference('MALFORMED_REFERENCE', nodeId, { param: p.id });

      for (const ref of refs) {
        if (!publishes.has(ref.source)) throw reference('UNKNOWN_SOURCE', nodeId, { param: p.id, reference: ref.raw });
        // The trigger cannot reference anything: it runs first, alone.
        if (!before.has(ref.source)) {
          throw reference('SOURCE_NOT_BEFORE', nodeId, { param: p.id, reference: ref.raw });
        }
        const key = publishes.get(ref.source)!.find((k) => k.id === ref.key);
        if (!key) throw reference('UNDECLARED_KEY', nodeId, { param: p.id, reference: ref.raw });
        // Text can be built from any values. A typed param needs exactly one
        // reference to a key of the same type, e.g. `{{ trigger.number }}`.
        if (p.type !== 'string' && (p.type === 'enum' || key.type !== p.type || !isWholeReference(value))) {
          throw reference('TYPE_MISMATCH', nodeId, { param: p.id, reference: ref.raw, expected: p.type, got: key.type });
        }
      }
      if (refs.length === 0) this.checkLiteral(nodeId, p, value);
    }
  }

  private checkLiteral(nodeId: string, p: ParamSpec, value: string): void {
    const ok =
      p.type === 'string' ||
      (p.type === 'integer' && /^-?\d+$/.test(value)) ||
      (p.type === 'boolean' && (value === 'true' || value === 'false')) ||
      (p.type === 'enum' && (p.options ?? []).includes(value));
    if (!ok) throw structure('INVALID_PARAM_VALUE', nodeId, { param: p.id, expected: p.type });
  }
}
