import { useState } from 'react'

/**
 * Supplementary only.
 *
 * A tooltip is unreachable by touch and invisible to many assistive
 * technologies, so nothing may live only here: whatever it says is also the
 * control's accessible name. It appears on hover AND on keyboard focus,
 * which is the half that is usually missing.
 */
export default function Tooltip({ label, show = true, children }) {
  const [open, setOpen] = useState(false)
  if (!show) return children
  return (
    <span className="tip-wrap"
          onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {children}
      {open && <span className="tip" role="presentation">{label}</span>}
    </span>
  )
}
