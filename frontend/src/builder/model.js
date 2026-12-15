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

/**
 * Keep generated ids clear of the ones already in a loaded workflow.
 *
 * Without this, opening a saved workflow whose last node is `node_3` and
 * adding a step produces a second `node_1` — and the server answers
 * DUPLICATE_NODE_ID, which looks like a server bug and is ours.
 */
function reserveIds(ids) {
  for (const id of ids) {
    const m = /_(\d+)$/.exec(id)
    if (m) seq = Math.max(seq, Number(m[1]))
  }
}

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
  // Nothing runs before the trigger, so a trigger parameter can reference
  // nothing at all — least of all the trigger's OWN published values, which is
  // what this used to offer: the Time field of `timer.weekly_at` listed Date
  // and Weekday, the two keys that step produces. Inserting one produced a
  // workflow the server then refused with SOURCE_NOT_BEFORE, which is the
  // builder offering a shape the engine rejects.
  if (target === draft.trigger.node_id) return []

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
/**
 * A published key as a person would say it: `attachment_id` -> "Attachment ID".
 *
 * The server's key names are an interface between programs. Users building an
 * automation are not reading an API, and `trigger.snippet` tells them nothing
 * about what they are about to insert.
 */
export const humanise = (key) =>
  key
    .split('_')
    .map((w, i) => (
      ['id', 'url', 'html'].includes(w) ? w.toUpperCase()
        : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1)
        : w
    ))
    .join(' ')

/**
 * `labels` turns an id into something a person reads. It is injected rather
 * than imported so this module stays pure and testable — it has no `t` and no
 * React — while the screen passes the translated versions (i18n/catalogue.js).
 * The defaults are the English ones the builder used before there was a second
 * language, so a caller that does not care gets the old behaviour.
 */
export function availableRefs(draft, catalogue, target, wantType, labels = {}) {
  const field = labels.field ?? humanise
  const cap = labels.cap ?? ((id, serverName) => serverName ?? id)
  const refs = []
  for (const n of nodesBefore(draft, target)) {
    const spec = catalogue.byId.get(n.componentId)
    for (const pub of spec?.publishes ?? []) {
      if (wantType && pub.type !== wantType) continue
      refs.push({
        path: `{{ ${n.node_id}.${pub.id} }}`,
        type: pub.type,
        from: n.node_id,
        key: pub.id,
        // What the user reads. `path` stays the machine form, because that is
        // what goes on the wire and what the server validates.
        label: field(pub.id),
        fromLabel: cap(n.componentId, spec?.name) || n.label || n.node_id,
      })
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

/**
 * WorkflowInput -> draft. The exact inverse of serialise(), so that opening
 * a saved workflow and saving it again without touching anything is a
 * no-op on the wire.
 *
 * The chain is rebuilt by following `next`, starting from the only node
 * nothing points at. The server guarantees that node exists and is unique:
 * UNREACHABLE_NODE and CYCLE are both refused at creation, so a stored
 * workflow always has exactly one head.
 */
export function fromWorkflow(wf) {
  const byId = new Map((wf.nodes ?? []).map((n) => [n.id, n]))
  reserveIds([...byId.keys()])

  const targeted = new Set()
  for (const n of wf.nodes ?? [])
    for (const k of ['next', 'on_true', 'on_false']) if (n[k]) targeted.add(n[k])

  const asReaction = (n) => ({
    node_id: n.id,
    kind: 'reaction',
    reaction_id: n.reaction_id ?? '',
    params: { ...(n.params ?? {}) },
  })

  /** Follow `next` from a node id, collecting reactions until the chain ends. */
  const chainFrom = (startId) => {
    const out = []
    let cur = startId ? byId.get(startId) : undefined
    while (cur && cur.type === 'reaction') {
      out.push(asReaction(cur))
      cur = cur.next ? byId.get(cur.next) : undefined
    }
    return out
  }

  const head = (wf.nodes ?? []).find((n) => !targeted.has(n.id))
  const steps = []
  let cur = head
  while (cur && cur.type === 'reaction') {
    steps.push(asReaction(cur))
    cur = cur.next ? byId.get(cur.next) : undefined
  }

  // Either the chain ran into the condition, or the workflow is a condition
  // on its own with no reactions before it.
  const cond = cur?.type === 'condition' ? cur : (wf.nodes ?? []).find((n) => n.type === 'condition')

  return {
    name: wf.name ?? '',
    trigger: {
      node_id: wf.trigger?.node_id ?? 'trigger',
      action_id: wf.trigger?.action_id ?? '',
      params: { ...(wf.trigger?.params ?? {}) },
    },
    steps,
    condition: cond
      ? {
          node_id: cond.id,
          kind: 'condition',
          expression: cond.expression ?? '',
          params: { ...(cond.params ?? {}) },
          onTrue: chainFrom(cond.on_true),
          onFalse: chainFrom(cond.on_false),
        }
      : null,
  }
}

/** Every node of a draft, in run order. Used to find one by id. */
export const allNodes = (d) => [
  d.trigger,
  ...d.steps,
  ...(d.condition ? [d.condition, ...d.condition.onTrue, ...d.condition.onFalse] : []),
]

export const findNode = (d, id) => allNodes(d).find((n) => n.node_id === id)


/**
 * A name no other workflow of this user already has.
 *
 * "Invoice triage" twice over is two rows a person cannot tell apart in the
 * list, and the list is how they find the thing they want to edit or
 * disable. A second one becomes "Invoice triage 2", a third "Invoice
 * triage 3".
 *
 * Counting starts at 2 on purpose: the first one keeps the name it was
 * given. Renaming it to "… 1" the moment a second appears would change a
 * row the user is not editing.
 *
 * `taken` is the names the client knows about. The server does not enforce
 * uniqueness, so this cannot be a guarantee — two tabs saving at the same
 * instant can still collide. It is a courtesy, not a constraint, and it is
 * written here rather than in the component so it can be tested without a
 * browser.
 */
export function uniqueName(wanted, taken, { exceptId } = {}) {
  const name = (wanted ?? '').trim()
  if (!name) return name
  const used = new Set(
    taken
      .filter((w) => w.id !== exceptId)
      .map((w) => (w.name ?? '').trim().toLowerCase()),
  )
  if (!used.has(name.toLowerCase())) return name
  // If the name already ends in a number, count on from it rather than
  // producing "Report 2 2".
  const m = /^(.*?)[  ]+(\d+)$/.exec(name)
  const stem = m ? m[1] : name
  let n = m ? Number(m[2]) + 1 : 2
  while (used.has(`${stem} ${n}`.toLowerCase())) n += 1
  return `${stem} ${n}`
}
