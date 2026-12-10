import { useTranslation } from 'react-i18next'
import { availableRefs } from '../builder/model.js'

/**
 * One parameter of one step.
 *
 * The reference picker is filtered by TYPE, which is only possible because
 * about.json gives a type per published key. Dropping a string where an
 * integer is expected is refused as the user does it, not by a 422 later.
 */
export default function ParamField({ draft, catalogue, nodeId, spec, value, onChange, problem }) {
  const { t } = useTranslation()
  const id = `${nodeId}-${spec.id}`
  const refs = availableRefs(draft, catalogue, nodeId, spec.type)

  return (
    <div className="param">
      <label htmlFor={id}>
        {spec.id}{spec.required && <span aria-hidden="true"> *</span>}
        {spec.required && <span className="sr-only"> ({t('builder.required')})</span>}
      </label>

      {spec.type === 'boolean' ? (
        <input id={id} type="checkbox" checked={value === 'true'}
               onChange={(e) => onChange(String(e.target.checked))} />
      ) : spec.options?.length ? (
        <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {spec.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input
          id={id} type={spec.type === 'integer' ? 'number' : 'text'}
          value={value ?? ''} onChange={(e) => onChange(e.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-err` : (spec.description ? `${id}-help` : undefined)}
        />
      )}

      {refs.length > 0 && (
        <>
          <label htmlFor={`${id}-ref`} className="sr-only">{t('builder.insert_reference')}</label>
          <select id={`${id}-ref`} value="" className="ref"
                  onChange={(e) => { if (e.target.value) onChange((value ?? '') + e.target.value) }}>
            <option value="">{t('builder.insert_reference')}</option>
            {refs.map((r) => <option key={r.path} value={r.path}>{r.from}.{r.key} ({r.type})</option>)}
          </select>
        </>
      )}

      {spec.description && !problem && <p id={`${id}-help`} className="help">{spec.description}</p>}
      {problem && <p id={`${id}-err`} className="help error">{problem}</p>}
    </div>
  )
}
