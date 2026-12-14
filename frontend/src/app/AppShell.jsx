import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Icon from '../ui/kit/Icon.jsx'
import Button from '../ui/kit/Button.jsx'
import Tooltip from '../ui/kit/Tooltip.jsx'
import Menu, { MenuItem } from '../ui/kit/Menu.jsx'
import { useSession } from './SessionProvider.jsx'
import { useTheme } from './ThemeProvider.jsx'
import { LOCALES } from '../i18n/index.js'
import { paths } from './paths.js'

const KEY_COLLAPSED = 'area.sidebar.collapsed'

/** Only routes that exist. Nothing here is a placeholder. */
const NAV = [
  { to: paths.app, end: true, icon: 'overview',  key: 'nav.overview' },
  { to: paths.workflows,      icon: 'workflows', key: 'nav.workflows' },
  { to: paths.services,       icon: 'services',  key: 'nav.services' },
  { to: paths.runs,           icon: 'runs',      key: 'nav.runs' },
]

export default function AppShell() {
  const { t, i18n } = useTranslation()
  const { user, signOut, fake } = useSession()
  const { choice, setTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()

  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(KEY_COLLAPSED) === 'true' } catch { return false }
  })
  const [drawer, setDrawer] = useState(false)

  // A route change closes the drawer: on a phone the menu must not stay
  // over the page you just asked for.
  useEffect(() => { setDrawer(false) }, [location.pathname])

  const toggleCollapsed = useCallback(() => {
    setCollapsed((v) => {
      const next = !v
      try { localStorage.setItem(KEY_COLLAPSED, String(next)) } catch { /* private mode */ }
      return next
    })
  }, [])

  const onSignOut = async () => { await signOut(); navigate(paths.landing, { replace: true }) }

  return (
    <div className="shell" data-collapsed={collapsed} data-drawer={drawer}>
      <a className="skip-link" href="#main">{t('a11y.skip')}</a>

      <div className="scrim" onClick={() => setDrawer(false)} aria-hidden="true" />

      <aside className="sidebar" aria-label={t('a11y.primary_nav')}>
        <NavLink to={paths.app} className="brand">
          <span className="brand-mark" aria-hidden="true"><Icon name="trigger" size={14} strokeWidth={2} /></span>
          <span className="brand-name">{t('app.name')}</span>
        </NavLink>

        <nav className="nav">
          <ul>
            {NAV.map((item) => (
              <li key={item.to}>
                <Tooltip label={t(item.key)} show={collapsed}>
                  <NavLink to={item.to} end={item.end} className="nav-item"
                           aria-label={collapsed ? t(item.key) : undefined}>
                    <Icon name={item.icon} size={17} />
                    <span className="nav-label">{t(item.key)}</span>
                  </NavLink>
                </Tooltip>
              </li>
            ))}
          </ul>

          <div className="nav-group">
            <p className="nav-group-label">{t('nav.account')}</p>
            <ul>
              <li>
                <Tooltip label={t('nav.settings')} show={collapsed}>
                  <NavLink to={paths.settings} className="nav-item"
                           aria-label={collapsed ? t('nav.settings') : undefined}>
                    <Icon name="settings" size={17} />
                    <span className="nav-label">{t('nav.settings')}</span>
                  </NavLink>
                </Tooltip>
              </li>
            </ul>
          </div>
        </nav>

        <div className="sidebar-foot">
          <Menu align="start" trigger={(props) => (
            <button type="button" className="user-btn" {...props}>
              <span className="avatar" aria-hidden="true">{(user?.email ?? '?').slice(0, 1)}</span>
              <span className="user-meta grow">
                <span className="user-email">{user?.email}</span>
              </span>
            </button>
          )}>
            <p className="menu-label">{user?.email}</p>
            <div className="menu-sep" />
            <MenuItem icon={<Icon name="settings" size={15} />} onClick={() => navigate(paths.settings)}>
              {t('nav.settings')}
            </MenuItem>
            <MenuItem icon={<Icon name="signOut" size={15} />} danger onClick={onSignOut}>
              {t('auth.sign_out')}
            </MenuItem>
          </Menu>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Button variant="ghost" size="sm" icon="menu" className="sidebar-toggle"
                  aria-label={t('a11y.open_nav')} onClick={() => setDrawer(true)} />
          <Button variant="ghost" size="sm" icon="collapse" className="collapse-btn"
                  aria-label={collapsed ? t('a11y.expand_nav') : t('a11y.collapse_nav')}
                  aria-pressed={collapsed} onClick={toggleCollapsed} />

          <Breadcrumbs />

          <div className="topbar-actions">
            {/* Only real controls live here. */}
            <label className="sr-only" htmlFor="lang">{t('lang.label')}</label>
            <select id="lang" className="select" style={{ width: 'auto', minHeight: 28 }}
                    value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
              {LOCALES.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
            </select>

            <Menu trigger={(props) => (
              <button type="button" className="btn btn-ghost btn-sm btn-icon"
                      aria-label={t('theme.label')} {...props}>
                <Icon name={choice === 'dark' ? 'moon' : 'sun'} size={16} />
              </button>
            )}>
              {['light', 'dark', 'system'].map((v) => (
                <MenuItem key={v} onClick={() => setTheme(v)}
                          icon={<Icon name={v === 'dark' ? 'moon' : v === 'light' ? 'sun' : 'settings'} size={15} />}>
                  {t(`theme.${v}`)}
                  {choice === v && <Icon name="check" size={14} style={{ marginLeft: 'auto' }} />}
                </MenuItem>
              ))}
            </Menu>
          </div>
        </header>

        {/* Visible, never hidden: a client talking to a fake server must say
            so, or someone demonstrates the fake by accident. */}
        {fake && (
          <p className="alert alert-warn" role="note"
             style={{ margin: 0, borderRadius: 0, borderInline: 0, borderTop: 0, fontSize: 'var(--text-xs)' }}>
            <Icon name="alert" size={14} className="alert-icon" />
            <span>{t('fake.banner')}</span>
          </p>
        )}

        <main id="main" className="page page-wide page-enter">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

/**
 * Where you are. Derived from the route, never hand-written per page, so it
 * cannot disagree with the URL.
 */
function Breadcrumbs() {
  const { t } = useTranslation()
  const { pathname } = useLocation()

  const CRUMB = {
    workflows: 'nav.workflows', services: 'nav.services',
    runs: 'nav.runs', settings: 'nav.settings', new: 'workflows.new',
  }
  // The application is mounted under /app, so that segment is dropped before
  // the trail is read: it is the frame, not a place you navigate to.
  const parts = pathname.split('/').filter(Boolean).filter((p, i) => !(i === 0 && p === 'app'))
  if (!parts.length) return <nav className="crumbs" aria-label={t('a11y.breadcrumb')}><span className="crumb-current">{t('nav.overview')}</span></nav>

  const root = parts[0]
  const rootLabel = CRUMB[root] ? t(CRUMB[root]) : root
  const leaf = parts.length > 1 ? parts[parts.length - 1] : null

  return (
    <nav className="crumbs" aria-label={t('a11y.breadcrumb')}>
      {leaf ? (
        <>
          <NavLink to={`${paths.app}/${root}`}>{rootLabel}</NavLink>
          <Icon name="chevronRight" size={13} className="crumb-sep" />
          <span className="crumb-current truncate">{CRUMB[leaf] ? t(CRUMB[leaf]) : t('workflows.edit')}</span>
        </>
      ) : (
        <span className="crumb-current">{rootLabel}</span>
      )}
    </nav>
  )
}
