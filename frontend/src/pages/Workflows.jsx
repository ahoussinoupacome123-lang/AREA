import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { deleteWorkflow, listWorkflows, setEnabled, ApiError } from '../api/client.js'
import { errorKey } from '../api/errors.js'
import useAsync from '../app/useAsync.js'
import { paths } from '../app/paths.js'
import { formatRelative } from '../app/format.js'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import Badge, { RUN_TONE } from '../ui/kit/Badge.jsx'
import Switch from '../ui/kit/Switch.jsx'
import Menu, { MenuItem } from '../ui/kit/Menu.jsx'
import Dialog from '../ui/kit/Dialog.jsx'
import EmptyState from '../ui/kit/EmptyState.jsx'
import Skeleton from '../ui/kit/Skeleton.jsx'
import { Input } from '../ui/kit/Field.jsx'
import { useToast } from '../ui/kit/Toast.jsx'

export default function Workflows() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { data, loading, code, reload, set } = useAsync(() => listWorkflows(), [])
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(null)   // id being toggled
  const [confirm, setConfirm] = useState(null)   // workflow awaiting deletion
  const [deleting, setDeleting] = useState(false)

  const items = data?.items ?? []
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? items.filter((w) => w.name.toLowerCase().includes(q)) : items
  }, [items, query])

  /**
   * Optimistic with a rollback: the switch moves now, and springs back if
   * the server refuses — enabling needs every service of the workflow
   * connected, and SERVICE_NOT_CONNECTED is the common answer.
   */
  async function toggle(w, wanted) {
    setPending(w.id)
    const before = items
    set((d) => ({ ...d, items: d.items.map((x) => (x.id === w.id ? { ...x, enabled: wanted } : x)) }))
    try {
      const updated = await setEnabled(w.id, wanted)
      set((d) => ({ ...d, items: d.items.map((x) => (x.id === w.id ? updated : x)) }))
      toast.ok(t(wanted ? 'workflows.enabled_toast' : 'workflows.disabled_toast', { name: w.name }))
    } catch (err) {
      set((d) => ({ ...d, items: before }))
      const code = err instanceof ApiError ? err.code : 'INTERNAL'
      // The server names the services it is missing, so the message can say
      // what to do about it instead of only what went wrong.
      const missing = code === 'SERVICE_NOT_CONNECTED' ? (err.details?.services ?? []) : []
      toast.error(missing.length
        ? `${t(errorKey(code))} ${t('workflows.connect_first', { services: missing.join(', ') })}`
        : t(errorKey(code)))
    } finally {
      setPending(null)
    }
  }

  async function reallyDelete() {
    setDeleting(true)
    try {
      await deleteWorkflow(confirm.id)
      set((d) => ({ ...d, items: d.items.filter((x) => x.id !== confirm.id) }))
      toast.ok(t('workflows.deleted_toast', { name: confirm.name }))
      setConfirm(null)
    } catch (err) {
      toast.error(t(errorKey(err instanceof ApiError ? err.code : 'INTERNAL')))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">{t('nav.workflows')}</h1>
          <p className="page-sub">{t('workflows.lead')}</p>
        </div>
        <div className="page-actions">
          <Link to={paths.newWorkflow} className="btn btn-primary">
            <Icon name="plus" size={16} />{t('workflows.new')}
          </Link>
        </div>
      </div>

      {code && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 'var(--space-5)' }}>
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">{t(errorKey(code))}</span>
          <button type="button" className="link" onClick={reload}>{t('common.retry')}</button>
        </div>
      )}

      <div className="card">
        {items.length > 0 && (
          <div className="card-head">
            <div style={{ position: 'relative', maxWidth: 320, width: '100%' }}>
              <label className="sr-only" htmlFor="wf-search">{t('workflows.search')}</label>
              <Input id="wf-search" type="search" placeholder={t('workflows.search')}
                     value={query} onChange={(e) => setQuery(e.target.value)}
                     style={{ paddingLeft: 30 }} />
              <Icon name="search" size={15} className="muted"
                    style={{ position: 'absolute', left: 9, top: 8, pointerEvents: 'none' }} />
            </div>
            <span className="text-xs muted" style={{ marginLeft: 'auto' }} role="status">
              {t('workflows.count', { count: shown.length })}
            </span>
          </div>
        )}

        {loading ? (
          <div className="card-body"><Skeleton rows={4} height={44} label={t('common.loading')} /></div>
        ) : items.length === 0 ? (
          <EmptyState
            icon="workflows" title={t('workflows.empty_title')} text={t('workflows.empty_text')}
            action={<Link to={paths.newWorkflow} className="btn btn-primary">{t('workflows.new')}</Link>} />
        ) : shown.length === 0 ? (
          <EmptyState icon="search" title={t('workflows.no_match_title')}
                      text={t('workflows.no_match_text', { query })}
                      action={<Button onClick={() => setQuery('')}>{t('workflows.clear_search')}</Button>} />
        ) : (
          <div className="table-wrap">
            <table className="table table-rows">
              <caption className="sr-only">{t('workflows.table_caption')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('workflows.col_name')}</th>
                  <th scope="col" className="col-secondary">{t('workflows.col_last_run')}</th>
                  <th scope="col" className="col-secondary">{t('workflows.col_updated')}</th>
                  <th scope="col">{t('workflows.col_state')}</th>
                  <th scope="col"><span className="sr-only">{t('common.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((w) => {
                  const tone = w.last_run ? (RUN_TONE[w.last_run.status] ?? null) : null
                  return (
                    <tr key={w.id}>
                      <td>
                        <Link to={paths.workflow(w.id)} className="row-link">{w.name}</Link>
                        <div className="text-xs muted">{t('workflows.steps_count', { count: (w.nodes ?? []).length })}</div>
                      </td>
                      <td className="col-secondary">
                        {tone ? (
                          <Badge tone={tone.tone} icon={tone.icon}>{t(`runs.status.${w.last_run.status}`)}</Badge>
                        ) : (
                          <span className="text-xs muted">{t('runs.never')}</span>
                        )}
                      </td>
                      <td className="text-xs muted col-secondary">{formatRelative(w.updated_at, i18n.language)}</td>
                      <td>
                        <div className="row" style={{ gap: 'var(--space-2)' }}>
                          <Switch checked={w.enabled} busy={pending === w.id}
                                  label={t(w.enabled ? 'workflows.disable_named' : 'workflows.enable_named', { name: w.name })}
                                  onChange={(v) => toggle(w, v)} />
                          <span className="text-xs muted">{t(w.enabled ? 'workflows.on' : 'workflows.off')}</span>
                        </div>
                      </td>
                      <td className="cell-actions">
                        <Menu trigger={(props) => (
                          <button type="button" className="btn btn-ghost btn-sm btn-icon"
                                  aria-label={t('workflows.actions_for', { name: w.name })} {...props}>
                            <Icon name="more" size={16} />
                          </button>
                        )}>
                          <MenuItem as={Link} to={paths.workflow(w.id)} icon={<Icon name="edit" size={15} />}>
                            {t('common.edit')}
                          </MenuItem>
                          <MenuItem as={Link} to={paths.runsFor(w.id)} icon={<Icon name="runs" size={15} />}>
                            {t('workflows.view_runs')}
                          </MenuItem>
                          <div className="menu-sep" />
                          <MenuItem danger icon={<Icon name="trash" size={15} />} onClick={() => setConfirm(w)}>
                            {t('common.delete')}
                          </MenuItem>
                        </Menu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)}
              title={t('workflows.delete_title')} labelClose={t('common.close')}
              footer={
                <>
                  <Button onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
                  <Button variant="danger" busy={deleting} onClick={reallyDelete}>{t('common.delete')}</Button>
                </>
              }>
        {t('workflows.delete_body', { name: confirm?.name ?? '' })}
      </Dialog>
    </>
  )
}
