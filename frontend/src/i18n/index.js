// Two languages from the first commit, not retrofitted.
//
// The subject requires both clients to work in at least two languages across
// the whole main flow. Hunting down hardcoded strings in a finished app is a
// week; using t() from the start costs nothing.

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import fr from './fr.json'

export const LOCALES = ['en', 'fr']

const initial = (() => {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('area.locale') : null
  if (LOCALES.includes(saved)) return saved
  const nav = typeof navigator !== 'undefined' ? navigator.language.slice(0, 2) : 'en'
  return LOCALES.includes(nav) ? nav : 'en'
})()

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React escapes already
})

// Keep <html lang> in step: a screen reader chooses its pronunciation engine
// from this attribute. WCAG AA, and the cheapest accessibility win there is.
const syncHtmlLang = (lng) => { document.documentElement.lang = lng }
syncHtmlLang(i18n.language)
i18n.on('languageChanged', (lng) => {
  syncHtmlLang(lng)
  try { localStorage.setItem('area.locale', lng) } catch { /* private mode */ }
})

export default i18n
