import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchAbout, validateWorkflow, createWorkflow, ApiError } from '../api/client.js'
import { errorKey, reasonKey } from '../api/errors.js'
import { emptyDraft, newReaction, newCondition, indexCatalogue, serialise } from '../builder/model.js'
import ParamField from './ParamField.jsx'

/**
 * M23 — the builder, v0: a form-based list of steps, built entirely from
 * about.json. No connector is named in this file; adding a service to the
 * server makes it appear here with no front-end change, which is what the
 * subject requires ("without hard-coding the catalogue").
 */
export default function Builder() {
  const { t } = useTranslation()
  const [catalogue, setCatalogue] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [result, setResult] = useState(null)   // {ok} | {code, reason, node_id, param}
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchAbout()
      .then((a) => setCatalogue(indexCatalogue(a)))
      .catch((e) => setResult({ code: e instanceof ApiError ? e.code : 'INTERNAL' }))
  }, [])

  const edit = (fn) => setDraft((d) => { const c = structuredClone(d); fn(c); return c })

  // Steps in run order, so a reference picker can know what came before.
  const allNodes = () => [
    ...draft.steps,
    ...(draft.condition ? [draft.condition, ...draft.condition.onTrue, ...draft.condition.onFalse] : []),
  ]
  const findNode = (c, id) => allNodesOf(c).find((n) => n.node_id === id)
  const allNodesOf = (d) => [
    ...d.steps,
    ...(d.condition ? [d.condition, ...d.condition.onTrue, ...d.condition.onFalse] : []),
  ]

  async function check(save) {
    setBusy(true); setResult(null)
    const body = serialise(draft)
    try {
      await validateWorkflow(body)
      if (!save) { setResult({ ok: true }); return }
      const made = await createWorkflow(body)
      setResult({ ok: true, savedId: made.id })
      setDraft(emptyDraft())
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError('INTERNAL', String(err))
      setResult({ code: e.code, ...e.details })
    } finally {
      setBusy(false)
    }
  }

  if (!catalogue) return <p role="status" aria-live="polite">{t('builder.loading')}</p>

  const specOf = (id) => catalogue.byId.get(id)
  const problemFor = (nodeId, paramId) =>
    result && !result.ok && result.node_id === nodeId && result.param === paramId
      ? t(reasonKey(result.reason) ?? errorKey(result.code))
      : null

  const Step = ({ node, options, kindLabel, onRemove, onPick }) => {
    const spec = specOf(node.reaction_id ?? node.expression)
    const bad = result && !result.ok && result.node_id === node.node_id
    return (
      <li className={bad ? 'step bad' : 'step'}>
        <div className="step-head">
          <label htmlFor={`${node.node_id}-c`}>{kindLabel}</label>
          <select id={`${node.node_id}-c`} value={node.reaction_id ?? node.expression ?? ''}
                  onChange={(e) => onPick(e.target.value)}>
            <option value="">—</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.id})</option>)}
          </select>
          <button type="button" onClick={onRemove}>{t('builder.remove')}</button>
          <code className="nid">{node.node_id}</code>
        </div>
        {spec?.params?.map((p) => (
          <ParamField
            key={p.id} draft={draft} catalogue={catalogue} nodeId={node.node_id} spec={p}
            value={node.params[p.id]} problem={problemFor(node.node_id, p.id)}
            onChange={(v) => edit((d) => { findNodeIn(d, node.node_id).params[p.id] = v })}
          />
        ))}
      </li>
    )
  }
  const findNodeIn = (d, id) => allNodesOf(d).find((n) => n.node_id === id)

  const triggerSpec = specOf(draft.trigger.action_id)

  return (
    <section className="card" aria-labelledby="b-h">
      <h2 id="b-h">{t('builder.title')}</h2>

      <label htmlFor="wf-name">{t('builder.name')}</label>
      <input id="wf-name" value={draft.name} onChange={(e) => edit((d) => { d.name = e.target.value })} />

      <h3>{t('builder.when')}</h3>
      <label htmlFor="trig">{t('builder.trigger')}</label>
      <select id="trig" value={draft.trigger.action_id}
              onChange={(e) => edit((d) => { d.trigger.action_id = e.target.value; d.trigger.params = {} })}>
        <option value="">—</option>
        {catalogue.actions.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
      </select>
      {triggerSpec?.params?.map((p) => (
        <ParamField key={p.id} draft={draft} catalogue={catalogue} nodeId="trigger" spec={p}
                    value={draft.trigger.params[p.id]} problem={problemFor('trigger', p.id)}
                    onChange={(v) => edit((d) => { d.trigger.params[p.id] = v })} />
      ))}

      <h3>{t('builder.then')}</h3>
      <ul className="steps">
        {draft.steps.map((s) => (
          <Step key={s.node_id} node={s} options={catalogue.reactions} kindLabel={t('builder.action')}
                onPick={(v) => edit((d) => { const n = findNodeIn(d, s.node_id); n.reaction_id = v; n.params = {} })}
                onRemove={() => edit((d) => { d.steps = d.steps.filter((x) => x.node_id !== s.node_id) })} />
        ))}
      </ul>
      <button type="button" onClick={() => edit((d) => { d.steps.push(newReaction()) })}>
        {t('builder.add_action')}
      </button>

      {/* At most one condition, never nested: the subject's rule, made
          unreachable in the editor rather than merely discouraged. */}
      {!draft.condition ? (
        <button type="button" onClick={() => edit((d) => { d.condition = newCondition() })}>
          {t('builder.add_condition')}
        </button>
      ) : (
        <div className="cond">
          <h3>{t('builder.condition')}</h3>
          <ul className="steps">
            <Step node={draft.condition} options={catalogue.conditions} kindLabel={t('builder.test')}
                  onPick={(v) => edit((d) => { d.condition.expression = v; d.condition.params = {} })}
                  onRemove={() => edit((d) => { d.condition = null })} />
          </ul>
          {['onTrue', 'onFalse'].map((branch) => (
            <div key={branch} className="branch">
              <h4>{t(branch === 'onTrue' ? 'builder.if_true' : 'builder.if_false')}</h4>
              <ul className="steps">
                {draft.condition[branch].map((s) => (
                  <Step key={s.node_id} node={s} options={catalogue.reactions} kindLabel={t('builder.action')}
                        onPick={(v) => edit((d) => { const n = findNodeIn(d, s.node_id); n.reaction_id = v; n.params = {} })}
                        onRemove={() => edit((d) => {
                          d.condition[branch] = d.condition[branch].filter((x) => x.node_id !== s.node_id)
                        })} />
                ))}
              </ul>
              <button type="button" onClick={() => edit((d) => { d.condition[branch].push(newReaction()) })}>
                {t('builder.add_action')}
              </button>
            </div>
          ))}
          <p className="help">{t('builder.branches_end')}</p>
        </div>
      )}

      <div className="actions">
        <button type="button" onClick={() => check(false)} disabled={busy}>{t('builder.check')}</button>
        <button type="button" onClick={() => check(true)} disabled={busy}>{t('builder.save')}</button>
      </div>

      <p role="status" aria-live="polite" className={result && !result.ok ? 'result error' : 'result'}>
        {busy ? t('builder.checking')
          : result?.ok ? (result.savedId ? t('builder.saved') : t('builder.valid'))
          : result ? `${t(reasonKey(result.reason) ?? errorKey(result.code))}${result.node_id ? ` (${result.node_id})` : ''}`
          : ''}
      </p>
    </section>
  )
}
