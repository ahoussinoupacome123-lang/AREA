// M23 — the shape the builder edits, and how it becomes a WorkflowInput.
//
// Kept apart from React on purpose: serialise() and availableRefs() are pure,
// so they can be exercised without a browser, and the server's validator stays
// the only authority on whether the result is legal.
//
// The subject (page 6) fixes the structure: the chain is linear, a condition
// has two successors, there is at most one condition and conditions are not
// nested, branches terminate and do not merge. This editor cannot express an
// illegal workflow - but it still asks the server, because a rule enforced
// only in the browser is a rule the Android client does not have.

let seq = 0
const newId = (p) => `${p}_${++seq}`

export const emptyDraft = () => ({
  name: '',
  trigger: { node_id: 'trigger', action_id: '', params: {} },
  steps: [],            // linear reactions before the condition
  condition: null,      // { node_id, expression, params, onTrue: [], onFalse: [] }
})

export const newReaction = (reaction_id = '') =>
  ({ node_id: newId('node'), kind: 'reaction', reaction_id, params: {} })

export const newCondition = (expression = '') =>
  ({ node_id: newId('cond'), kind: 'condition', expression, params: {}, onTrue: [], onFalse: [] })

/** Every node that runs before `target`, in run order. Only these may be referenced. */
export function nodesBefore(draft, target) {
  const out = [{ node_id: draft.trigger.node_id, label: draft.trigger.action_id, componentId: draft.trigger.action_id, isTrigger: true }]
  const push = (n) => out.push({ node_id: n.node_id, label: n.reaction_id ?? n.expression, componentId: n.reaction_id })
  for (const s of draft.steps) { if (s.node_id === target) return out; push(s) }
  if (draft.condition) {
    if (draft.condition.node_id === target) return out
    for (const branch of ['onTrue', 'onFalse']) {
      // A node in one branch cannot see the other branch: the branches never
      // both run. Walking only the branch that contains `target` is what keeps
      // the reference list honest.
      const list = draft.condition[branch]
      const i = list.findIndex((n) => n.node_id === target)
      if (i >= 0) { for (const n of list.slice(0, i)) push(n); return out }
    }
  }
  return out
}

/**
 * The `{{ }}` references legal at `target`, each with its type.
 *
 * `wantType` filters to the keys a parameter of that type can accept, which is
 * only possible because about.json gives a type per published key.
 */
export function availableRefs(draft, catalogue, target, wantType) {
  const refs = []
  for (const n of nodesBefore(draft, target)) {
    const spec = catalogue.byId.get(n.componentId)
    for (const pub of spec?.publishes ?? []) {
      if (wantType && pub.type !== wantType) continue
      refs.push({ path: `{{ ${n.node_id}.${pub.id} }}`, type: pub.type, from: n.node_id, key: pub.id })
    }
  }
  return refs
}

/** Draft -> WorkflowInput, exactly as backend/src/workflows/workflow.dto.ts expects. */
export function serialise(draft) {
  const nodes = []
  const chain = (list, after) => {
    // `after` is the node whose `next` should point at the head of this list.
    let prev = after
    for (const s of list) {
      // The wire names are `id` and `type` (backend/src/workflows/workflow.dto.ts,
      // class Node), while the trigger uses `node_id` and `action_id`. They do
      // not match, and that asymmetry is the server's, not ours.
      const node = { id: s.node_id, type: 'reaction', reaction_id: s.reaction_id, params: { ...s.params } }
      if (prev) prev.next = s.node_id
      nodes.push(node); prev = node
    }
    return prev
  }

  const lastLinear = chain(draft.steps, null)

  if (draft.condition) {
    const c = draft.condition
    const cond = { id: c.node_id, type: 'condition', expression: c.expression, params: { ...c.params } }
    if (lastLinear) lastLinear.next = c.node_id
    nodes.push(cond)
    // Each branch terminates: the last node of a branch gets no `next`, which
    // is what "branches do not merge" means in this shape.
    const headOf = (list) => list[0]?.node_id
    chain(c.onTrue, null); chain(c.onFalse, null)
    if (headOf(c.onTrue)) cond.on_true = headOf(c.onTrue)
    if (headOf(c.onFalse)) cond.on_false = headOf(c.onFalse)
  }

  return {
    name: draft.name,
    enabled: false,              // never enabled on creation: the user turns it on
    trigger: { ...draft.trigger, params: { ...draft.trigger.params } },
    nodes,
  }
}

/** Flattens about.json into the two lookups the form needs. */
export function indexCatalogue(about) {
  const byId = new Map()
  const actions = [], reactions = []
  for (const s of about.services ?? []) {
    for (const a of s.actions ?? []) { byId.set(a.id, a); actions.push({ ...a, service: s.id, auth: s.auth }) }
    for (const r of s.reactions ?? []) { byId.set(r.id, r); reactions.push({ ...r, service: s.id, auth: s.auth }) }
  }
  for (const c of about.conditions ?? []) byId.set(c.id, c)
  return { byId, actions, reactions, conditions: about.conditions ?? [], services: about.services ?? [] }
}
