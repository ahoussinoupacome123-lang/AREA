import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { fetchAbout, usingFake } from '../../api/client.js'
import useAsync from '../../app/useAsync.js'
import useReveal from '../../app/useReveal.js'
import usePwaInstall from '../../app/usePwaInstall.js'
import { useSession } from '../../app/SessionProvider.jsx'
import { paths, SECTIONS } from '../../app/paths.js'
import Icon from '../../ui/kit/Icon.jsx'
import Badge from '../../ui/kit/Badge.jsx'
import WorkflowFigure from './WorkflowFigure.jsx'
import AppPreview, { ShotWorkflows, ShotServices, ShotPicker } from './AppPreview.jsx'

/**
 * The public page.
 *
 * Everything claimed here is something the product does today. The
 * integrations are the server's own catalogue, the screens are the real
 * interface, and the ways to get started are the ways that exist: a browser,
 * the browser's install flow where it is offered, and the documented Docker
 * command. Nothing is linked that has not been checked to exist — there is
 * no pricing page, no documentation site and no download, so none are
 * promised.
 */
export default function Landing() {
  const { t } = useTranslation()
  const { user } = useSession()
  // The catalogue is public and the page must survive without it: if the
  // server is unreachable the sections degrade, they do not error.
  const about = useAsync(() => fetchAbout(), [])
  const catalogue = useMemo(() => {
    const a = about.data
    if (!a) return null
    return {
      services: a.services ?? [],
      actions: (a.services ?? []).flatMap((s) => s.actions ?? []),
      reactions: (a.services ?? []).flatMap((s) => s.reactions ?? []),
      conditions: a.conditions ?? [],
    }
  }, [about.data])

  // Re-observe once the catalogue arrives: those cards did not exist yet.
  useReveal([about.data])

  useEffect(() => {
    document.title = t('site.meta.title')
    const d = document.querySelector('meta[name="description"]')
    if (d) d.setAttribute('content', t('site.meta.description'))
  }, [t])

  const startHref = user ? paths.app : paths.register
  const startKey = user ? 'site.nav.open_app' : 'site.hero.cta'

  return (
    <>
      <Hero startHref={startHref} startKey={startKey} catalogue={catalogue} />
      <Product catalogue={catalogue} />
      <Features />
      <HowItWorks />
      <Integrations about={about} catalogue={catalogue} />
      <GetStarted user={user} />
      <FinalCta user={user} />
    </>
  )
}

/* ── hero ──────────────────────────────────────────────────────────────── */
function Hero({ startHref, startKey, catalogue }) {
  const { t } = useTranslation()
  return (
    <section className="hero page-enter" data-enter>
      <div className="site-wrap hero-grid" data-stagger>
        <div className="hero-copy" data-reveal>
          <p className="hero-badge">
            <span className="hero-badge-dot" aria-hidden="true" />
            {t('site.hero.badge')}
          </p>
          <h1 className="hero-title">{t('site.hero.title')}</h1>
          <p className="hero-lead">{t('site.hero.lead')}</p>

          <div className="hero-actions">
            <Link to={startHref} className="btn btn-primary btn-lg">
              {t(startKey)}
              <Icon name="chevronRight" size={16} />
            </Link>
            <a href={`#${SECTIONS.how}`} className="btn btn-lg"
               onClick={(e) => { e.preventDefault(); document.getElementById(SECTIONS.how)?.scrollIntoView({ behavior: 'smooth' }) }}>
              {t('site.hero.cta_secondary')}
            </a>
          </div>

          <p className="hero-note">{t('site.hero.note')}</p>
        </div>

        <div className="hero-figure" data-reveal>
          <WorkflowFigure catalogue={catalogue} />
        </div>
      </div>

      <a className="hero-scroll float" href={`#${SECTIONS.product}`}
         onClick={(e) => { e.preventDefault(); document.getElementById(SECTIONS.product)?.scrollIntoView({ behavior: 'smooth' }) }}>
        <span>{t('site.hero.scroll')}</span>
        <Icon name="chevronDown" size={16} />
      </a>
    </section>
  )
}

/* ── the product itself ────────────────────────────────────────────────── */
function Product({ catalogue }) {
  const { t } = useTranslation()
  return (
    <section className="site-section page-enter" id={SECTIONS.product}>
      <div className="site-wrap site-wrap-wide">
        <header className="site-head" data-reveal>
          <h2 className="site-h2">{t('site.product.title')}</h2>
          <p className="site-sub">{t('site.product.lead')}</p>
        </header>

        <div data-reveal><AppPreview /></div>

        {/* The other screens, at the size you would glance at them. Each is
            the real interface, and the two that can be are filled from the
            server's catalogue rather than from a list kept here. */}
        <div className="shot-row" data-stagger>
          <div data-reveal><ShotWorkflows /></div>
          <div data-reveal><ShotServices services={catalogue?.services ?? []} /></div>
          <div data-reveal><ShotPicker triggers={catalogue?.actions ?? []} /></div>
        </div>
      </div>
    </section>
  )
}

/* ── features ──────────────────────────────────────────────────────────── */
const FEATURES = [
  { k: 'builder', icon: 'workflows', wide: true },
  { k: 'services', icon: 'services' },
  { k: 'refs', icon: 'link' },
  { k: 'runs', icon: 'runs', wide: true },
  { k: 'auth', icon: 'ok' },
  { k: 'i18n', icon: 'external' },
]

function Features() {
  const { t } = useTranslation()
  return (
    <section className="site-section site-section-alt" id={SECTIONS.features}>
      <div className="site-wrap">
        <header className="site-head" data-reveal>
          <h2 className="site-h2">{t('site.features.title')}</h2>
          <p className="site-sub">{t('site.features.lead')}</p>
        </header>

        <ul className="feature-grid" data-stagger>
          {FEATURES.map((f) => (
            <li key={f.k} className="feature" data-wide={f.wide || undefined} data-reveal>
              <span className="feature-ico" aria-hidden="true"><Icon name={f.icon} size={18} /></span>
              <h3 className="feature-title">{t(`site.features.${f.k}.title`)}</h3>
              <p className="feature-text">{t(`site.features.${f.k}.text`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ── how it works ──────────────────────────────────────────────────────── */
const STEPS = ['connect', 'build', 'activate', 'watch']

function HowItWorks() {
  const { t } = useTranslation()
  return (
    <section className="site-section" id={SECTIONS.how}>
      <div className="site-wrap">
        <header className="site-head" data-reveal>
          <h2 className="site-h2">{t('site.how.title')}</h2>
          <p className="site-sub">{t('site.how.lead')}</p>
        </header>

        {/* Numbered because it genuinely is a sequence: each step needs the
            one before it. */}
        <ol className="steps-rail" data-stagger>
          {STEPS.map((s, i) => (
            <li key={s} className="how-step" data-reveal>
              <span className="how-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="how-title">{t(`site.how.${s}.title`)}</h3>
                <p className="how-text">{t(`site.how.${s}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ── integrations ──────────────────────────────────────────────────────── */
function Integrations({ about, catalogue }) {
  const { t } = useTranslation()
  const services = catalogue?.services ?? []

  return (
    <section className="site-section site-section-alt" id={SECTIONS.integrations}>
      <div className="site-wrap">
        <header className="site-head" data-reveal>
          <h2 className="site-h2">{t('site.integrations.title')}</h2>
          <p className="site-sub">{t('site.integrations.lead')}</p>
        </header>

        {about.loading ? (
          <div className="integration-grid" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 132 }} />)}
          </div>
        ) : services.length === 0 ? (
          /* The catalogue lives on the server. If it cannot be reached the
             page says so rather than printing a list from memory that might
             not match what is actually installed. */
          <p className="site-note" data-reveal>
            <Icon name="info" size={15} />
            <span>{t('site.integrations.unavailable')}</span>
          </p>
        ) : (
          <>
            <ul className="integration-grid" data-stagger>
              {services.map((s) => (
                <li key={s.id} className="integration" data-reveal>
                  <span className="integration-mark" aria-hidden="true">{s.id.slice(0, 1).toUpperCase()}</span>
                  <h3 className="integration-name">{s.name}</h3>
                  <p className="integration-caps">
                    {t('services.trigger_count', { count: (s.actions ?? []).length })}
                    {' · '}
                    {t('services.reaction_count', { count: (s.reactions ?? []).length })}
                  </p>
                  <Badge tone={s.auth === 'oauth2' ? 'info' : 'ok'} icon={s.auth === 'oauth2' ? 'link' : 'ok'}>
                    {t(s.auth === 'oauth2' ? 'services.auth_oauth' : 'services.auth_none')}
                  </Badge>
                </li>
              ))}
            </ul>

            <p className="site-note" data-reveal>
              <Icon name="info" size={15} />
              <span>{t('site.integrations.source', { count: services.length })}</span>
            </p>

            <div className="site-cta-row" data-reveal>
              <Link to={paths.services} className="btn">
                {t('site.integrations.cta')}
                <Icon name="chevronRight" size={15} />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

/* ── getting started ───────────────────────────────────────────────────── */
function GetStarted({ user }) {
  const { t } = useTranslation()
  const { state, install } = usePwaInstall()
  const [said, setSaid] = useState(null)

  const onInstall = async () => {
    const outcome = await install()
    setSaid(outcome === 'accepted' ? 'site.start.install_accepted' : 'site.start.install_dismissed')
  }

  return (
    <section className="site-section" id={SECTIONS.start}>
      <div className="site-wrap">
        <header className="site-head" data-reveal>
          <h2 className="site-h2">{t('site.start.title')}</h2>
          <p className="site-sub">{t('site.start.lead')}</p>
        </header>

        <div className="start-grid" data-stagger>
          <article className="start-card" data-primary="true" data-reveal>
            <span className="feature-ico" aria-hidden="true"><Icon name="external" size={18} /></span>
            <h3 className="start-title">{t('site.start.web.title')}</h3>
            <p className="start-text">{t('site.start.web.text')}</p>
            <Link to={user ? paths.app : paths.register} className="btn btn-primary">
              {t(user ? 'site.nav.open_app' : 'site.start.web.cta')}
            </Link>
          </article>

          <article className="start-card" data-reveal>
            <span className="feature-ico" aria-hidden="true"><Icon name="plus" size={18} /></span>
            <h3 className="start-title">{t('site.start.install.title')}</h3>
            <p className="start-text">{t('site.start.install.text')}</p>

            {/* Three states, three different things on screen. A button that
                cannot install anything is never shown as if it could. */}
            {state === 'installed' && (
              <p className="start-state"><Icon name="ok" size={15} />{t('site.start.install_done')}</p>
            )}
            {state === 'ready' && (
              <button type="button" className="btn" onClick={onInstall}>
                <Icon name="plus" size={16} />{t('site.start.install.cta')}
              </button>
            )}
            {state === 'unavailable' && (
              <p className="start-state muted"><Icon name="info" size={15} />{t('site.start.install_unavailable')}</p>
            )}
            {said && <p className="start-state muted" role="status">{t(said)}</p>}
          </article>

          <article className="start-card" data-reveal>
            <span className="feature-ico" aria-hidden="true"><Icon name="services" size={18} /></span>
            <h3 className="start-title">{t('site.start.self.title')}</h3>
            <p className="start-text">{t('site.start.self.text')}</p>
            {/* The command from the project's own README, not an invented one. */}
            <pre className="start-code"><code>docker compose up -d --build --wait</code></pre>
            <p className="start-state muted">{t('site.start.self.note')}</p>
          </article>
        </div>
      </div>
    </section>
  )
}

/* ── last word ─────────────────────────────────────────────────────────── */
function FinalCta({ user }) {
  const { t } = useTranslation()
  return (
    <section className="site-cta page-enter">
      <div className="site-wrap site-cta-inner" data-reveal>
        <h2 className="site-cta-title">{t('site.cta.title')}</h2>
        <p className="site-cta-text">{t('site.cta.text')}</p>
        <div className="hero-actions">
          {user ? (
            <Link to={paths.app} className="btn btn-primary btn-lg">{t('site.nav.open_app')}</Link>
          ) : (
            <>
              <Link to={paths.register} className="btn btn-primary btn-lg">{t('site.cta.create')}</Link>
              <Link to={paths.login} className="btn btn-lg">{t('site.nav.login')}</Link>
            </>
          )}
        </div>
        {usingFake() && <p className="text-xs muted" style={{ marginTop: 'var(--space-4)' }}>{t('fake.banner')}</p>}
      </div>
    </section>
  )
}
