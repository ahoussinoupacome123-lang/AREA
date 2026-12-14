import { useEffect, useRef } from 'react'
import Button from './Button.jsx'

/**
 * A modal dialog.
 *
 * Three things make a modal usable rather than merely visible, and all three
 * are here: focus moves into it on open and back to the opener on close,
 * Tab is trapped inside it, and Escape closes it. Without them a keyboard
 * user is dropped behind the overlay with no way out.
 */
export default function Dialog({ open, onClose, title, children, footer, labelClose }) {
  const panel = useRef(null)
  const opener = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    opener.current = document.activeElement

    const node = panel.current
    const focusables = () => node.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    const first = focusables()[0]
    ;(first ?? node).focus()

    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key !== 'Tab') return
      const list = focusables()
      if (!list.length) return
      const a = list[0]
      const z = list[list.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = overflow
      // Returning focus is the half everyone forgets.
      if (opener.current instanceof HTMLElement) opener.current.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title"
           ref={panel} tabIndex={-1}>
        <div className="dialog-head row" style={{ justifyContent: 'space-between' }}>
          <h2 className="dialog-title" id="dlg-title">{title}</h2>
          <Button variant="ghost" size="sm" icon="close" aria-label={labelClose} onClick={onClose} />
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  )
}
