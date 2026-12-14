import { useTranslation } from 'react-i18next'
import Icon from '../kit/Icon.jsx'
import Button from '../kit/Button.jsx'

const KIND_ICON = { trigger: 'trigger', action: 'action', condition: 'condition' }

/**
 * A step docked on the rail.
 *
 * It is a button: the whole card selects the step for editing. The type label
 * ("TRIGGER • EMAIL") and confidence ("0.45") sit above the title so the
 * sequence reads at a glance, matching the reference workflow-builder UI.
 */
export default function StepCard({
  kind, role, title, summary, nodeId, selected, invalid, onSelect, onRemove, removeLabel,
  typeLabel, confidence,
}) {
  const { t } = useTranslation()
  return (
    <div className="step" data-kind={kind} data-invalid={invalid || undefined}>
      <div className="row" style={{ gap: 'var(--space-2)', alignItems: 'stretch' }}>
        <button type="button" className="step-card grow" aria-current={selected || undefined}
                onClick={onSelect}>
          <span className="step-ico" aria-hidden="true"><Icon name={KIND_ICON[kind]} size={16} /></span>
          <span className="step-main">
            {typeLabel && (
              <div className="step-meta">
                <span className="step-type">{typeLabel}</span>
                <span className="step-sep" aria-hidden="true">•</span>
                {confidence != null && <span className="step-confidence">{confidence}</span>}
              </div>
            )}
            <span className="step-role">{role}</span>
            <span className={`step-title ${title ? '' : 'step-title-empty'}`}>
              {title || t('builder.not_chosen')}
            </span>
            {summary && <span className="step-summary">{summary}</span>}
          </span>
          <span className="step-aside">
            {invalid && <Icon name="alert" size={15} style={{ color: 'var(--danger)' }} />}
            <code className="mono text-xs muted">{nodeId}</code>
          </span>
        </button>
        {/* The slot is always there, so the cards line up on the right even
            though a trigger cannot be removed. */}
        <span className="step-actions">
          {onRemove && (
            <Button variant="ghost" size="sm" icon="trash" aria-label={removeLabel} onClick={onRemove} />
          )}
        </span>
      </div>
    </div>
  )
}
