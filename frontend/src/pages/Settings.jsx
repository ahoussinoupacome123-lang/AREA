import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { apiBaseUrl, ping, ApiError } from '../api/client.js'
import { errorKey } from '../api/errors.js'
import { useSession } from '../app/SessionProvider.jsx'
import { useTheme } from '../app/ThemeProvider.jsx'
import { paths } from '../app/paths.js'
import { LOCALES } from '../i18n/index.js'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import { Field, Input, Select } from '../ui/kit/Field.jsx'
import { useToast } from '../ui/kit/Toast.jsx'
import { useState } from 'react'

/**
 * Settings.
 *
 * Only what the account and the client can actually change. The server
 * exposes no profile update, no password change and no account deletion, so
 * this page does not pretend to offer them.
 */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { user, signOut } = useSession()
  const { choice, setTheme } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    try {
      const { latencyMs } = await ping()
      toast.ok(t('server.reachable', { ms: latencyMs }))
    } catch (err) {
      toast.error(`${t('server.unreachable')} ${t(errorKey(err instanceof ApiError ? err.code : 'INTERNAL'))}`)
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="page-narrow">
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">{t('nav.settings')}</h1>
          <p className="page-sub">{t('settings.lead')}</p>
        </div>
      </div>

      <section className="card section" aria-labelledby="set-account">
        <div className="card-head"><h2 className="card-title" id="set-account">{t('settings.account')}</h2></div>
        <div className="card-body stack" style={{ gap: 'var(--space-4)' }}>
          <Field id="set-email" label={t('auth.email')} help={t('settings.email_help')}>
            {(p) => <Input {...p} value={user?.email ?? ''} readOnly />}
          </Field>
          <div>
            <Button variant="danger" icon="signOut"
                    onClick={async () => { await signOut(); navigate(paths.landing, { replace: true }) }}>
              {t('auth.sign_out')}
            </Button>
          </div>
        </div>
      </section>

      <section className="card section" aria-labelledby="set-appearance">
        <div className="card-head"><h2 className="card-title" id="set-appearance">{t('settings.appearance')}</h2></div>
        <div className="card-body stack" style={{ gap: 'var(--space-4)' }}>
          <div className="field">
            <span className="field-label" id="theme-label">{t('theme.label')}</span>
            <div className="segmented" role="group" aria-labelledby="theme-label">
              {['light', 'dark', 'system'].map((v) => (
                <button key={v} type="button" aria-pressed={choice === v} onClick={() => setTheme(v)}>
                  {t(`theme.${v}`)}
                </button>
              ))}
            </div>
            <p className="field-help">{t('settings.theme_help')}</p>
          </div>

          <Field id="set-lang" label={t('lang.label')} help={t('settings.lang_help')}>
            {(p) => (
              <Select {...p} value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}
                      style={{ maxWidth: 220 }}>
                {LOCALES.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
              </Select>
            )}
          </Field>
        </div>
      </section>

      <section className="card section" aria-labelledby="set-server">
        <div className="card-head"><h2 className="card-title" id="set-server">{t('server.title')}</h2></div>
        <div className="card-body stack" style={{ gap: 'var(--space-4)' }}>
          <Field id="set-server-url" label={t('server.address')} help={t('server.help')}>
            {(p) => <Input {...p} mono value={apiBaseUrl()} readOnly />}
          </Field>
          <div>
            <Button icon="runs" busy={checking} onClick={check}>{t('server.check')}</Button>
          </div>
        </div>
      </section>

      {/* The subject requires the web client to offer the Android APK. A plain
          <a download>, not a fetch: the browser has to hand the file to the
          phone's package installer, which a blob URL does not do. The file is
          served from public/, so it is part of the built site rather than
          something a separate step has to remember to copy. */}
      <section className="card section" aria-labelledby="set-mobile">
        <div className="card-head"><h2 className="card-title" id="set-mobile">{t('settings.mobile')}</h2></div>
        <div className="card-body stack" style={{ gap: 'var(--space-4)' }}>
          <p className="text-sm muted" style={{ margin: 0, maxWidth: 'var(--measure)' }}>
            {t('settings.mobile_help')}
          </p>
          <div>
            <a className="btn btn-primary" href="/client.apk" download>
              <Icon name="external" size={15} />
              {t('settings.download_apk')}
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
