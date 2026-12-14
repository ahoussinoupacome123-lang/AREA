import { useEffect, useId, useRef, useState } from 'react'

/**
 * A dropdown menu.
 *
 * Opens on click, closes on Escape, on outside click and on choosing an
 * item; focus returns to the trigger. Arrow keys walk the items, because a
 * menu that can only be used with a mouse is a menu half the users cannot
 * reach.
 */
export default function Menu({ trigger, children, align = 'end' }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        wrap.current?.querySelector('[aria-haspopup]')?.focus()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const items = [...wrap.current.querySelectorAll('.menu-item:not([disabled])')]
      if (!items.length) return
      const i = items.indexOf(document.activeElement)
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i <= 0 ? items.length - 1 : i - 1)
      items[next].focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrap} style={{ position: 'relative', display: 'inline-flex' }}>
      {trigger({ onClick: () => setOpen((v) => !v), 'aria-haspopup': 'menu',
                 'aria-expanded': open, 'aria-controls': open ? id : undefined })}
      {open && (
        <div className="menu" id={id} role="menu"
             style={{ top: 'calc(100% + 4px)', [align === 'end' ? 'right' : 'left']: 0 }}
             onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  )
}

export function MenuItem({ icon, danger, as: As = 'button', children, ...rest }) {
  return (
    <As role="menuitem" className={`menu-item ${danger ? 'menu-item-danger' : ''}`}
        {...(As === 'button' ? { type: 'button' } : {})} {...rest}>
      {icon}
      {children}
    </As>
  )
}
