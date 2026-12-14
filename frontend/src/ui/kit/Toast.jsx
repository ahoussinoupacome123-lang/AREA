import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'

const ToastCtx = createContext(null)

/** `const toast = useToast(); toast.ok('Saved')` */
export const useToast = () => {
  const ctx = useContext(ToastCtx)
  if (!ctx) throw new Error('useToast outside ToastProvider')
  return ctx
}

const LIFETIME_MS = 5000
/* Matches the toast-out animation in design/motion.css. The message is kept
   in the list while it plays, then removed. */
const EXIT_MS = 140

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const timers = useRef(new Map())

  /**
   * Marks the message as leaving, lets it play out, then drops it.
   *
   * It stays in the list while it animates rather than being removed at
   * once: a message that disappears between two frames looks like a glitch,
   * and you cannot tell it from one you simply missed. Under reduced motion
   * the animation is collapsed to nothing and this is still correct — the
   * element is removed EXIT_MS later either way.
   */
  const dismiss = useCallback((id) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    const h = setTimeout(() => {
      setItems((list) => list.filter((t) => t.id !== id))
      timers.current.delete(id)
    }, EXIT_MS)
    const prev = timers.current.get(id) ?? []
    timers.current.set(id, [...prev, h])
  }, [])

  const push = useCallback((tone, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setItems((list) => [...list, { id, tone, message }])
    timers.current.set(id, [setTimeout(() => dismiss(id), LIFETIME_MS)])
    return id
  }, [dismiss])

  // Every pending timer is cleared on unmount, including the exit ones.
  useEffect(() => () => {
    timers.current.forEach((handles) => handles.forEach(clearTimeout))
    timers.current.clear()
  }, [])

  const api = useMemo(() => ({
    ok: (m) => push('ok', m),
    error: (m) => push('danger', m),
    info: (m) => push('neutral', m),
    dismiss,
  }), [push, dismiss])

  return (
    <ToastCtx.Provider value={api}>
      {children}
      {/*
        One live region for the whole app, present from the first render so
        the screen reader is already watching when a message arrives. An
        error is assertive; a confirmation is polite and must never
        interrupt what someone is reading.
      */}
      <div className="toasts" aria-live="polite" aria-atomic="false">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone !== 'neutral' ? `toast-${t.tone}` : ''}`}
               data-leaving={t.leaving ? 'true' : undefined}
               role={t.tone === 'danger' ? 'alert' : 'status'}>
            <Icon name={t.tone === 'danger' ? 'alert' : t.tone === 'ok' ? 'ok' : 'info'}
                  size={15} className="toast-icon" />
            <span className="grow">{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
