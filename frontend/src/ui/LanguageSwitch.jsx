import { useTranslation } from 'react-i18next'
import { LOCALES } from '../i18n/index.js'

export default function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  return (
    <div className="lang">
      {/* A real <label> bound to the control: a placeholder is not a label,
          and a screen reader reads this one. */}
      <label htmlFor="lang">{t('lang.label')}</label>
      <select id="lang" value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
        {LOCALES.map((l) => <option key={l} value={l}>{t(`lang.${l}`)}</option>)}
      </select>
    </div>
  )
}
