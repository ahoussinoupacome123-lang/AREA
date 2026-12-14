import { useTranslation } from 'react-i18next'
import { availableRefs } from '../../builder/model.js'
import { catalogueLabels, fieldLabel } from '../../i18n/catalogue.js'
import { Field, Input, Select } from '../kit/Field.jsx'

/**
 * One parameter of one step.
 *
 * The reference picker is filtered BY TYPE, which is only possible because
 * about.json publishes a type per key. Dropping a string where an integer is
 * expected is refused as the user does it, not by a 422 afterwards.
 */
export default function ParamField({ draft, catalogue, nodeId, spec, value, onChange, problem }) {
  const { t } = useTranslation()
  const id = `${nodeId}-${spec.id}`
  const refs = availableRefs(draft, catalogue, nodeId, spec.type, catalogueLabels(t))
  const manySources = new Set(refs.map((r) => r.from)).size > 1

  const control = (p) => {
    if (spec.type === 'boolean') {
      return (
        <label className="row" style={{ gap: 'var(--space-2)' }}>
          <input {...p} type="checkbox" className="checkbox"
                 checked={value === 'true'}
                 onChange={(e) => onChange(String(e.target.checked))} />
          <span className="text-sm">{spec.description ?? fieldLabel(t, spec.id)}</span>
        </label>
      )
    }
    if (spec.options?.length) {
      return (
        <Select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('builder.choose')}</option>
          {spec.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </Select>
      )
    }
    return (
      <Input {...p}
             type={spec.type === 'integer' ? 'number' : 'text'}
             value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    )
  }

  return (
    <div>
      {/* `subject_contains` is the server's parameter name, not a label a
          user can read — and not a label a French user can read at all,
          which is why this goes through the catalogue (i18n/catalogue.js). */}
      <Field id={id} label={fieldLabel(t, spec.id)} required={spec.required} hint={t('builder.required')}
             help={spec.type === 'boolean' ? undefined : spec.description}
             error={problem}>
        {control}
      </Field>

      {/* Values an earlier step publishes. Clicking one appends the
          reference rather than replacing what is typed, so a parameter can
          mix literal text and references. */}
      {refs.length > 0 && spec.type !== 'boolean' && (
        <div className="param-ref">
          <span className="text-xs muted">{t('builder.insert_reference')}</span>
          {refs.slice(0, 6).map((r) => (
            /* The chip reads as English. Which step it came from is only
               added when more than one step publishes values here, because
               naming it every time is noise when there is only one source.
               The title keeps the machine form for anyone who wants it. */
            <button type="button" key={r.path} className="ref-chip"
                    title={`${r.fromLabel} — ${r.path}`}
                    onClick={() => onChange((value ?? '') + r.path)}>
              {manySources ? `${r.fromLabel}: ${r.label}` : r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
