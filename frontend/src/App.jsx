import { useTranslation } from 'react-i18next'
import LanguageSwitch from './ui/LanguageSwitch.jsx'
import ServerStatus from './ui/ServerStatus.jsx'

export default function App() {
  const { t } = useTranslation()
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header>
        <h1>{t('app.name')}</h1>
        <LanguageSwitch />
      </header>
      <main id="main">
        <p className="tagline">{t('app.tagline')}</p>
        <ServerStatus />
      </main>
    </>
  )
}
