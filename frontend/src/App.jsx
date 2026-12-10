import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import LanguageSwitch from './ui/LanguageSwitch.jsx'
import ServerStatus from './ui/ServerStatus.jsx'
import AuthScreen from './ui/AuthScreen.jsx'
import Builder from './ui/Builder.jsx'
import { usingFake, logout } from './api/client.js'

export default function App() {
  const { t } = useTranslation()
  const [session, setSession] = useState(null)

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header>
        <h1>{t('app.name')}</h1>
        <LanguageSwitch />
      </header>

      {/* Visible, never hidden: a client talking to a fake server must say so,
          or someone demonstrates the fake by accident. */}
      {usingFake() && <p className="banner" role="note">{t('fake.banner')}</p>}

      <main id="main">
        {session ? (
          <section className="card" aria-labelledby="home-h">
            <h2 id="home-h">{t('app.name')}</h2>
            <p>{t('auth.signed_in_as', { email: session.user.email })}</p>
            <button onClick={() => { logout(); setSession(null) }}>{t('auth.sign_out')}</button>
          </section>
        ) : null}
        {session ? (
          <Builder />
        ) : (
          <>
            <p className="tagline">{t('app.tagline')}</p>
            <AuthScreen onSignedIn={setSession} />
          </>
        )}
        <ServerStatus />
      </main>
    </>
  )
}
