import Icon from './Icon.jsx'

/**
 * One button. Variants are visual only; what a button DOES is decided by
 * the caller.
 *
 * `busy` keeps the label in place and swaps the icon for a spinner, so the
 * control never changes width mid-click, and announces itself through
 * aria-busy rather than through the label alone.
 */
export default function Button({
  variant = 'default', size, icon, iconEnd, busy = false, block = false,
  className = '', children, type = 'button', disabled = false, ...rest
}) {
  const classes = [
    'btn',
    variant !== 'default' ? `btn-${variant}` : '',
    size ? `btn-${size}` : '',
    block ? 'btn-block' : '',
    !children ? 'btn-icon' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    // `disabled` is pulled out of the props above rather than left in the
    // spread: spread last would put the caller's `disabled={false}` back over
    // the computed value, and a busy button that stays clickable submits twice.
    <button type={type} className={classes} aria-busy={busy || undefined}
            disabled={disabled || busy} {...rest}>
      {busy ? <span className="spinner" /> : icon ? <Icon name={icon} size={size === 'sm' ? 14 : 16} /> : null}
      {children}
      {iconEnd && !busy ? <Icon name={iconEnd} size={14} /> : null}
    </button>
  )
}
