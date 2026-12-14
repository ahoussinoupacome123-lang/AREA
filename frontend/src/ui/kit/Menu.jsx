import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * A dropdown menu.
 *
 * Opens on click, closes on Escape, on outside click and on choosing an
 * item; focus returns to the trigger. Arrow keys walk the items, because a
 * menu that can only be used with a mouse is a menu half the users cannot
 * reach.
 *
 * The panel is rendered in a PORTAL, at the document root, positioned from
 * the trigger's own rectangle. Absolutely positioned inside the row, it was
 * clipped by `.table-wrap`, whose `overflow-x: auto` establishes a clipping
 * box: the last item of a row menu was sliced off at the table's edge. No
 * amount of z-index fixes that - overflow clips a descendant whatever its
 * stacking order - so the panel has to leave the container entirely.
 *
 * Because it is fixed to the viewport, it closes on scroll and on resize
 * rather than drifting away from the button it belongs to.
 */
export default function Menu({ trigger, children, align = 'end' }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef(null)
  const panelRef = useRef(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const inside = (el) => wrap.current?.contains(el) || panelRef.current?.contains(el)
    const onDown = (e) => { if (!inside(e.target)) setOpen(false) }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        wrap.current?.querySelector('[aria-haspopup]')?.focus()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const items = [...(panelRef.current?.querySelectorAll('.menu-item:not([disabled])') ?? [])]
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

  const place = useCallback(() => {
    const btn = wrap.current?.firstElementChild
    if (!btn) return
    const r = btn.getBoundingClientRect()
    const GAP = 4
    const panel = panelRef.current
    const h = panel?.offsetHeight ?? 0
    const w = panel?.offsetWidth ?? 0
    // Flip above the trigger when there is no room below, so the menu is
    // never half off the bottom of the window.
    const below = window.innerHeight - r.bottom
    const top = below < h + GAP && r.top > h + GAP ? r.top - h - GAP : r.bottom + GAP
    const left = align === 'end' ? Math.max(GAP, r.right - w) : Math.min(r.left, window.innerWidth - w - GAP)
    setPos({ top, left })
  }, [align])

  useLayoutEffect(() => { if (open) place() }, [open, place])

  useEffect(() => {
    if (!open) return undefined
    // Fixed to the viewport: if the page moves under it, it would point at
    // nothing. Closing is more honest than following.
    const close = () => setOpen(false)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <div ref={wrap} style={{ display: 'inline-flex' }}>
      {trigger({ onClick: () => setOpen((v) => !v), 'aria-haspopup': 'menu',
                 'aria-expanded': open, 'aria-controls': open ? id : undefined })}
      {open && createPortal(
        <div className="menu" id={id} role="menu" ref={panelRef}
             style={{ position: 'fixed', top: pos.top, left: pos.left }}
             onClick={() => setOpen(false)}>
          {children}
        </div>,
        document.body,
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
