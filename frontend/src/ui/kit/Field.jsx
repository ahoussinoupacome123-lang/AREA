import { forwardRef, useId } from 'react'
import Icon from './Icon.jsx'

/**
 * A labelled control.
 *
 * The label is always visible and always bound — a placeholder is not a
 * label. An error is rendered next to the field it belongs to and wired
 * with aria-describedby, so a screen reader reaches it from the input
 * instead of hunting for a summary somewhere above.
 */
export function Field({ label, required, help, error, hint, children, id: givenId }) {
  const auto = useId()
  const id = givenId ?? auto
  const helpId = help ? `${id}-help` : undefined
  const errId = error ? `${id}-error` : undefined

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {required && <span className="field-req" aria-hidden="true">*</span>}
        {required && <span className="sr-only"> ({hint})</span>}
      </label>
      {children({ id, 'aria-describedby': [errId, helpId].filter(Boolean).join(' ') || undefined,
                  'aria-invalid': error ? true : undefined })}
      {error && (
        <p className="field-error" id={errId}>
          <Icon name="alert" size={13} className="alert-icon" />
          <span>{error}</span>
        </p>
      )}
      {help && !error && <p className="field-help" id={helpId}>{help}</p>}
    </div>
  )
}

/**
 * Refs are forwarded because a page sometimes has to put the cursor in a
 * particular field — the confirmation code, for one, which is the only thing
 * its screen is for. Without this the ref silently lands on nothing.
 */
export const Input = forwardRef(function Input({ className = '', mono = false, ...rest }, ref) {
  return <input ref={ref} className={`input ${mono ? 'input-mono' : ''} ${className}`} {...rest} />
})

export function Select({ className = '', children, ...rest }) {
  return <select className={`select ${className}`} {...rest}>{children}</select>
}

export function Textarea({ className = '', ...rest }) {
  return <textarea className={`textarea ${className}`} {...rest} />
}
