import Icon from './Icon.jsx'

/**
 * A status badge.
 *
 * Colour is never the only cue (WCAG 1.4.1): every badge carries a glyph and
 * a word. The glyph is aria-hidden because the word already says it.
 */
export default function Badge({ tone = 'neutral', icon, children, ...rest }) {
  return (
    <span className={`badge ${tone !== 'neutral' ? `badge-${tone}` : ''}`} {...rest}>
      {icon && <Icon name={icon} size={12} strokeWidth={2} />}
      {children}
    </span>
  )
}

/** The four run statuses the server can actually return, and nothing else. */
export const RUN_TONE = {
  success:  { tone: 'ok',      icon: 'ok' },
  failed:   { tone: 'danger',  icon: 'alert' },
  running:  { tone: 'info',    icon: 'running' },
  rejected: { tone: 'warn',    icon: 'skip' },
}
