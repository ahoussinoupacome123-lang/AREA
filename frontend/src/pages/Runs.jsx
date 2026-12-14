import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { listRuns, listWorkflows } from '../api/client.js'
import { errorKey } from '../api/errors.js'
import useAsync from '../app/useAsync.js'
import { formatDateTime, formatDuration, formatRelative } from '../app/format.js'
import Icon from '../ui/kit/Icon.jsx'
import Badge, { RUN_TONE } from '../ui/kit/Badge.jsx'
import Button from '../ui/kit/Button.jsx'
import EmptyState from '../ui/kit/EmptyState.jsx'
import Skeleton from '../ui/kit/Skeleton.jsx'
import { Select } from '../ui/kit/Field.jsx'

const OUTCOME_ICON = { success: 'ok', failed: 'alert', skipped: 'skip' }

/** See the note in Services.jsx: a literal inside get()/set() trips the
    i18n checker's `t('…')` scan. */
const Q_WORKFLOW = 'workflow'

/**
 * Execution history.
 *
 * The server has no `GET /runs/:id`, so the detail is rendered from the run
 * object the list already carries — it includes the per-node outcomes, in
 * execution order, with the attempt count ENG-RETRY produces.
 */
export default function Runs() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const workflowFilter = params.get(Q_WORKFLOW) ?? ''
  const [open, setOpen] = useState(null)

  const wf = useAsync(() => listWorkflows(), [])
  const runs = useAsync(() => listRuns(workflowFilter || undefined), [workflowFilter])

  const workflows = wf.data?.items ?? []
  const items = runs.data?.items ?? []
  const nameOf = useMemo(
    () => new Map(workflows.map((w) => [w.id, w.name])),
    [workflows],
  )

  const setFilter = (id) => {
    const next = new URLSearchParams(params)
    if (id) next.set(Q_WORKFLOW, id); else next.delete(Q_WORKFLOW)
    setParams(next, { replace: true })
    setOpen(null)
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">{t('nav.runs')}</h1>
          <p className="page-sub">{t('runs.lead')}</p>
        </div>
      </div>

      {runs.code && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 'var(--space-5)' }}>
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">{t(errorKey(runs.code))}</span>
          <button type="button" className="link" onClick={runs.reload}>{t('common.retry')}</button>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <label className="text-sm muted" htmlFor="run-filter">{t('runs.filter')}</label>
          <Select id="run-filter" value={workflowFilter} onChange={(e) => setFilter(e.target.value)}
                  style={{ width: 'auto', maxWidth: 280 }}>
            <option value="">{t('runs.all_workflows')}</option>
            {workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
          <span className="text-xs muted" style={{ marginLeft: 'auto' }} role="status">
            {t('runs.count', { count: items.length })}
          </span>
        </div>

        {runs.loading ? (
          <div className="card-body"><Skeleton rows={5} height={44} label={t('common.loading')} /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="runs" title={t('runs.empty_title')}
                      text={workflowFilter ? t('runs.empty_filtered') : t('runs.empty_text')}
                      action={workflowFilter
                        ? <Button onClick={() => setFilter('')}>{t('runs.all_workflows')}</Button>
                        : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">{t('runs.table_caption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('runs.col_workflow')}</th>
                  <th scope="col">{t('runs.col_status')}</th>
                  <th scope="col">{t('runs.col_started')}</th>
                  <th scope="col" className="col-secondary">{t('runs.col_duration')}</th>
                  <th scope="col"><span className="sr-only">{t('common.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const tone = RUN_TONE[r.status] ?? { tone: 'neutral', icon: 'info' }
                  const duration = formatDuration(r.started_at, r.finished_at, i18n.language)
                  const expanded = open === r.id
                  const failed = (r.nodes ?? []).find((n) => n.outcome === 'failed')
                  return (
                    <RunRow key={r.id} run={r} expanded={expanded} tone={tone} duration={duration}
                            failed={failed} name={nameOf.get(r.workflow_id)}
                            onToggle={() => setOpen(expanded ? null : r.id)} />
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function RunRow({ run, expanded, tone, duration, failed, name, onToggle }) {
  const { t, i18n } = useTranslation()
  const panelId = `run-${run.id}`
  return (
    <>
      <tr>
        <td>
          <span className="row-link">{name ?? t('runs.unknown_workflow')}</span>
          <div className="text-xs muted mono">{run.id.slice(0, 8)}</div>
        </td>
        <td>
          <Badge tone={tone.tone} icon={tone.icon}>{t(`runs.status.${run.status}`)}</Badge>
          {/* A failure names the step, because "it failed" is not actionable. */}
          {failed && (
            <div className="text-xs muted" style={{ marginTop: 2 }}>
              {t('runs.failed_at', { node: failed.node_id })}
            </div>
          )}
        </td>
        <td>
          <div>{formatRelative(run.started_at, i18n.language)}</div>
          <div className="text-xs muted">{formatDateTime(run.started_at, i18n.language)}</div>
        </td>
        <td className="text-sm col-secondary">
          {duration ?? <span className="muted">{run.status === 'running' ? t('runs.in_progress') : '—'}</span>}
        </td>
        <td className="cell-actions">
          <Button size="sm" variant="ghost" onClick={onToggle}
                  aria-expanded={expanded} aria-controls={panelId}
                  iconEnd={expanded ? 'chevronDown' : 'chevronRight'}>
            {t('runs.steps')}
          </Button>
        </td>
      </tr>
      {expanded && (
        <tr id={panelId}>
          <td colSpan={5} style={{ background: 'var(--surface-2)' }}>
            <h3 className="text-sm" style={{ marginBottom: 'var(--space-2)' }}>{t('runs.detail_title')}</h3>
            {(run.nodes ?? []).length === 0 ? (
              <p className="text-sm muted">{t('runs.no_steps')}</p>
            ) : (
              <ol className="outcome-list">
                {run.nodes.map((n, i) => (
                  <li className="outcome" key={`${n.node_id}-${i}`} data-outcome={n.outcome}>
                    <span className="outcome-ico"><Icon name={OUTCOME_ICON[n.outcome] ?? 'info'} size={16} /></span>
                    <span className="grow">
                      <span className="outcome-id">{n.node_id}</span>
                      <span className="text-sm" style={{ marginLeft: 8 }}>{t(`runs.outcome.${n.outcome}`)}</span>
                      {/* Only safe, coded information — never a raw server message. */}
                      {n.error_code && (
                        <span className="text-xs" style={{ color: 'var(--danger)', marginLeft: 8 }}>
                          {t(errorKey(n.error_code))}
                        </span>
                      )}
                    </span>
                    {n.attempts > 1 && (
                      <Badge tone="warn" icon="running">{t('runs.attempts', { count: n.attempts })}</Badge>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </td>
        </tr>
      )}
    </>
  )
}
