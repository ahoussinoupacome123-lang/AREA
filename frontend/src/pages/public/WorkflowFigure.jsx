import { useTranslation } from 'react-i18next'
import { capName } from '../../i18n/catalogue.js'
import Icon from '../../ui/kit/Icon.jsx'

/**
 * The product, drawn in its own language.
 *
 * This is the builder's own shape — one rail, steps in run order, a single
 * test that forks into two branches that each end — rendered from the real
 * connector ids the server publishes. It is the hero because it is the thing
 * AREA does, and because a reader who has never seen the product can follow
 * it without a caption.
 *
 * It carries no numbers and no execution results: nothing here is a claim
 * about data. The ids are read from the live catalogue when it answers, and
 * fall back to the ones the project ships with when it does not, so the
 * figure never invents an integration.
 */
export default function WorkflowFigure({ catalogue }) {
  const { t } = useTranslation()

  const pick = (kind, preferred) => {
    const list = catalogue?.[kind] ?? []
    return list.find((c) => c.id === preferred) ?? list[0] ?? null
  }

  const trigger = pick('actions', 'github.issue_assigned')
  const test = pick('conditions', 'text.contains')
  const pass = pick('reactions', 'discord.send_message')
  const fail = pick('reactions', 'notion.create_page')

  // Without a catalogue the figure still reads: it shows the SHAPE, with the
  // roles named instead of connector ids.
  // about.json names the connector in English; the catalogue says it in the
  // reader's language and falls back to that name (i18n/catalogue.js).
  const name = (c, fallbackKey) => (c ? capName(t, c.id, c.name) : t(fallbackKey))
  const id = (c) => c?.id ?? null

  return (
    <figure className="wf-figure" aria-labelledby="wf-figure-cap">
      <figcaption className="sr-only" id="wf-figure-cap">{t('site.hero.figure_alt')}</figcaption>

      <div className="wf-fig-run">
        <Node kind="trigger" role={t('builder.when')} title={name(trigger, 'builder.trigger')} id={id(trigger)} />
        <Node kind="condition" role={t('builder.condition')} title={name(test, 'builder.test')} id={id(test)} />

        <div className="wf-fig-fork">
          <div className="wf-fig-branch" data-outcome="true">
            <p className="wf-fig-branch-head">
              <span className="branch-glyph" aria-hidden="true" />{t('builder.if_true')}
            </p>
            <Node kind="action" role={t('builder.action')} title={name(pass, 'builder.action')} id={id(pass)} />
          </div>
          <div className="wf-fig-branch" data-outcome="false">
            <p className="wf-fig-branch-head">
              <span className="branch-glyph" aria-hidden="true" />{t('builder.if_false')}
            </p>
            <Node kind="action" role={t('builder.action')} title={name(fail, 'builder.action')} id={id(fail)} />
          </div>
        </div>
      </div>
    </figure>
  )
}

const ICON = { trigger: 'trigger', action: 'action', condition: 'condition' }

function Node({ kind, role, title, id }) {
  return (
    <div className="wf-fig-node" data-kind={kind}>
      <span className="step-ico" aria-hidden="true"><Icon name={ICON[kind]} size={16} /></span>
      <span className="wf-fig-main">
        <span className="step-role">{role}</span>
        <span className="wf-fig-title">{title}</span>
      </span>
      {id && <code className="wf-fig-id mono">{id}</code>}
    </div>
  )
}
