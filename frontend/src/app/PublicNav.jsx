import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Icon from '../ui/kit/Icon.jsx'
import Menu, { MenuItem } from '../ui/kit/Menu.jsx'
import { useSession } from './SessionProvider.jsx'
import { useTheme } from './ThemeProvider.jsx'
import { paths, SECTIONS } from './paths.js'
import { LOCALES } from '../i18n/index.js'

/** Only sections that exist on the page. An anchor to nothing is a dead link. */
const LINKS = [
  { id: SECTIONS.features, key: 'site.nav.features' },
  { id: SECTIONS.how, key: 'site.nav.how' },
  { id: SECTIONS.integrations, key: 'site.nav.integrations' },
]

const PRODUCT_LINKS = [
  { id: SECTIONS.product, key: 'site.nav.product_tour', icon: 'overview' },
  { id: SECTIONS.features, key: 'site.nav.features', icon: 'workflows' },
  { id: SECTIONS.integrations, key: 'site.nav.integrations', icon: 'services' },
  { id: SECTIONS.start, key: 'site.nav.ways_in', icon: 'plus' },
]

export default function PublicNav() {
  const { t, i18n } = useTranslation()
  const { user, ready } = useSession()
  const { choice, setTheme } = useTheme()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  // The bar sits over the hero and earns a background only once there is
  // something behind it to separate from.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // The drawer must not stay over the page when the viewport grows into the
  // width where the full bar is shown again.
  useEffect(() => {
    if (!open) return undefined
    const mq = window.matchMedia('(min-width: 60rem)')
    const close = () => setOpen(false)
    mq.addEventListener('change', close)
    document.body.style.overflow = 'hidden'
    return () => { mq.removeEventListener('change', close); document.body.style.overflow = '' }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const go = (id) => {
    setOpen(false)
    const el = document.getElementById(id)
    // scroll-margin-top on the section keeps the heading clear of this bar.
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <header className="site-nav" data-scrolled={scrolled}>
      <a className="skip-link" href="#main">{t('a11y.skip')}</a>

      <div className="site-nav-inner">
        <Link to={paths.landing} className="site-brand" aria-label={t('site.nav.home')}>
          <span className="brand-mark" aria-hidden="true"><Icon name="trigger" size={15} strokeWidth={2} /></span>
          <span className="brand-name">{t('app.name')}</span>
        </Link>

        <nav className="site-links" aria-label={t('site.nav.primary')}>
          <Menu align="start" trigger={(props) => (
            <button type="button" className="site-link" {...props}>
              {t('site.nav.product')}
              <Icon name="chevronDown" size={14} />
            </button>
          )}>
            {PRODUCT_LINKS.map((l) => (
              <MenuItem key={l.id} icon={<Icon name={l.icon} size={15} />} onClick={() => go(l.id)}>
                {t(l.key)}
              </MenuItem>
            ))}
          </Menu>

          {LINKS.map((l) => (
            <a key={l.id} className="site-link" href={`#${l.id}`}
               onClick={(e) => { e.preventDefault(); go(l.id) }}>
              {t(l.key)}
            </a>
          ))}
        </nav>

        <div className="site-actions">
          <label className="sr-only" htmlFor="site-lang">{t('lang.label')}</label>
          <select id="site-lang" className="select site-select"
                  value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
            {LOCALES.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
          </select>

          <button type="button" className="btn btn-ghost btn-sm btn-icon"
                  aria-label={t('theme.label')}
                  onClick={() => setTheme(choice === 'dark' ? 'light' : 'dark')}>
            <Icon name={choice === 'dark' ? 'moon' : 'sun'} size={16} />
          </button>

          {/* Nothing is offered until the session is known, so a signed-in
              visitor is never shown "Log in" for a moment first. */}
          {ready && (user
            ? <Link to={paths.app} className="btn btn-primary btn-sm">{t('site.nav.open_app')}</Link>
            : (
              <>
                <Link to={paths.login} className="btn btn-ghost btn-sm site-login">{t('site.nav.login')}</Link>
                <Link to={paths.register} className="btn btn-primary btn-sm">{t('site.nav.get_started')}</Link>
              </>
            ))}

          <button type="button" className="btn btn-ghost btn-sm btn-icon site-burger"
                  aria-expanded={open} aria-controls="site-drawer"
                  aria-label={open ? t('site.nav.close_menu') : t('site.nav.open_menu')}
                  onClick={() => setOpen((v) => !v)}>
            <Icon name={open ? 'close' : 'menu'} size={18} />
          </button>
        </div>
      </div>

      <div id="site-drawer" className="site-drawer" data-open={open} hidden={!open}>
        <nav aria-label={t('site.nav.primary')}>
          {[{ id: SECTIONS.product, key: 'site.nav.product_tour' }, ...LINKS,
            { id: SECTIONS.start, key: 'site.nav.ways_in' }].map((l) => (
            <button type="button" key={l.id} className="site-drawer-link" onClick={() => go(l.id)}>
              {t(l.key)}
              <Icon name="chevronRight" size={16} />
            </button>
          ))}
        </nav>
        <div className="site-drawer-actions">
          {user ? (
            <Link to={paths.app} className="btn btn-primary btn-block" onClick={() => setOpen(false)}>
              {t('site.nav.open_app')}
            </Link>
          ) : (
            <>
              <Link to={paths.register} className="btn btn-primary btn-block" onClick={() => setOpen(false)}>
                {t('site.nav.get_started')}
              </Link>
              <Link to={paths.login} className="btn btn-block" onClick={() => setOpen(false)}>
                {t('site.nav.login')}
              </Link>
            </>
          )}
        </div>
      </div>

      {open && <button type="button" className="site-scrim" aria-hidden="true" tabIndex={-1}
                       onClick={() => setOpen(false)} />}
    </header>
  )
}
