import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  fetchAbout, listServices, startOAuthConnect, ApiError,
} from '../api/client.js'
import { errorKey } from '../api/errors.js'
import { capName } from '../i18n/catalogue.js'
import useAsync from '../app/useAsync.js'
import { formatDateTime } from '../app/format.js'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import Badge from '../ui/kit/Badge.jsx'
import ServiceMark from '../ui/kit/ServiceMark.jsx'
import Skeleton from '../ui/kit/Skeleton.jsx'
import { useToast } from '../ui/kit/Toast.jsx'

/**
 * Integrations.
 *
 * The catalogue comes from about.json and the connection state from
 * /services — no service is named in this file, so registering a connector
 * on the server makes it appear here with no front-end change.
 *
 * There is no disconnect endpoint on the server, so this page does not
 * offer one. A button that cannot do anything is worse than its absence.
 */

// Query keys the server uses when it redirects back from a provider.
//
// Named constants rather than string literals passed straight to
// URLSearchParams: check:i18n scans the source for translation calls by
// matching the two characters before a quoted string, and the methods that
// read a query parameter happen to end in the same two characters. The
// constants keep the scan honest, and read better at the call site anyway.
const Q_STATUS = 'status'
const Q_SERVICE = 'service'

export default function Services() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const about = useAsync(() => fetchAbout(), [])
  const subs = useAsync(() => listServices(), [])
  const [connecting, setConnecting] = useState(null)

  // The server redirects back here after the provider answers
  // (/services?service=…&status=connected|denied|error).
  useEffect(() => {
    const status = params.get(Q_STATUS)
    const service = params.get(Q_SERVICE)
    if (!status) return
    if (status === 'connected') { toast.ok(t('services.connected_toast', { service })); subs.reload() }
    else if (status === 'denied') toast.error(t('services.denied_toast', { service }))
    else toast.error(t('services.failed_toast', { service }))
    const next = new URLSearchParams(params)
    next.delete(Q_STATUS); next.delete(Q_SERVICE)
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  async function connect(serviceId) {
    setConnecting(serviceId)
    try {
      const { authorization_url: url } = await startOAuthConnect(serviceId)
      // The provider redirects to the SERVER, never to a client (8.2).
      window.location.assign(url)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'INTERNAL'
      toast.error(t(errorKey(code)))
      setConnecting(null)
    }
  }

  const catalogue = about.data?.services ?? []
  const byId = new Map((subs.data?.items ?? []).map((s) => [s.service, s]))
  const loading = about.loading || subs.loading
  const code = about.code ?? subs.code

  const connectedCount = catalogue.filter((s) => byId.get(s.id)?.connected).length

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">{t('nav.services')}</h1>
          <p className="page-sub">{t('services.lead')}</p>
        </div>
        {!loading && catalogue.length > 0 && (
          <div className="page-actions">
            <span className="badge" role="status">
              {t('services.connected_of', { connected: connectedCount, total: catalogue.length })}
            </span>
          </div>
        )}
      </div>

      {code && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 'var(--space-5)' }}>
          <Icon name="alert" size={15} className="alert-icon" />
          <span className="grow">{t(errorKey(code))}</span>
          <button type="button" className="link" onClick={() => { about.reload(); subs.reload() }}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {loading ? (
        <div className="svc-grid">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 220 }} />)}
        </div>
      ) : (
        <div className="svc-grid">
          {catalogue.map((s) => {
            const sub = byId.get(s.id)
            const connected = Boolean(sub?.connected)
            const needsOAuth = s.auth === 'oauth2'
            const actions = s.actions ?? []
            const reactions = s.reactions ?? []
            return (
              <article key={s.id} className="svc card-gradient" aria-labelledby={`svc-${s.id}`}>
                {/* Two rows, not one. A 280px card cannot hold a logo, a name, a
                    badge, an authorisation note and two counts on a single
                    line: the note wrapped to three words on three lines and
                    the separators ended up starting lines on their own. */}
                <div className="svc-head">
                  <span className="svc-logo" aria-hidden="true">
                    <ServiceMark id={s.id} />
                  </span>
                  <h2 className="svc-name" id={`svc-${s.id}`}>{s.name}</h2>
                  <Badge tone={connected ? 'ok' : 'neutral'} icon={connected ? 'ok' : 'link'}>
                    {t(connected ? 'services.connected' : 'services.not_connected')}
                  </Badge>
                </div>

                {/* One meta line. The separators are generated in CSS and ride
                    with the item that follows them, so a wrap never leaves a
                    dot alone at the start of a line. */}
                <p className="svc-sub">
                  <span>{t(needsOAuth ? 'services.auth_oauth' : 'services.auth_none')}</span>
                  <span>{t('services.trigger_count', { count: actions.length })}</span>
                  <span>{t('services.reaction_count', { count: reactions.length })}</span>
                </p>

                {actions.length > 0 && (
                  <div className="svc-group">
                    <p className="svc-group-label">{t('services.triggers')}</p>
                    <div className="svc-caps">
                      {actions.map((c) => (
                        <Capability key={c.id} kind="trigger" cap={c} />
                      ))}
                    </div>
                  </div>
                )}

                {reactions.length > 0 && (
                  <div className="svc-group">
                    <p className="svc-group-label">{t('services.reactions')}</p>
                    <div className="svc-caps">
                      {reactions.map((c) => (
                        <Capability key={c.id} kind="reaction" cap={c} />
                      ))}
                    </div>
                  </div>
                )}

                {(actions.length === 0 && reactions.length === 0) && (
                  <p className="text-xs muted" style={{ padding: 'var(--space-4)' }}>
                    {t('services.no_caps')}
                  </p>
                )}

                <div className="svc-foot">
                  {!needsOAuth ? (
                    <span className="text-xs muted">{t('services.always_available')}</span>
                  ) : connected ? (
                    <span className="text-xs muted">
                      {sub?.connected_at
                        ? t('services.connected_at', { when: formatDateTime(sub.connected_at, i18n.language) })
                        : t('services.connected')}
                    </span>
                  ) : (
                    <Button icon="link" busy={connecting === s.id} onClick={() => connect(s.id)} variant="primary">
                      {t('services.connect')}
                    </Button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Stated rather than hidden: the server has no disconnect route. */}
      {!loading && catalogue.some((s) => s.auth === 'oauth2') && (
        <p className="text-xs muted" style={{ marginTop: 'var(--space-5)', maxWidth: 'var(--measure)' }}>
          {t('services.no_disconnect_note')}
        </p>
      )}
    </>
  )
}

/**
 * One capability (trigger or reaction), shown with its human name first and
 * its machine id underneath, so a user can recognise what it does while the
 * builder still wires it by id.
 */
function Capability({ kind, cap }) {
  const { t } = useTranslation()
  const isTrigger = kind === 'trigger'
  return (
    <span className="cap" title={capName(t, cap.id, cap.name)}>
      <span className="cap-row">
        <span className="cap-glyph" aria-hidden="true">
          {isTrigger ? <Icon name="trigger" size={11} /> : <Icon name="action" size={11} />}
        </span>
        <span className="cap-name">{capName(t, cap.id, cap.name)}</span>
      </span>
    </span>
  )
}

/**
 * A logo mark per service, rendered from the data URIs you provided
 * (embedded inline — nothing external is fetched).
 */
