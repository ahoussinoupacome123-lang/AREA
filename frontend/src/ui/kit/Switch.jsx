/**
 * A two-state switch.
 *
 * It is a real <button role="switch">, so the keyboard, the focus ring and
 * the announced state come from the platform. `label` names it; the state
 * is announced by aria-checked, never by colour.
 */
export default function Switch({ checked, onChange, label, disabled, busy }) {
  return (
    <button
      type="button" role="switch"
      aria-checked={checked} aria-label={label} aria-busy={busy || undefined}
      className="switch" disabled={disabled || busy}
      onClick={() => onChange(!checked)}
    />
  )
}
