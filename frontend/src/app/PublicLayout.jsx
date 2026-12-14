import { Outlet } from 'react-router-dom'
import PublicNav from './PublicNav.jsx'
import PublicFooter from './PublicFooter.jsx'

/**
 * The public frame: marketing navigation and footer, and nothing from the
 * application. The sidebar, the top bar and the breadcrumbs belong to a
 * person with a session; a visitor should never see the furniture of a
 * product they have not signed in to.
 *
 * It takes `children` as well as an <Outlet> so the not-found page can use
 * the same frame without being a nested route.
 */
export default function PublicLayout({ children }) {
  return (
    <div className="site">
      <PublicNav />
      <main id="main" className="site-main">
        {children ?? <Outlet />}
      </main>
      <PublicFooter />
    </div>
  )
}
