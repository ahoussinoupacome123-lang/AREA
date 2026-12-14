import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Icon from '../ui/kit/Icon.jsx'
import { serverOrigin } from '../api/client.js'
import { paths, SECTIONS } from './paths.js'

/**
 * The footer lists what exists and nothing else.
 *
 * There is no public documentation site, no pricing page, no privacy policy
 * and no company address, so none are linked. The one real external
 * destination is the server's own OpenAPI page, which the stack serves; its
 * address is read from the configured server rather than written down, so it
 * stays correct wherever the stack runs.
 */
export default function PublicFooter() {
  const { t } = useTranslation()
  const docs = `${serverOrigin()}/api/v1/docs`

  const jump = (e, id) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <span className="site-brand">
            <span className="brand-mark" aria-hidden="true"><Icon name="trigger" size={15} strokeWidth={2} /></span>
            <span className="brand-name">{t('app.name')}</span>
          </span>
          <p className="text-sm muted">{t('site.footer.tagline')}</p>
        </div>

        <nav className="site-footer-col" aria-labelledby="f-product">
          <h2 className="site-footer-head" id="f-product">{t('site.footer.product')}</h2>
          <ul>
            <li><a href={`#${SECTIONS.product}`} onClick={(e) => jump(e, SECTIONS.product)}>{t('site.nav.product_tour')}</a></li>
            <li><a href={`#${SECTIONS.features}`} onClick={(e) => jump(e, SECTIONS.features)}>{t('site.nav.features')}</a></li>
            <li><a href={`#${SECTIONS.integrations}`} onClick={(e) => jump(e, SECTIONS.integrations)}>{t('site.nav.integrations')}</a></li>
            <li><a href={`#${SECTIONS.start}`} onClick={(e) => jump(e, SECTIONS.start)}>{t('site.nav.get_started')}</a></li>
          </ul>
        </nav>

        <nav className="site-footer-col" aria-labelledby="f-res">
          <h2 className="site-footer-head" id="f-res">{t('site.footer.resources')}</h2>
          <ul>
            <li>
              <a href={docs} target="_blank" rel="noreferrer">
                {t('site.footer.api_docs')} <Icon name="external" size={13} />
              </a>
            </li>
            <li><span className="muted">{t('site.footer.api_docs_note')}</span></li>
          </ul>
        </nav>

        <nav className="site-footer-col" aria-labelledby="f-acct">
          <h2 className="site-footer-head" id="f-acct">{t('site.footer.account')}</h2>
          <ul>
            <li><Link to={paths.login}>{t('site.nav.login')}</Link></li>
            <li><Link to={paths.register}>{t('site.nav.get_started')}</Link></li>
            <li><Link to={paths.app}>{t('site.nav.open_app')}</Link></li>
          </ul>
        </nav>
      </div>

      <div className="site-footer-base">
        <p className="text-xs muted">{t('site.footer.rights', { year: new Date().getFullYear() })}</p>
        <p className="text-xs muted">{t('site.footer.made')}</p>
      </div>
    </footer>
  )
}
