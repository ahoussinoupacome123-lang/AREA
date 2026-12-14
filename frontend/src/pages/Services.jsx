import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  fetchAbout, listServices, startOAuthConnect, ApiError,
} from '../api/client.js'
import { errorKey } from '../api/errors.js'
import useAsync from '../app/useAsync.js'
import { formatDateTime } from '../app/format.js'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import Badge from '../ui/kit/Badge.jsx'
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
  const isTrigger = kind === 'trigger'
  return (
    <span className="cap" title={cap.name}>
      <span className="cap-row">
        <span className="cap-glyph" aria-hidden="true">
          {isTrigger ? <Icon name="trigger" size={11} /> : <Icon name="action" size={11} />}
        </span>
        <span className="cap-name">{cap.name}</span>
      </span>
    </span>
  )
}

/**
 * A logo mark per service, rendered from the data URIs you provided
 * (embedded inline — nothing external is fetched).
 */
function ServiceMark({ id }) {
  const MARKS = {
    google: (
      <span
        className="svc-logo-svg"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22800px%22%20height%3D%22800px%22%20viewBox%3D%22-3%200%20262%20262%22%20preserveAspectRatio%3D%22xMidYMid%22%3E%3Cpath%20d%3D%22M255.878%20133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45%2012.04-9.283%2030.172-26.69%2042.356l-.244%201.622%2038.755%2030.023%202.685.268c24.659-22.774%2038.875-56.282%2038.875-96.027%22%20fill%3D%22%234285F4%22%2F%3E%3Cpath%20d%3D%22M130.55%20261.1c35.248%200%2064.839-11.605%2086.453-31.622l-41.196-31.913c-11.024%207.688-25.82%2013.055-45.257%2013.055-34.523%200-63.824-22.773-74.269-54.25l-1.531.13-40.298%2031.187-.527%201.465C35.393%20231.798%2079.49%20261.1%20130.55%20261.1%22%20fill%3D%22%2334A853%22%2F%3E%3Cpath%20d%3D%22M56.281%20156.37c-2.756-8.123-4.351-16.827-4.351-25.82%200-8.994%201.595-17.697%204.206-25.82l-.073-1.73L15.26%2071.312l-1.335.635C5.077%2089.644%200%20109.517%200%20130.55s5.077%2040.905%2013.925%2058.602l42.356-32.782%22%20fill%3D%22%23FBBC05%22%2F%3E%3Cpath%20d%3D%22M130.55%2050.479c24.514%200%2041.05%2010.589%2050.479%2019.438l36.844-35.974C195.245%2012.91%20165.798%200%20130.55%200%2079.49%200%2035.393%2029.301%2013.925%2071.947l42.211%2032.783c10.59-31.477%2039.891-54.251%2074.414-54.251%22%20fill%3D%22%23EB4335%22%2F%3E%3C%2Fsvg%3E")',
          width: '18px',
          height: '18px',
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          display: 'block',
        }}
        aria-hidden="true"
      />
    ),
    github: (
      <span
        className="svc-logo-svg"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22800px%22%20height%3D%22800px%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M9.35003%2016.88C9.35003%2016.95%209.28003%2017%209.18003%2017C9.08003%2017%209.00003%2017%209.00003%2016.88C9.00003%2016.76%209.08003%2016.76%209.17003%2016.76C9.26003%2016.76%209.35003%2016.81%209.35003%2016.88ZM8.35003%2016.73C8.35003%2016.8%208.35003%2016.88%208.49003%2016.9C8.52584%2016.9172%208.56701%2016.9195%208.6045%2016.9064C8.642%2016.8933%208.67275%2016.8658%208.69003%2016.83C8.69003%2016.76%208.69003%2016.69%208.55003%2016.66C8.41003%2016.63%208.37003%2016.66%208.35003%2016.73ZM9.77003%2016.68C9.68003%2016.68%209.62003%2016.76%209.63003%2016.84C9.64003%2016.92%209.72003%2016.95%209.82003%2016.93C9.92003%2016.91%209.97003%2016.84%209.96003%2016.77C9.95003%2016.7%209.87003%2016.67%209.77003%2016.68ZM11.9%204.00002C10.8454%203.99009%209.79962%204.19333%208.82547%204.59754C7.85132%205.00175%206.96887%205.5986%206.23107%206.35227C5.49328%207.10594%204.91535%208.0009%204.53197%208.98343C4.14859%209.96597%203.96765%2011.0158%204.00003%2012.07C3.97211%2013.7969%204.48426%2015.4894%205.46493%2016.9111C6.4456%2018.3328%207.84582%2019.4127%209.47003%2020C9.88003%2020.07%2010.03%2019.81%2010.03%2019.6C10.03%2019.39%2010.03%2018.26%2010.03%2017.6C10.03%2017.6%207.77003%2018.1%207.29003%2016.6C7.29003%2016.6%206.93003%2015.6%206.40003%2015.39C6.40003%2015.39%205.66003%2014.87%206.45003%2014.88C6.70877%2014.9149%206.95573%2015.01%207.17108%2015.1576C7.38643%2015.3052%207.56417%2015.5013%207.69003%2015.73C7.79466%2015.9351%207.9401%2016.1167%208.11742%2016.2635C8.29473%2016.4104%208.50019%2016.5195%208.72118%2016.5841C8.94218%2016.6487%209.17404%2016.6675%209.40255%2016.6393C9.63106%2016.6111%209.85139%2016.5364%2010.05%2016.42C10.0879%2016.0025%2010.2679%2015.6107%2010.56%2015.31C8.76003%2015.1%206.94003%2014.84%206.94003%2011.65C6.92091%2011.2896%206.97881%2010.9293%207.10985%2010.5931C7.2409%2010.2569%207.44209%209.95241%207.70003%209.70002C7.45667%208.96799%207.48507%208.17282%207.78003%207.46002C8.46003%207.24002%2010.01%208.35002%2010.01%208.35002C11.3342%207.97655%2012.7359%207.97655%2014.06%208.35002C14.06%208.35002%2015.61%207.24002%2016.29%207.46002C16.5914%208.17142%2016.6198%208.96894%2016.37%209.70002C16.6371%209.94893%2016.8489%2010.2511%2016.9919%2010.587C17.1348%2010.9229%2017.2057%2011.285%2017.2%2011.65C17.2%2014.85%2015.3%2015.1%2013.5%2015.31C13.6809%2015.5129%2013.8186%2015.7506%2013.9046%2016.0085C13.9905%2016.2664%2014.023%2016.5391%2014%2016.81C14%2017.93%2014%2019.31%2014%2019.58C13.9994%2019.6475%2014.015%2019.7142%2014.0456%2019.7744C14.0763%2019.8346%2014.1209%2019.8866%2014.1759%2019.9258C14.2308%2019.9651%2014.2945%2019.9905%2014.3613%2019.9999C14.4282%2020.0094%2014.4964%2020.0025%2014.56%2019.98C16.1813%2019.3978%2017.5786%2018.321%2018.5547%2016.9017C19.5309%2015.4824%2020.0364%2013.7922%2020%2012.07C20.0094%2011.0051%2019.8061%209.94902%2019.402%208.96371C18.9979%207.9784%2018.4011%207.08369%2017.6467%206.33205C16.8923%205.58041%2015.9953%204.98696%2015.0085%204.58651C14.0217%204.18606%2012.9649%203.98667%2011.9%204.00002ZM7.14003%2015.41C7.14003%2015.41%207.14003%2015.52%207.14003%2015.58C7.15118%2015.5912%207.16442%2015.6001%207.17901%2015.6061C7.1936%2015.6122%207.20923%2015.6153%207.22503%2015.6153C7.24082%2015.6153%207.25646%2015.6122%207.27105%2015.6061C7.28563%2015.6001%207.29888%2015.5912%207.31003%2015.58C7.31003%2015.58%207.31003%2015.47%207.31003%2015.4C7.31003%2015.33%207.18003%2015.37%207.14003%2015.41ZM6.79003%2015.14C6.79003%2015.14%206.79003%2015.24%206.86003%2015.27C6.86846%2015.2805%206.87913%2015.2889%206.89124%2015.2947C6.90335%2015.3004%206.91661%2015.3035%206.93003%2015.3035C6.94345%2015.3035%206.9567%2015.3004%206.96881%2015.2947C6.98093%2015.2889%206.99159%2015.2805%207.00003%2015.27C7.00003%2015.27%207.00003%2015.17%206.93003%2015.14C6.86003%2015.11%206.81003%2015.11%206.79003%2015.14ZM7.79003%2016.32C7.79003%2016.32%207.79003%2016.46%207.79003%2016.53C7.79003%2016.6%207.96003%2016.61%208.00003%2016.53C8.04003%2016.45%208.00003%2016.39%208.00003%2016.32C8.00003%2016.25%207.87003%2016.27%207.83003%2016.32H7.79003ZM7.42003%2015.83C7.42003%2015.83%207.42003%2015.95%207.42003%2016.03C7.42003%2016.11%207.56003%2016.14%207.61003%2016.11C7.63535%2016.0809%207.6493%2016.0436%207.6493%2016.005C7.6493%2015.9664%207.63535%2015.9291%207.61003%2015.9C7.56003%2015.82%207.48003%2015.79%207.42003%2015.83Z%22%20fill%3D%22%23000000%22%2F%3E%0A%3C%2Fsvg%3E")',
          width: '18px',
          height: '18px',
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          display: 'block',
        }}
        aria-hidden="true"
      />
    ),
    discord: (
      <span
        className="svc-logo-svg"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22800px%22%20height%3D%22800px%22%20viewBox%3D%220%200%2032%2032%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M2%2011.6C2%208.23969%202%206.55953%202.65396%205.27606C3.2292%204.14708%204.14708%203.2292%205.27606%202.65396C6.55953%202%208.23969%202%2011.6%202H20.4C23.7603%202%2025.4405%202%2026.7239%202.65396C27.8529%203.2292%2028.7708%204.14708%2029.346%205.27606C30%206.55953%2030%208.23969%2030%2011.6V20.4C30%2023.7603%2030%2025.4405%2029.346%2026.7239C28.7708%2027.8529%2027.8529%2028.7708%2026.7239%2029.346C25.4405%2030%2023.7603%2030%2020.4%2030H11.6C8.23969%2030%206.55953%2030%205.27606%2029.346C4.14708%2028.7708%203.2292%2027.8529%202.65396%2026.7239C2%2025.4405%202%2023.7603%202%2020.4V11.6Z%22%20fill%3D%22white%22%2F%3E%0A%3Cpath%20d%3D%22M23.6361%209.33998C22.212%208.71399%2020.6892%208.25903%2019.0973%208C18.9018%208.33209%2018.6734%208.77875%2018.5159%209.13408C16.8236%208.89498%2015.1469%208.89498%2013.4857%209.13408C13.3283%208.77875%2013.0946%208.33209%2012.8974%208C11.3037%208.25903%209.77927%208.71565%208.35518%209.3433C5.48276%2013.4213%204.70409%2017.3981%205.09342%2021.3184C6.99856%2022.6551%208.84487%2023.467%2010.66%2023.9983C11.1082%2023.4189%2011.5079%2022.8029%2011.8523%2022.1536C11.1964%2021.9195%2010.5683%2021.6306%209.9748%2021.2951C10.1323%2021.1856%2010.2863%2021.071%2010.4351%2020.9531C14.0551%2022.5438%2017.9881%2022.5438%2021.5649%2020.9531C21.7154%2021.071%2021.8694%2021.1856%2022.0251%2021.2951C21.4299%2021.6322%2020.8%2021.9211%2020.1442%2022.1553C20.4885%2022.8029%2020.8865%2023.4205%2021.3364%2024C23.1533%2023.4687%2025.0013%2022.6567%2026.9065%2021.3184C27.3633%2016.7738%2026.1261%2012.8335%2023.6361%209.33998ZM12.3454%2018.9075C11.2587%2018.9075%2010.3676%2017.9543%2010.3676%2016.7937C10.3676%2015.6331%2011.2397%2014.6783%2012.3454%2014.6783C13.4511%2014.6783%2014.3422%2015.6314%2014.3232%2016.7937C14.325%2017.9543%2013.4511%2018.9075%2012.3454%2018.9075ZM19.6545%2018.9075C18.5678%2018.9075%2017.6767%2017.9543%2017.6767%2016.7937C17.6767%2015.6331%2018.5488%2014.6783%2019.6545%2014.6783C20.7602%2014.6783%2021.6514%2015.6314%2021.6323%2016.7937C21.6323%2017.9543%2020.7602%2018.9075%2019.6545%2018.9075Z%22%20fill%3D%22%235865F2%22%2F%3E%0A%3C%2Fsvg%3E")',
          width: '18px',
          height: '18px',
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          display: 'block',
        }}
        aria-hidden="true"
      />
    ),
    notion: (
      <span
        className="svc-logo-svg"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22800px%22%20height%3D%22800px%22%20viewBox%3D%220%200%2015%2015%22%20fill%3D%22none%22%3E%0A%20%20%3Cpath%20d%3D%22M3.25781%203.11684C3.67771%203.45796%203.83523%203.43193%204.62369%203.37933L12.0571%202.93299C12.2147%202.93299%2012.0836%202.77571%2012.0311%202.74957L10.7965%201.85711C10.56%201.67347%2010.2448%201.46315%209.64083%201.51576L2.44308%202.04074C2.18059%202.06677%202.12815%202.19801%202.2327%202.30322L3.25781%203.11684ZM3.7041%204.84917V12.6704C3.7041%2013.0907%203.91415%2013.248%204.38693%2013.222L12.5562%2012.7493C13.0292%2012.7233%2013.0819%2012.4341%2013.0819%2012.0927V4.32397C13.0819%203.98306%2012.9508%203.79921%2012.6612%203.82545L4.12422%204.32397C3.80918%204.35044%203.7041%204.50803%203.7041%204.84917ZM11.7688%205.26872C11.8212%205.50518%2011.7688%205.74142%2011.5319%205.76799L11.1383%205.84641V11.6205C10.7965%2011.8042%2010.4814%2011.9092%2010.2188%2011.9092C9.79835%2011.9092%209.69305%2011.7779%209.37812%2011.3844L6.80345%207.34249V11.2532L7.61816%2011.437C7.61816%2011.437%207.61816%2011.9092%206.96086%2011.9092L5.14879%2012.0143C5.09615%2011.9092%205.14879%2011.647%205.33259%2011.5944L5.80546%2011.4634V6.29276L5.1489%206.24015C5.09625%206.00369%205.22739%205.66278%205.5954%205.63631L7.53935%205.50528L10.2188%209.5998V5.97765L9.53564%205.89924C9.4832%205.61018%209.69305%205.40028%209.95576%205.37425L11.7688%205.26872ZM1.83874%201.33212L9.32557%200.780787C10.245%200.701932%2010.4815%200.754753%2011.0594%201.17452L13.4492%202.85424C13.8436%203.14309%2013.975%203.22173%2013.975%203.53661V12.7493C13.975%2013.3266%2013.7647%2013.6681%2013.0293%2013.7203L4.33492%2014.2454C3.78291%2014.2717%203.52019%2014.193%203.23111%2013.8253L1.47116%2011.5419C1.1558%2011.1216%201.02466%2010.8071%201.02466%2010.4392V2.25041C1.02466%201.77825%201.23504%201.38441%201.83874%201.33212Z%22%20fill%3D%22%23000000%22%2F%3E%0A%3C%2Fsvg%3E")',
          width: '18px',
          height: '18px',
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          display: 'block',
        }}
        aria-hidden="true"
      />
    ),
    timer: (
      <span
        className="svc-logo-svg"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22800px%22%20height%3D%22800px%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%3E%0A%3Cpath%20d%3D%22M12%2021C16.9706%2021%2021%2016.9706%2021%2012C21%207.02944%2016.9706%203%2012%203C7.02944%203%203%207.02944%203%2012C3%2016.9706%207.02944%2021%2012%2021Z%22%20stroke%3D%22%23000000%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M12%206V12%22%20stroke%3D%22%23000000%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3Cpath%20d%3D%22M16.24%2016.24L12%2012%22%20stroke%3D%22%23000000%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%0A%3C%2Fsvg%3E")',
          width: '18px',
          height: '18px',
          backgroundSize: 'contain',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          display: 'block',
        }}
        aria-hidden="true"
      />
    ),
  }
  const Mark = MARKS[id] ?? MARKS.timer
  return (
    <span className="svc-logo" aria-hidden="true">
      {Mark}
    </span>
  )
}
