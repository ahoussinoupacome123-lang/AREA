// The builder's pure logic, which had no test at all until 15/12 — the web
// client's only check was that its translations lined up.
//
// These are the rules a user hits every time they build a workflow: what a
// second workflow of the same name is called, which {{ }} references a step
// may legally use, and the exact shape the server is sent.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  availableRefs, emptyDraft, humanise, indexCatalogue, newCondition, newReaction,
  serialise, uniqueName,
} from './model.js'

describe('uniqueName', () => {
  it('leaves a free name alone', () => {
    assert.equal(uniqueName('Invoices', [{ id: 'w1', name: 'Other' }]), 'Invoices')
  })

  it('counts from 2, the way a person numbers a second copy', () => {
    assert.equal(uniqueName('Invoices', [{ id: 'w1', name: 'Invoices' }]), 'Invoices 2')
    assert.equal(uniqueName('Invoices', [
      { id: 'w1', name: 'Invoices' }, { id: 'w2', name: 'Invoices 2' },
    ]), 'Invoices 3')
  })

  it('ignores case, because two names that differ only in case read as one', () => {
    assert.equal(uniqueName('invoices', [{ id: 'w1', name: 'Invoices' }]), 'invoices 2')
  })

  it('continues from a trailing number instead of stacking another', () => {
    assert.equal(uniqueName('Invoices 2', [{ id: 'w1', name: 'Invoices 2' }]), 'Invoices 3')
  })

  it('lets a workflow keep its own name when it is the one being edited', () => {
    assert.equal(uniqueName('Invoices', [{ id: 'w1', name: 'Invoices' }], { exceptId: 'w1' }), 'Invoices')
  })
})

describe('humanise', () => {
  it('turns a wire key into something a person reads', () => {
    assert.equal(humanise('subject'), 'Subject')
    assert.equal(humanise('subject_contains'), 'Subject contains')
  })

  it('keeps initialisms upper case', () => {
    assert.equal(humanise('attachment_id'), 'Attachment ID')
    assert.equal(humanise('file_url'), 'File URL')
  })
})

// A catalogue shaped like about.json, with one Action and two REActions.
const catalogue = indexCatalogue({
  services: [
    {
      id: 'google',
      auth: 'oauth2',
      actions: [{ id: 'gmail.new_mail', name: 'New mail', params: [], publishes: [
        { id: 'subject', type: 'string' }, { id: 'message_id', type: 'string' },
      ] }],
      reactions: [
        { id: 'gmail.send_mail', name: 'Send a mail', params: [], publishes: [] },
        { id: 'drive.save_attachment', name: 'Save it', params: [], publishes: [
          { id: 'file_url', type: 'string' },
        ] },
      ],
    },
  ],
  conditions: [{ id: 'text.contains', name: 'Text contains', params: [], publishes: [] }],
})

const draftWith = (...steps) => {
  const d = emptyDraft()
  d.trigger.action_id = 'gmail.new_mail'
  d.steps = steps
  return d
}

describe('availableRefs', () => {
  it('offers what earlier steps published, and nothing from later ones', () => {
    const save = { ...newReaction('drive.save_attachment'), node_id: 'node_1' }
    const send = { ...newReaction('gmail.send_mail'), node_id: 'node_2' }
    const draft = draftWith(save, send)

    const atFirst = availableRefs(draft, catalogue, 'node_1').map((r) => r.path)
    assert.deepEqual(atFirst, ['{{ trigger.subject }}', '{{ trigger.message_id }}'])

    const atSecond = availableRefs(draft, catalogue, 'node_2').map((r) => r.path)
    assert.ok(atSecond.includes('{{ node_1.file_url }}'), 'the step before it published this')
  })

  it('offers NOTHING on the trigger: a step cannot reference its own output', () => {
    const draft = draftWith({ ...newReaction('gmail.send_mail'), node_id: 'node_1' })
    assert.deepEqual(availableRefs(draft, catalogue, 'trigger'), [])
    // The bug this replaces: timer.weekly_at publishes Date and Weekday, and
    // its own Time field offered both. The server refuses that workflow.
  })

  it('filters by the type the parameter accepts', () => {
    const draft = draftWith({ ...newReaction('gmail.send_mail'), node_id: 'node_1' })
    assert.equal(availableRefs(draft, catalogue, 'node_1', 'integer').length, 0)
    assert.equal(availableRefs(draft, catalogue, 'node_1', 'string').length, 2)
  })

  it('takes its labels from the caller, so the module stays free of i18n', () => {
    const draft = draftWith({ ...newReaction('gmail.send_mail'), node_id: 'node_1' })
    const [first] = availableRefs(draft, catalogue, 'node_1', undefined, {
      field: (id) => `FIELD:${id}`,
      cap: (id) => `CAP:${id}`,
    })
    assert.equal(first.label, 'FIELD:subject')
    assert.equal(first.fromLabel, 'CAP:gmail.new_mail')
    // The machine form is untouched: it is what the server validates.
    assert.equal(first.path, '{{ trigger.subject }}')
  })
})

describe('serialise', () => {
  it('emits the wire shape the server expects: id and type, never node_id and kind', () => {
    const draft = draftWith({ ...newReaction('gmail.send_mail'), node_id: 'node_1' })
    draft.name = 'Invoices'
    const body = serialise(draft)

    assert.equal(body.name, 'Invoices')
    assert.equal(body.enabled, false, 'a new workflow is never created already running')
    assert.deepEqual(Object.keys(body.nodes[0]).sort(), ['id', 'params', 'reaction_id', 'type'])
    assert.equal(body.nodes[0].id, 'node_1')
    assert.equal(body.nodes[0].type, 'reaction')
  })

  it('chains the steps and lets each branch of a condition end on its own', () => {
    const draft = draftWith({ ...newReaction('gmail.send_mail'), node_id: 'node_1' })
    const cond = newCondition()
    cond.node_id = 'cond_1'
    cond.expression = 'text.contains'
    cond.onTrue = [{ ...newReaction(), node_id: 'node_2', reaction_id: 'gmail.send_mail' }]
    cond.onFalse = []
    draft.condition = cond

    const { nodes } = serialise(draft)
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    assert.equal(byId.node_1.next, 'cond_1', 'the linear part leads into the condition')
    assert.equal(byId.cond_1.on_true, 'node_2')
    assert.equal(byId.cond_1.on_false, undefined, 'an empty branch is absent, not null')
    assert.equal(byId.node_2.next, undefined, 'a branch terminates; branches never merge')
  })
})
