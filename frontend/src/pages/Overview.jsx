import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { listRuns, listServices, listWorkflows } from '../api/client.js'
import { errorKey } from '../api/errors.js'
import useAsync from '../app/useAsync.js'
import { paths } from '../app/paths.js'
import { formatNumber, formatRelative } from '../app/format.js'
import Icon from '../ui/kit/Icon.jsx'
import Badge, { RUN_TONE } from '../ui/kit/Badge.jsx'
import EmptyState from '../ui/kit/EmptyState.jsx'
import Skeleton from '../ui/kit/Skeleton.jsx'

/**
 * The overview.
 *
 * Every figure here is COUNTED from what the API returned — there is no
 * endpoint that reports statistics, so the page derives them from the
 * workflows and runs it already loaded rather than inventing a number or
 * drawing a chart of data nobody has.
 */
export default function Overview() {
  const { t, i18n } = useTranslation()

  const wf = useAsync(() => listWorkflows(), [])
  const runs = useAsync(() => listRuns(), [])
  const svc = useAsync(() => listServices(), [])

  const workflows = wf.data?.items ?? []
  const allRuns = runs.data?.items ?? []
  const services = svc.data?.items ?? []

  const stats = [
    { key: 'stats.workflows', value: workflows.length, icon: 'workflows', to: '/workflows' },
    { key: 'stats.active', value: workflows.filter((w) => w.enabled).length, icon: 'ok', to: '/workflows' },
    { key: 'stats.connected', value: services.filter((s) => s.connected).length, icon: 'services', to: '/services',
      foot: t('stats.of_total', { total: services.length }) },
    { key: 'stats.failed_runs', value: allRuns.filter((r) => r.status === 'failed').length, icon: 'alert', to: '/runs',
      foot: t('stats.of_runs', { total: allRuns.length }) },
  ]

  const recentRuns = allRuns.slice(0, 6)
  const recentWorkflows = [...workflows]
    .sort((a, b) => new Date(b.updated_at ?? 0) - new Date(a.updated_at ?? 0))
    .slice(0, 5)

  const loading = wf.loading || runs.loading || svc.loading
  const failedCode = wf.code ?? runs.code ?? svc.code

  return (
    <>
      <div className="page-head">
        <div className="grow">
          {/* The heading names the page. Who is signed in is status, not a
              title, and it is already in the sidebar. */}
          <h1 className="page-title">{t('nav.overview')}</h1>
          <p className="page-sub">{t('overview.lead')}</p>
        </div>
        <div className="page-actions">
          {/* A navigation is a link, not a button wrapped around one: the
              browser's own middle-click, open-in-new-tab and focus order
              all depend on it being an anchor. */}
          <Link to={paths.newWorkflow} className="btn btn-primary">
            <Icon name="plus" size={16} />
            {t('workflows.new')}
          </Link>
        </div>
      </div>

      {failedCode && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 'var(--space-5)' }}>
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">{t(errorKey(failedCode))}</span>
          <button type="button" className="link" onClick={() => { wf.reload(); runs.reload(); svc.reload() }}>
            {t('common.retry')}
          </button>
        </div>
      )}

      <section className="section" aria-label={t('overview.summary')}>
        {loading ? (
          <div className="stats">
            {stats.map((s) => <div key={s.key} className="skeleton" style={{ height: 88 }} />)}
          </div>
        ) : (
          <div className="stats">
            {stats.map((s) => (
              <Link key={s.key} to={s.to} className="stat" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="stat-label"><span className="stat-icon"><Icon name={s.icon} size={15} /></span>{t(s.key)}</span>
                <span className="stat-value">{formatNumber(s.value, i18n.language)}</span>
                {s.foot && <span className="stat-foot">{s.foot}</span>}
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid-2" style={{ marginTop: 'var(--space-6)' }}>
        <section className="card" aria-labelledby="ov-wf">
          <div className="card-head">
            <h2 className="card-title grow" id="ov-wf">{t('overview.recent_workflows')}</h2>
            <Link className="link text-sm" to={paths.workflows}>{t('common.view_all')}</Link>
          </div>
          {wf.loading ? (
            <div className="card-body"><Skeleton rows={3} height={36} label={t('common.loading')} /></div>
          ) : recentWorkflows.length === 0 ? (
            <EmptyState icon="workflows" title={t('workflows.empty_title')} text={t('workflows.empty_text')}
                        action={<Link className="btn btn-primary" to={paths.newWorkflow}>{t('workflows.new')}</Link>} />
          ) : (
            <ul className="list">
              {recentWorkflows.map((w) => (
                <li key={w.id}>
                  <Link to={paths.workflow(w.id)} className="list-item" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className="grow truncate" style={{ fontWeight: 'var(--weight-medium)' }}>{w.name}</span>
                    <Badge tone={w.enabled ? 'ok' : 'neutral'} icon={w.enabled ? 'ok' : 'skip'}>
                      {t(w.enabled ? 'workflows.on' : 'workflows.off')}
                    </Badge>
                    <Icon name="chevronRight" size={15} className="muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="ov-runs">
          <div className="card-head">
            <h2 className="card-title grow" id="ov-runs">{t('overview.recent_runs')}</h2>
            <Link className="link text-sm" to={paths.runs}>{t('common.view_all')}</Link>
          </div>
          {runs.loading ? (
            <div className="card-body"><Skeleton rows={3} height={36} label={t('common.loading')} /></div>
          ) : recentRuns.length === 0 ? (
            <EmptyState icon="runs" title={t('runs.empty_title')} text={t('runs.empty_text')} />
          ) : (
            <ul className="list">
              {recentRuns.map((r) => {
                const tone = RUN_TONE[r.status] ?? { tone: 'neutral', icon: 'info' }
                const w = workflows.find((x) => x.id === r.workflow_id)
                return (
                  <li key={r.id}>
                    <div className="list-item">
                      <span className="grow truncate">{w?.name ?? t('runs.unknown_workflow')}</span>
                      <span className="text-xs muted">{formatRelative(r.started_at, i18n.language)}</span>
                      <Badge tone={tone.tone} icon={tone.icon}>{t(`runs.status.${r.status}`)}</Badge>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
