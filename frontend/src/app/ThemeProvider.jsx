import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const KEY = 'area.theme'            // a preference, not a secret
const ThemeCtx = createContext(null)
export const useTheme = () => useContext(ThemeCtx)

const systemTheme = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

/**
 * Light and dark are both designed; neither is an inversion of the other.
 *
 * The stored value may be 'system', which keeps following the OS rather
 * than freezing whatever it happened to be on the day someone first
 * visited.
 */
export default function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(() => {
    try { return localStorage.getItem(KEY) ?? 'system' } catch { return 'system' }
  })
  const [system, setSystem] = useState(systemTheme)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return undefined
    const onChange = () => setSystem(systemTheme())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolved = choice === 'system' ? system : choice

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    // Lets the browser paint form controls and the scrollbar correctly even
    // before our CSS applies.
    document.documentElement.style.colorScheme = resolved
  }, [resolved])

  const set = useCallback((next) => {
    setChoice(next)
    try { next === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, next) } catch { /* private mode */ }
  }, [])

  const value = useMemo(() => ({ choice, resolved, setTheme: set }), [choice, resolved, set])
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>
}
