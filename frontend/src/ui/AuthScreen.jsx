import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { login, register, ApiError } from '../api/client.js'
import { errorKey } from '../api/errors.js'

/**
 * M14 — register and sign in.
 *
 * Built against the fake server, so every failure below is a screen state we
 * have actually seen rather than one we hope the server never produces.
 */
export default function AuthScreen({ onSignedIn }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState('login')      // 'login' | 'register'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)       // { code, details }
  const [done, setDone] = useState(false)
  const errorRef = useRef(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(null); setDone(false)
    try {
      if (mode === 'login') {
        const session = await login(email, password)
        onSignedIn(session)
      } else {
        await register(email, password)
        setDone(true)
      }
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'INTERNAL'
      setError({ code, details: err instanceof ApiError ? err.details : {} })
      // Move focus to the error. A sighted user sees it appear; without this a
      // screen-reader user submits the form and is told nothing at all.
      requestAnimationFrame(() => errorRef.current?.focus())
    } finally {
      setBusy(false)
    }
  }

  // VALIDATION_FAILED names the offending fields in `details`, so the message
  // can point at them instead of saying "something is wrong".
  const fieldProblems = error?.code === 'VALIDATION_FAILED' ? (error.details.fields ?? {}) : {}
  const invalid = (f) => Boolean(fieldProblems[f])

  return (
    <section className="card" aria-labelledby="auth-h">
      <h2 id="auth-h">{t(mode === 'login' ? 'auth.sign_in' : 'auth.create_account')}</h2>

      {error && (
        <div
          className="result error"
          role="alert"
          tabIndex={-1}
          ref={errorRef}
        >
          {t(errorKey(error.code))}
          {error.code === 'AUTH_FORBIDDEN' && error.details.reason === 'account_not_confirmed'
            && ` ${t('auth.not_confirmed')}`}
          {error.code === 'RATE_LIMITED' && error.details.retry_after
            && ` ${t('auth.retry_after', { s: error.details.retry_after })}`}
        </div>
      )}

      {done && <p className="result" role="status" aria-live="polite">{t('auth.check_your_mail')}</p>}

      <form onSubmit={submit} noValidate>
        <label htmlFor="email">{t('auth.email')}</label>
        <input
          id="email" type="email" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)}
          aria-invalid={invalid('email') || undefined}
          aria-describedby={invalid('email') ? 'email-err' : undefined}
        />
        {invalid('email') && <p id="email-err" className="help error">{t('auth.email_invalid')}</p>}

        <label htmlFor="password">{t('auth.password')}</label>
        <input
          id="password" type="password" required
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)}
          aria-invalid={invalid('password') || undefined}
          aria-describedby={mode === 'register' ? 'pw-help' : (invalid('password') ? 'pw-err' : undefined)}
        />
        {mode === 'register' && <p id="pw-help" className="help">{t('auth.password_rule')}</p>}
        {invalid('password') && <p id="pw-err" className="help error">{t('auth.password_too_short')}</p>}

        <button type="submit" disabled={busy}>
          {busy ? t('auth.working') : t(mode === 'login' ? 'auth.sign_in' : 'auth.create_account')}
        </button>
      </form>

      <p className="help">
        <button
          type="button" className="link"
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); setDone(false) }}
        >
          {t(mode === 'login' ? 'auth.switch_to_register' : 'auth.switch_to_login')}
        </button>
      </p>
    </section>
  )
}
