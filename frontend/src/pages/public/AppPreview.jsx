import { useTranslation } from 'react-i18next'
import Icon from '../../ui/kit/Icon.jsx'
import Badge from '../../ui/kit/Badge.jsx'

/**
 * Frames of the real interface.
 *
 * They are built from the application's own markup and stylesheet rather
 * than captured as images, so they are sharp at any size, follow the theme,
 * and are translated with the rest of the page. What they show is the
 * structure of each screen — the rail, the steps, the inspector, the list,
 * the catalogue.
 *
 * They carry no run counts, no success rates and no history: a marketing
 * page is the last place to put numbers that are not real. The services and
 * the step names come from the server's own catalogue when it answers.
 *
 * Nothing inside is interactive. Each frame is hidden from assistive
 * technology and taken out of the pointer's reach, with one description
 * outside it, so a keyboard user is not walked through a picture of an app.
 */

function Chrome({ url, children, tall }) {
  return (
    <div className="app-shot" data-tall={tall || undefined}>
      <div className="app-shot-bar" aria-hidden="true">
        <span className="app-shot-dots"><i /><i /><i /></span>
        <span className="app-shot-url mono">{url}</span>
      </div>
      <div className="app-shot-body" aria-hidden="true">{children}</div>
    </div>
  )
}

function Side({ active }) {
  const { t } = useTranslation()
  const items = [
    ['overview', 'nav.overview'], ['workflows', 'nav.workflows'],
    ['services', 'nav.services'], ['runs', 'nav.runs'], ['settings', 'nav.settings'],
  ]
  return (
    <aside className="app-shot-side">
      <span className="site-brand">
        <span className="brand-mark"><Icon name="hexagon" size={13} strokeWidth={2} /></span>
        <span className="brand-name">{t('app.name')}</span>
      </span>
      <ul>
        {items.map(([icon, key]) => (
          <li key={key} data-active={icon === active || undefined}>
            <Icon name={icon} size={15} /><span>{t(key)}</span>
          </li>
        ))}
      </ul>
    </aside>
  )
}

function Top({ crumb, current }) {
  return (
    <div className="app-shot-top">
      <span className="app-shot-crumb">{crumb}</span>
      {current && <><Icon name="chevronRight" size={12} /><span className="app-shot-crumb-current">{current}</span></>}
    </div>
  )
}

/* ── the editor, the page's main frame ─────────────────────────────────── */
export default function AppPreview() {
  const { t } = useTranslation()
  return (
    <>
      <p className="sr-only">{t('site.product.shot_alt')}</p>
      <Chrome url="localhost:8081/app/workflows" tall>
        <Side active="workflows" />
        <div className="app-shot-main">
          <Top crumb={t('nav.workflows')} current={t('workflows.edit')} />
          <div className="app-shot-canvas">
            <ShotStep kind="trigger" role={t('builder.when')} title={t('site.product.shot_trigger')} />
            <ShotStep kind="condition" role={t('builder.condition')} title={t('site.product.shot_condition')} />
            <div className="app-shot-branches">
              <ShotStep kind="action" role={t('builder.if_true')} title={t('site.product.shot_pass')} />
              <ShotStep kind="action" role={t('builder.if_false')} title={t('site.product.shot_fail')} />
            </div>
          </div>
          {/* Two real fields, one of them a reference to a value the trigger
              published — the thing the Features section claims. */}
          <div className="app-shot-inspector">
            <p className="step-role">{t('builder.inspector')}</p>
            <label className="app-shot-label">
              {t('site.product.shot_field_channel')}
              <span className="app-shot-field">#releases</span>
            </label>
            <label className="app-shot-label">
              {t('site.product.shot_field_message')}
              <span className="app-shot-field">
                <span className="ref-chip mono">{'{{ issue.title }}'}</span>
              </span>
            </label>
          </div>
        </div>
      </Chrome>
    </>
  )
}

const ICON = { trigger: 'trigger', action: 'action', condition: 'condition' }

function ShotStep({ kind, role, title }) {
  return (
    <div className="app-shot-step" data-kind={kind}>
      <span className="step-ico"><Icon name={ICON[kind]} size={14} /></span>
      <span>
        <span className="step-role">{role}</span>
        <span className="app-shot-step-title">{title}</span>
      </span>
    </div>
  )
}

/* ── the three smaller frames ──────────────────────────────────────────── */

/**
 * The list. The two workflows are the shape the subject's own brief gives as
 * an example — a trigger with reactions, and a timed one — not figures
 * dressed up as a customer's account.
 */
export function ShotWorkflows() {
  const { t } = useTranslation()
  const rows = [
    ['site.product.wf_triage', true],
    ['site.product.wf_standup', false],
  ]
  return (
    <figure className="shot-fig">
      <Chrome url="localhost:8081/app/workflows">
        <Side active="workflows" />
        <div className="app-shot-main">
          <Top crumb={t('nav.workflows')} />
          <div className="app-shot-list">
            {rows.map(([k, on]) => (
              <div className="app-shot-row" key={k}>
                <span className="app-shot-row-name">{t(k)}</span>
                <Badge tone={on ? 'ok' : 'neutral'} icon={on ? 'ok' : 'pause'}>
                  {t(on ? 'workflows.on' : 'workflows.off')}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </Chrome>
      <figcaption className="sr-only">{t('site.product.shot_list_alt')}</figcaption>
    </figure>
  )
}

/** The catalogue, from the server's own answer. */
export function ShotServices({ services = [] }) {
  const { t } = useTranslation()
  const shown = services.slice(0, 4)
  return (
    <figure className="shot-fig">
      <Chrome url="localhost:8081/app/services">
        <Side active="services" />
        <div className="app-shot-main">
          <Top crumb={t('nav.services')} />
          <div className="app-shot-list">
            {shown.map((s) => (
              <div className="app-shot-row" key={s.id}>
                <span className="app-shot-row-name">
                  <span className="integration-mark">{s.id.slice(0, 1).toUpperCase()}</span>
                  {s.name}
                </span>
                <Badge tone={s.auth === 'oauth2' ? 'info' : 'ok'} icon={s.auth === 'oauth2' ? 'link' : 'ok'}>
                  {t(s.auth === 'oauth2' ? 'services.connect' : 'services.auth_none')}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </Chrome>
      <figcaption className="sr-only">{t('site.product.shot_services_alt')}</figcaption>
    </figure>
  )
}

/** Choosing what a step does, again from the live catalogue. */
export function ShotPicker({ triggers = [] }) {
  const { t } = useTranslation()
  const shown = triggers.slice(0, 4)
  return (
    <figure className="shot-fig">
      <Chrome url="localhost:8081/app/workflows/new">
        <Side active="workflows" />
        <div className="app-shot-main">
          <Top crumb={t('nav.workflows')} current={t('workflows.new')} />
          <div className="app-shot-list">
            <p className="step-role" style={{ padding: '0 var(--space-4)' }}>{t('builder.when')}</p>
            {shown.map((a) => (
              <div className="app-shot-row" key={a.id}>
                <span className="app-shot-row-name">
                  <Icon name="trigger" size={13} />{a.name}
                </span>
                <span className="wf-fig-id mono">{a.id}</span>
              </div>
            ))}
          </div>
        </div>
      </Chrome>
      <figcaption className="sr-only">{t('site.product.shot_picker_alt')}</figcaption>
    </figure>
  )
}
