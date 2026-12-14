import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ApiError, createWorkflow, fetchAbout, getWorkflow, listWorkflows,
  replaceWorkflow, setEnabled, validateWorkflow,
} from '../api/client.js'
import { describeFields, errorKey, reasonKey } from '../api/errors.js'
import { capName, fieldLabel } from '../i18n/catalogue.js'
import {
  emptyDraft, findNode, fromWorkflow, indexCatalogue, newCondition,
  newReaction, serialise, uniqueName,
} from '../builder/model.js'
import useAsync from '../app/useAsync.js'
import { paths } from '../app/paths.js'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import Badge from '../ui/kit/Badge.jsx'
import Switch from '../ui/kit/Switch.jsx'
import Skeleton from '../ui/kit/Skeleton.jsx'
import Dialog from '../ui/kit/Dialog.jsx'
import { Field, Input, Select } from '../ui/kit/Field.jsx'
import { useToast } from '../ui/kit/Toast.jsx'
import StepCard from '../ui/builder/StepCard.jsx'
import ParamField from '../ui/builder/ParamField.jsx'

/**
 * M23 — the workflow editor.
 *
 * The canvas states the subject's structural rule instead of describing it:
 * steps dock onto one rail in run order, and the single condition forks it
 * into two rails that each end. There is no interaction here that can draw a
 * merge, a second condition or a nested one.
 *
 * It is still the SERVER that decides. POST /workflows/validate runs exactly
 * the validation POST /workflows performs and writes nothing, so the editor
 * can answer immediately without the rules existing twice — a rule enforced
 * only in the browser is a rule the Android client does not have.
 *
 * Nothing in this file names a connector: the whole catalogue comes from
 * about.json at runtime, which is what the subject requires.
 */
export default function WorkflowEditor() {
  const { t } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()
  const { id } = useParams()
  const isNew = !id

  const about = useAsync(() => fetchAbout(), [])
  const existing = useAsync(() => getWorkflow(id), [id], { enabled: !isNew })

  const [draft, setDraft] = useState(emptyDraft)
  const [enabled, setEnabledState] = useState(false)
  const [selected, setSelected] = useState('trigger')
  const [problem, setProblem] = useState(null)   // { code, reason, node_id, param }
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)
  const [valid, setValid] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(null)
  const dirty = useRef(false)

  // Load an existing workflow into the editor's shape. fromWorkflow is the
  // exact inverse of serialise, so opening and saving without a change is a
  // no-op on the wire.
  useEffect(() => {
    if (isNew || !existing.data) return
    setDraft(fromWorkflow(existing.data))
    setEnabledState(Boolean(existing.data.enabled))
    dirty.current = false
  }, [isNew, existing.data])

  const catalogue = useMemo(
    () => (about.data ? indexCatalogue(about.data) : null),
    [about.data],
  )

  const edit = useCallback((fn) => {
    dirty.current = true
    setValid(false)
    setDraft((d) => { const c = structuredClone(d); fn(c); return c })
  }, [])

  const specOf = useCallback((cid) => catalogue?.byId.get(cid), [catalogue])

  /** A one-line read of what a step is configured to do. */
  const summarise = useCallback((node) => {
    const spec = specOf(node.reaction_id ?? node.expression ?? node.action_id)
    const entries = Object.entries(node.params ?? {}).filter(([, v]) => v !== '' && v != null)
    if (!spec || entries.length === 0) return null
    // The parameter's own name, not its wire id: a card that says
    // "subject_contains: invoice" is showing a French user a column name.
    return entries.slice(0, 3).map(([k, v]) => `${fieldLabel(t, k)}: ${v}`).join('  ·  ')
  }, [specOf, t])

  /**
   * What goes on a step's badge after its role: "TRIGGER • NEW MAIL RECEIVED".
   *
   * It used to be built by uppercasing the tail of the id, which is how a
   * French user ended up reading "NEW MAIL" on every card. The catalogue
   * answers in the active language and falls back to the server's own name.
   */
  const componentShortName = useCallback((cid) => (
    cid ? capName(t, cid, specOf(cid)?.name).toUpperCase() : ''
  ), [specOf, t])

  const problemFor = useCallback((nodeId, paramId) => (
    problem && problem.node_id === nodeId && problem.param === paramId
      ? t(reasonKey(problem.reason) ?? errorKey(problem.code))
      : null
  ), [problem, t])

  const nodeHasProblem = (nodeId) => Boolean(problem && problem.node_id === nodeId)

  // --- server round trips --------------------------------------------------

  /**
   * One place where a refusal becomes something on screen.
   *
   * When the server names the step at fault, the editor selects it, marks
   * its card and puts the message under the parameter — and says nothing in
   * a toast. Saying the same sentence in a banner, on a field AND in a
   * toast reads as three problems. A toast is for a failure with nowhere
   * to point.
   */
  function report(err) {
    const e = err instanceof ApiError ? err : new ApiError('INTERNAL', String(err))
    setProblem({ code: e.code, ...e.details })
    if (e.details?.node_id) {
      setSelected(e.details.node_id)
    } else {
      // A refusal with no node to point at still has to say WHERE to look.
      // VALIDATION_FAILED carries the offending paths, so they are named
      // rather than swallowed behind "some of what you entered is not
      // valid", which tells the user nothing they can act on.
      const where = describeFields(e.details?.fields, {
        step: (n) => t('builder.step_n', { n }),
        trigger: t('builder.trigger'),
        // The field names in a server refusal are wire ids too.
        humanise: (id) => fieldLabel(t, id),
      })
      const base = t(reasonKey(e.details?.reason) ?? errorKey(e.code))
      toast.error(
        where.length
          ? `${base} ${t('errors.check_these', { fields: where.join(', ') })}`
          : base,
      )
    }
  }

  async function check() {
    setChecking(true); setProblem(null)
    try {
      await validateWorkflow(serialise(draft))
      setValid(true)
      toast.ok(t('builder.valid'))
      return true
    } catch (err) {
      report(err)
      return false
    } finally {
      setChecking(false)
    }
  }

  async function save() {
    setSaving(true); setProblem(null)
    const body = serialise(draft)
    try {
      // Two workflows with one name are two rows nobody can tell apart in
      // the list, and the list is how you find the one to edit or switch
      // off. The second becomes "<name> 2".
      //
      // Asked at save rather than while typing: renaming under the cursor
      // as someone types the name they wanted is worse than telling them
      // afterwards what it became. The server does not enforce this, so a
      // failure to list is not a reason to refuse the save.
      try {
        const existing = await listWorkflows()
        const taken = existing?.items ?? existing ?? []
        const free = uniqueName(body.name, taken, { exceptId: isNew ? undefined : id })
        if (free !== body.name) {
          body.name = free
          edit((d) => { d.name = free })
          toast.info(t('builder.renamed', { name: free }))
        }
      } catch {
        // Listing failed; save the name as typed rather than block on it.
      }

      if (isNew) {
        const made = await createWorkflow(body)
        dirty.current = false
        toast.ok(t('builder.saved'))
        navigate(paths.workflow(made.id), { replace: true })
      } else {
        // serialise() says enabled: false, which is right for a new
        // workflow and wrong here: saving an edit must not switch it off
        // behind a switch that still reads "On".
        body.enabled = enabled
        const updated = await replaceWorkflow(id, body)
        setDraft(fromWorkflow(updated))
        setEnabledState(Boolean(updated.enabled))
        dirty.current = false
        toast.ok(t('builder.updated'))
      }
      setValid(true)
    } catch (err) {
      report(err)
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(wanted) {
    const before = enabled
    setEnabledState(wanted)
    try {
      const updated = await setEnabled(id, wanted)
      setEnabledState(updated.enabled)
      toast.ok(t(wanted ? 'builder.turned_on' : 'builder.turned_off'))
    } catch (err) {
      setEnabledState(before)
      toast.error(t(errorKey(err instanceof ApiError ? err.code : 'INTERNAL')))
    }
  }

  // --- loading / failure ---------------------------------------------------
  if (about.loading || existing.loading) {
    return (
      <>
        <div className="page-head"><div className="grow"><h1 className="page-title">{t('builder.title')}</h1></div></div>
        <Skeleton rows={4} height={64} label={t('builder.loading')} />
      </>
    )
  }
  if (about.code || existing.code) {
    const code = about.code ?? existing.code
    return (
      <>
        <div className="page-head"><div className="grow"><h1 className="page-title">{t('builder.title')}</h1></div></div>
        <div className="alert alert-danger" role="alert">
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">{t(errorKey(code))}</span>
          <button type="button" className="link" onClick={() => { about.reload(); if (!isNew) existing.reload() }}>
            {t('common.retry')}
          </button>
        </div>
      </>
    )
  }

  const selectedNode = findNode(draft, selected)
  const triggerSpec = specOf(draft.trigger.action_id)

  const reactionsOf = (list, remove) => list.map((s) => (
    <StepCard
      key={s.node_id} kind="action" nodeId={s.node_id}
      role={t('builder.action')}
      title={specOf(s.reaction_id)?.name}
      summary={summarise(s)}
      typeLabel={`${t('builder.action').toUpperCase()} • ${componentShortName(s.reaction_id)}`}
      confidence={s.confidence}
      selected={selected === s.node_id}
      invalid={nodeHasProblem(s.node_id)}
      onSelect={() => setSelected(s.node_id)}
      onRemove={() => { edit(remove(s)); if (selected === s.node_id) setSelected('trigger') }}
      removeLabel={t('builder.remove_step', { name: capName(t, s.reaction_id, specOf(s.reaction_id)?.name) || s.node_id })}
    />
  ))

  return (
    <>
      <div className="page-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <h1 className="page-title">{isNew ? t('workflows.new') : t('workflows.edit')}</h1>
          <p className="page-sub">{t('builder.lead')}</p>
        </div>
        <div className="page-actions">
          {!isNew && (
            <div className="row" style={{ gap: 'var(--space-2)' }}>
              <Switch checked={enabled} onChange={toggleEnabled}
                      label={t(enabled ? 'builder.turn_off' : 'builder.turn_on')} />
              <span className="text-sm muted">{t(enabled ? 'workflows.on' : 'workflows.off')}</span>
            </div>
          )}
          <Button icon={valid ? 'check' : undefined} busy={checking} onClick={check}>
            {t('builder.check')}
          </Button>
          <Button variant="primary" busy={saving} onClick={save}
                  disabled={!draft.name.trim() || !draft.trigger.action_id}>
            {isNew ? t('builder.save') : t('common.save_changes')}
          </Button>
        </div>
      </div>

      {problem && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 'var(--space-5)' }}>
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">
            {t(reasonKey(problem.reason) ?? errorKey(problem.code))}
            {problem.node_id && (
              <> <code className="mono">{problem.param ? `${problem.node_id}.${problem.param}` : problem.node_id}</code></>
            )}
          </span>
        </div>
      )}

      <div className="wf">
        <div>
          <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="card-body">
              <Field id="wf-name" label={t('builder.name')} required hint={t('builder.required')}
                     help={t('builder.name_help')}>
                {(p) => (
                  <Input {...p} value={draft.name} maxLength={100}
                         placeholder={t('builder.name_placeholder')}
                         onChange={(e) => edit((d) => { d.name = e.target.value })} />
                )}
              </Field>
            </div>
          </div>

          {/* ---- the rail ---- */}
          <div className="run">
            <div className="steps">
              <StepCard
                kind="trigger" nodeId={draft.trigger.node_id}
                role={t('builder.when')}
                title={triggerSpec?.name}
                summary={summarise(draft.trigger)}
                typeLabel={`${t('builder.trigger').toUpperCase()} • ${componentShortName(draft.trigger.action_id)}`}
                confidence={draft.trigger.confidence}
                selected={selected === 'trigger'}
                invalid={nodeHasProblem('trigger')}
                onSelect={() => setSelected('trigger')}
              />

              {reactionsOf(draft.steps, (s) => (d) => {
                d.steps = d.steps.filter((x) => x.node_id !== s.node_id)
              })}

              {/* The add button sits where the new step will actually go. The
                  condition is always last on the main run, so when there is
                  one the button belongs above it, not below. */}
              {draft.condition && <AddAction onClick={() => edit((d) => { d.steps.push(newReaction()) })} />}

              {draft.condition && (
                <StepCard
                  kind="condition" nodeId={draft.condition.node_id}
                  role={t('builder.condition')}
                  title={specOf(draft.condition.expression)?.name}
                  summary={summarise(draft.condition)}
                  typeLabel={`${t('builder.condition').toUpperCase()} • ${componentShortName(draft.condition.expression)}`}
                  confidence={draft.condition.confidence}
                  selected={selected === draft.condition.node_id}
                  invalid={nodeHasProblem(draft.condition.node_id)}
                  onSelect={() => setSelected(draft.condition.node_id)}
                  onRemove={() => { edit((d) => { d.condition = null }); setSelected('trigger') }}
                  removeLabel={t('builder.remove_condition')}
                />
              )}
            </div>

            <div className="add-row">
              {!draft.condition && (
                <AddAction onClick={() => edit((d) => { d.steps.push(newReaction()) })} />
              )}
              {/* At most one condition, never nested: the rule is made
                  unreachable in the editor rather than merely discouraged. */}
              {!draft.condition && (
                <button type="button" className="add-step"
                        onClick={() => edit((d) => { d.condition = newCondition() })}>
                  <Icon name="condition" size={14} />{t('builder.add_condition')}
                </button>
              )}
            </div>
          </div>

          {/* ---- the fork ---- */}
          {draft.condition && (
            <div className="fork">
              <div className="branches">
                {[['onTrue', 'true', 'builder.if_true'], ['onFalse', 'false', 'builder.if_false']].map(
                  ([branch, outcome, label]) => (
                    <div className="branch" key={branch} data-outcome={outcome}>
                      <p className="branch-head">
                        <span className="branch-glyph" aria-hidden="true" />
                        {t(label)}
                      </p>
                      <div className="steps">
                        {reactionsOf(draft.condition[branch], (s) => (d) => {
                          d.condition[branch] = d.condition[branch].filter((x) => x.node_id !== s.node_id)
                        })}
                      </div>
                      <div className="add-row">
                        <AddAction onClick={() => edit((d) => { d.condition[branch].push(newReaction()) })} />
                      </div>
                      <p className="branch-ends">{t('builder.branch_ends')}</p>
                    </div>
                  ))}
              </div>
              <p className="text-xs muted" style={{ marginTop: 'var(--space-4)' }}>
                {t('builder.branches_end')}
              </p>
            </div>
          )}
        </div>

        {/* ---- the inspector ---- */}
        <aside className="inspector" aria-label={t('builder.inspector')}>
          {!selectedNode ? (
            <div className="inspector-empty">
              <p className="text-sm muted">{t('builder.select_a_step')}</p>
            </div>
          ) : (
            <Inspector
              node={selectedNode} draft={draft} catalogue={catalogue} specOf={specOf}
              edit={edit} problemFor={problemFor}
            />
          )}
        </aside>
      </div>

      <Dialog open={Boolean(confirmLeave)} onClose={() => setConfirmLeave(null)}
              title={t('builder.unsaved_title')} labelClose={t('common.close')}
              footer={<Button onClick={() => setConfirmLeave(null)}>{t('common.cancel')}</Button>}>
        {t('builder.unsaved_body')}
      </Dialog>
    </>
  )
}

/** The one button that adds a reaction, wherever it is offered. */
function AddAction({ onClick }) {
  const { t } = useTranslation()
  return (
    <button type="button" className="add-step" onClick={onClick}>
      <Icon name="plus" size={14} />{t('builder.add_action')}
    </button>
  )
}

/** Configuration of whichever step is selected. */
function Inspector({ node, draft, catalogue, specOf, edit, problemFor }) {
  const { t } = useTranslation()
  const isTrigger = node.node_id === 'trigger'
  const isCondition = node.kind === 'condition'
  const componentId = node.action_id ?? node.reaction_id ?? node.expression ?? ''
  const spec = specOf(componentId)

  const options = isTrigger ? catalogue.actions : isCondition ? catalogue.conditions : catalogue.reactions
  const roleLabel = isTrigger ? t('builder.trigger') : isCondition ? t('builder.test') : t('builder.action')

  const pick = (value) => edit((d) => {
    const n = findNode(d, node.node_id)
    if (isTrigger) n.action_id = value
    else if (isCondition) n.expression = value
    else n.reaction_id = value
    n.params = {}
  })

  return (
    <>
      <div className="inspector-head">
        <span className="step-ico" aria-hidden="true">
          <Icon name={isTrigger ? 'trigger' : isCondition ? 'condition' : 'action'} size={16} />
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <p className="step-role">{roleLabel}</p>
          <h2 className="card-title truncate">
            {spec ? capName(t, componentId, spec.name) : t('builder.not_chosen')}
          </h2>
        </div>
        <code className="mono text-xs muted">{node.node_id}</code>
      </div>

      <div className="inspector-body stack" style={{ gap: 'var(--space-5)' }}>
        <Field id={`${node.node_id}-component`} label={roleLabel} required hint={t('builder.required')}
               help={spec?.description}>
          {(p) => (
            <Select {...p} value={componentId} onChange={(e) => pick(e.target.value)}>
              <option value="">{t('builder.choose')}</option>
              {/* An Action the server cannot poll will never fire: the
                  workflow saves, enables, and then sits at "Never run" for
                  ever. Offering it is worse than hiding it, so it is listed
                  but unselectable and says why.

                  `pollable` is absent on a server that does not publish it
                  yet, and absent is treated as usable — the field is a new
                  one and its absence must not disable every trigger. */}
              {options.map((o) => (
                <option key={o.id} value={o.id} disabled={o.pollable === false}>
                  {o.pollable === false
                    ? `${capName(t, o.id, o.name)} — ${t('builder.not_available_yet')}`
                    : capName(t, o.id, o.name)}
                </option>
              ))}
            </Select>
          )}
        </Field>

        {/* A workflow saved before the Action was known to be a stub still
            holds it, so the warning has to appear for the chosen value too,
            not only in the list. */}
        {isTrigger && spec?.pollable === false && (
          <p className="field-help" role="status" style={{ color: 'var(--warn)' }}>
            {t('builder.trigger_never_fires')}
          </p>
        )}

        {spec && (
          <>
            <hr className="divider" />
            {spec.params.length === 0 ? (
              <p className="text-sm muted">{t('builder.no_params')}</p>
            ) : (
              <div className="params">
                {spec.params.map((p) => (
                  <ParamField
                    key={p.id} draft={draft} catalogue={catalogue} nodeId={node.node_id} spec={p}
                    value={node.params[p.id]} problem={problemFor(node.node_id, p.id)}
                    onChange={(v) => edit((d) => { findNode(d, node.node_id).params[p.id] = v })}
                  />
                ))}
              </div>
            )}

            {/* What this step makes available to the ones after it. */}
            {spec.publishes?.length > 0 && (
              <div>
                <p className="field-label">{t('builder.publishes')}</p>
                <p className="field-help" style={{ marginBottom: 'var(--space-2)' }}>{t('builder.publishes_help')}</p>
                <div className="svc-caps">
                  {spec.publishes.map((pub) => (
                    /* Read as English, with the machine name on hover. A user
                       building an automation is not reading an API. */
                    <span className="cap" key={pub.id} title={`${pub.id} (${pub.type})`}>
                      {fieldLabel(t, pub.id)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="inspector-foot">
        <Badge icon={isTrigger ? 'trigger' : isCondition ? 'condition' : 'action'}>
          <code className="mono">{componentId || '—'}</code>
        </Badge>
      </div>
    </>
  )
}
