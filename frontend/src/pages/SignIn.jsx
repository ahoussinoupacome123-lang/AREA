import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  register, confirmAccount, resendConfirmation, ApiError, usingFake, fakeConfirmationCode,
} from '../api/client.js'
import { errorKey } from '../api/errors.js'
import { useSession } from '../app/SessionProvider.jsx'
import { Field, Input } from '../ui/kit/Field.jsx'
import Button from '../ui/kit/Button.jsx'
import Icon from '../ui/kit/Icon.jsx'
import ServiceMark from '../ui/kit/ServiceMark.jsx'
import { LOCALES } from '../i18n/index.js'
import { paths } from '../app/paths.js'
import WorkflowFigure from './public/WorkflowFigure.jsx'
import useAsync from '../app/useAsync.js'
import { fetchAbout, loginProviders, serverOrigin } from '../api/client.js'

/**
 * M14 — register and sign in.
 *
 * Every failure below is a screen state we have actually seen, because this
 * was built against a server that refuses things on purpose rather than
 * against a happy path.
 */
export default function SignIn({ initialMode = 'login' }) {
  const { t, i18n } = useTranslation()
  const { user, ready, limited, signIn } = useSession()
  // The panel beside the form shows the thing being signed in to, built
  // from the server's own catalogue. It is decoration that happens to be
  // true; if the server is unreachable the figure falls back to role names.
  const about = useAsync(() => fetchAbout(), [])
  // Identity providers are a server fact, so the client asks rather than
  // assumes. See loginProviders() in api/client.js.
  const providers = loginProviders(about.data)
  const navigate = useNavigate()
  const location = useLocation()

  // The mode comes from the route, so /login and /register are real
  // addresses: the back button works and a link can point at either.
  const mode = initialMode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)    // { code, details }
  const errorRef = useRef(null)

  // Registering does not sign anyone in: the server mails six digits and the
  // account stays unusable until they come back. So this page has a second
  // step, and it keeps the password it was given, because once the code is
  // accepted it can sign the person in instead of making them type both
  // again. Nothing is stored anywhere; it lives in this component only.
  const [step, setStep] = useState('credentials')   // 'credentials' | 'code'
  const [code, setCode] = useState('')
  const [resent, setResent] = useState(false)
  const codeRef = useRef(null)

  // Already signed in? There is nothing to do on this page.
  if (ready && user) return <Navigate to={location.state?.from ?? paths.app} replace />

  /** Shows the failure and puts a screen reader on it. */
  function show(err) {
    const c = err instanceof ApiError ? err.code : 'INTERNAL'
    setError({ code: c, details: err instanceof ApiError ? err.details : {} })
    // A sighted user sees the message appear. Without moving focus, a
    // screen-reader user submits the form and is told nothing at all.
    requestAnimationFrame(() => errorRef.current?.focus())
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(null); setResent(false)
    try {
      if (mode === 'login') {
        await signIn(email, password)
        navigate(location.state?.from ?? paths.app, { replace: true })
      } else {
        await register(email, password)
        setStep('code')
        // The field that is now the whole point of the screen.
        requestAnimationFrame(() => codeRef.current?.focus())
      }
    } catch (err) {
      show(err)
    } finally {
      setBusy(false)
    }
  }

  async function submitCode(e) {
    e.preventDefault()
    setBusy(true); setError(null); setResent(false)
    try {
      await confirmAccount(email, code.trim())
      // Confirmed, and the password from a moment ago is still here: sign in
      // rather than hand back a form that asks for what we already have.
      await signIn(email, password)
      navigate(location.state?.from ?? paths.app, { replace: true })
    } catch (err) {
      show(err)
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    setBusy(true); setError(null); setResent(false)
    try {
      await resendConfirmation(email)
      setResent(true)
      setCode('')
      requestAnimationFrame(() => codeRef.current?.focus())
    } catch (err) {
      show(err)
    } finally {
      setBusy(false)
    }
  }

  // VALIDATION_FAILED names the offending fields, so the message can point
  // at them instead of saying "something is wrong".
  const fields = error?.code === 'VALIDATION_FAILED' ? (error.details.fields ?? {}) : {}
  // On the code step a VALIDATION_FAILED is always the code itself, and the
  // server deliberately will not say whether it was wrong or merely late.
  const codeError = step === 'code' && error?.code === 'VALIDATION_FAILED'

  return (
    <div className="auth page-enter">
      <div className="auth-panel">
        <Link to={paths.landing} className="auth-brand">
          <span className="brand-logo" aria-hidden="true" />
          <span className="sr-only">{t('app.name')}</span>
        </Link>

        <h1 className="auth-title">
          {step === 'code' ? t('auth.confirm_title') : t(mode === 'login' ? 'auth.sign_in' : 'auth.create_account')}
        </h1>
        <p className="auth-lead">{step === 'code' ? t('auth.confirm_lead', { email }) : t('app.tagline')}</p>

        {error && (
          <div className="alert alert-danger" role="alert" tabIndex={-1} ref={errorRef}>
            <Icon name="alert" size={15} className="alert-icon" />
            <span>
              {codeError ? t('auth.code_invalid') : t(errorKey(error.code))}
              {error.code === 'AUTH_NOT_CONFIRMED' && ` ${t('auth.not_confirmed')}`}
              {error.code === 'RATE_LIMITED' && error.details.retry_after
                && ` ${t('auth.retry_after', { s: error.details.retry_after })}`}
            </span>
          </div>
        )}

        {/* Being rate limited is not being signed out. Saying so stops the
            person retyping a password that was never the problem. */}
        {limited && !error && (
          <div className="alert alert-warn" role="status">
            <Icon name="alert" size={15} className="alert-icon" />
            <span>{t('auth.limited_bootstrap')}</span>
          </div>
        )}

        {step === 'code' && !error && (
          <div className="alert alert-ok" role="status">
            <Icon name="ok" size={15} className="alert-icon" />
            <span>{resent ? t('auth.code_resent') : t('auth.check_your_mail')}</span>
          </div>
        )}

        {/* No mail is sent against the fake server, so the code it accepts is
            printed here rather than left as a secret nobody can discover. */}
        {step === 'code' && usingFake() && (
          <p className="text-xs muted">{t('auth.fake_code', { code: fakeConfirmationCode() })}</p>
        )}

        {step === 'code' ? (
          <form onSubmit={submitCode} noValidate className="auth-form">
            <Field id="code" label={t('auth.code')} required hint={t('builder.required')}
                   help={t('auth.code_help')}
                   error={codeError ? t('auth.code_invalid') : undefined}>
              {(p) => (
                <Input {...p} ref={codeRef} type="text" required
                       /* A one-time code: phones offer it from the mail or
                          SMS, and the numeric keypad opens instead of the
                          alphabet. inputMode rather than type="number",
                          which would add a spinner and drop leading zeros. */
                       inputMode="numeric" autoComplete="one-time-code"
                       pattern="[0-9]{6}" maxLength={6} className="input-code"
                       value={code}
                       onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              )}
            </Field>

            <Button type="submit" variant="primary" size="lg" block busy={busy}
                    disabled={code.length < 6}>
              {t('auth.confirm_account')}
            </Button>

            <p className="auth-switch">
              <button type="button" className="link" onClick={resend} disabled={busy}>
                {t('auth.resend_code')}
              </button>
              {' · '}
              {/* Mistyped the address: go back rather than start again. */}
              <button type="button" className="link" disabled={busy}
                      onClick={() => { setStep('credentials'); setCode(''); setError(null); setResent(false) }}>
                {t('auth.change_email')}
              </button>
            </p>
          </form>
        ) : (
        <form onSubmit={submit} noValidate className="auth-form">
          <Field id="email" label={t('auth.email')} required hint={t('builder.required')}
                 error={fields.email ? t('auth.email_invalid') : undefined}>
            {(p) => (
              <Input {...p} type="email" autoComplete="email" required autoFocus
                     value={email} onChange={(e) => setEmail(e.target.value)} />
            )}
          </Field>

          <Field id="password" label={t('auth.password')} required hint={t('builder.required')}
                 help={mode === 'register' ? t('auth.password_rule') : undefined}
                 error={fields.password ? t('auth.password_too_short') : undefined}>
            {(p) => (
              <Input {...p} type="password" required
                     autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                     value={password} onChange={(e) => setPassword(e.target.value)} />
            )}
          </Field>

          <Button type="submit" variant="primary" size="lg" block busy={busy}>
            {t(mode === 'login' ? 'auth.sign_in' : 'auth.create_account')}
          </Button>
        </form>
        )}

        {/* Shown only when the server advertises a configured provider.
            Nothing appears today, and nothing here needs changing when F1
            lands: the server starts answering with a provider list and the
            buttons arrive with it. A button built on a constant would send
            people to a 501. */}
        {step !== 'code' && providers.length > 0 && (
          <>
            <p className="auth-or"><span>{t('auth.or')}</span></p>
            <div className="auth-oidc">
              {providers.map((p) => (
                /* A plain link, not a fetch: the flow is server-driven and
                   leaves the single-page app entirely (contract 8.2b), so a
                   full navigation is the honest thing. */
                <a key={p.id} className="btn btn-ghost btn-lg btn-block"
                   href={`${serverOrigin()}/api/v1/auth/oidc/${p.id}/start?client=web`}>
                  <ServiceMark id={p.id} />
                  {t('auth.continue_with', { provider: p.name })}
                </a>
              ))}
            </div>
          </>
        )}

        {step !== 'code' && (
        <p className="auth-switch">
          <Link className="link" to={mode === 'login' ? paths.register : paths.login}>
            {t(mode === 'login' ? 'auth.switch_to_register' : 'auth.switch_to_login')}
          </Link>
        </p>
        )}

        <div className="auth-foot">
          <label className="sr-only" htmlFor="auth-lang">{t('lang.label')}</label>
          <select id="auth-lang" className="select" style={{ width: 'auto', minHeight: 28 }}
                  value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
            {LOCALES.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
          </select>
          {usingFake() && <span className="badge badge-warn">{t('fake.short')}</span>}
        </div>
      </div>

      {/* What is on the other side of the form: the product itself, drawn
          from the live catalogue, with the three things it does. A sign-in
          page is the first screen most people see — it should look like the
          application, not like a gate in front of it. */}
      <aside className="auth-aside" aria-labelledby="auth-aside-h">
        <div className="auth-aside-inner">
          <h2 id="auth-aside-h" className="auth-aside-title">{t('marketing.headline')}</h2>
          <ul className="auth-points">
            {['marketing.point_1', 'marketing.point_2', 'marketing.point_3'].map((k) => (
              <li key={k}><Icon name="check" size={15} /><span>{t(k)}</span></li>
            ))}
          </ul>
          <div className="auth-figure" data-enter>
            <WorkflowFigure catalogue={about.data ? {
              actions: (about.data.services ?? []).flatMap((x) => x.actions ?? []),
              reactions: (about.data.services ?? []).flatMap((x) => x.reactions ?? []),
              conditions: about.data.conditions ?? [],
            } : null} />
          </div>
        </div>
      </aside>
    </div>
  )
}
