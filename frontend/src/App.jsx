import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AppShell from './app/AppShell.jsx'
import PublicLayout from './app/PublicLayout.jsx'
import { useSession } from './app/SessionProvider.jsx'
import { paths } from './app/paths.js'
import ErrorBoundary from './app/ErrorBoundary.jsx'
import Landing from './pages/public/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import Overview from './pages/Overview.jsx'
import Workflows from './pages/Workflows.jsx'
import WorkflowEditor from './pages/WorkflowEditor.jsx'
import Services from './pages/Services.jsx'
import Runs from './pages/Runs.jsx'
import Settings from './pages/Settings.jsx'
import EmptyState from './ui/kit/EmptyState.jsx'

/**
 * Two products, one origin.
 *
 *   /            the public site — anyone, no session, no sidebar
 *   /login       the way in
 *   /app/…       the application — a session, the shell, no marketing nav
 *
 * Nothing is rendered behind the gate until the session is known. The access
 * token lives in memory only, so a reload starts with none and /auth/refresh
 * answers a moment later; showing the public page or a sign-in form in that
 * gap would throw a signed-in person out on every refresh.
 */
function RequireSession({ children }) {
  const { user, ready } = useSession()
  const location = useLocation()
  const { t } = useTranslation()

  if (!ready) {
    return (
      <div className="boot" role="status" aria-live="polite">
        <span className="spinner" />
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    )
  }
  if (!user) {
    return <Navigate to={paths.login} replace state={{ from: location.pathname + location.search }} />
  }
  return children
}

/**
 * The application used to live at the root. Those addresses are in people's
 * history and in the bookmarks of anyone who has used this build, so they
 * still resolve — to the same page under its new prefix.
 */
function MovedToApp() {
  const { pathname, search } = useLocation()
  return <Navigate to={`${paths.app}${pathname}${search}`} replace />
}

export default function App() {
  const { t } = useTranslation()
  return (
    <ErrorBoundary>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
      </Route>

      {/* The URL says which form you are on, so the browser's back button
          and a shared link both behave. */}
      <Route path="/login" element={<SignIn initialMode="login" />} />
      <Route path="/register" element={<SignIn initialMode="register" />} />
      <Route path="/signin" element={<Navigate to={paths.login} replace />} />

      <Route path="/app" element={<RequireSession><AppShell /></RequireSession>}>
        <Route index element={<Overview />} />
        <Route path="workflows" element={<Workflows />} />
        <Route path="workflows/new" element={<WorkflowEditor />} />
        <Route path="workflows/:id" element={<WorkflowEditor />} />
        <Route path="services" element={<Services />} />
        <Route path="runs" element={<Runs />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={
          <EmptyState icon="search" title={t('notfound.title')} text={t('notfound.text')}
                      action={<Link className="btn btn-primary" to={paths.app}>{t('notfound.back')}</Link>} />
        } />
      </Route>

      <Route path="/workflows/*" element={<MovedToApp />} />
      <Route path="/services" element={<MovedToApp />} />
      <Route path="/runs" element={<MovedToApp />} />
      <Route path="/settings" element={<MovedToApp />} />

      <Route path="*" element={
        <PublicLayout>
          <div className="page page-narrow">
            <EmptyState icon="search" title={t('notfound.title')} text={t('notfound.text')}
                        action={<Link className="btn btn-primary" to={paths.landing}>{t('notfound.home')}</Link>} />
          </div>
        </PublicLayout>
      } />
    </Routes>
    </ErrorBoundary>
  )
}
