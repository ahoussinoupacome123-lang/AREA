import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ping, apiBaseUrl, ApiError } from '../api/client.js'
import { errorKey } from '../api/errors.js'

export default function ServerStatus() {
  const { t } = useTranslation()
  const [state, setState] = useState({ phase: 'idle' })

  async function check() {
    setState({ phase: 'busy' })
    try {
      const { latencyMs } = await ping()
      setState({ phase: 'ok', latencyMs })
    } catch (err) {
      // Every failure arrives as a CODE, which is why it can be shown in the
      // user's language. A sentence from the server could not be.
      const code = err instanceof ApiError ? err.code : 'INTERNAL'
      setState({ phase: 'error', code })
    }
  }

  const message =
    state.phase === 'busy' ? t('server.checking')
    : state.phase === 'ok' ? t('server.reachable', { ms: state.latencyMs })
    : state.phase === 'error' ? `${t('server.unreachable')} ${t(errorKey(state.code))}`
    : ''

  return (
    <section className="card" aria-labelledby="server-h">
      <h2 id="server-h">{t('server.title')}</h2>

      <label htmlFor="addr">{t('server.address')}</label>
      <input id="addr" type="text" value={apiBaseUrl()} readOnly aria-describedby="addr-help" />
      <p id="addr-help" className="help">{t('server.help')}</p>

      <button onClick={check} disabled={state.phase === 'busy'}>
        {t('server.check')}
      </button>

      {/* role=status + aria-live: in a single-page app the screen reader is
          told nothing when JavaScript swaps the content, so the result is
          announced explicitly. A full page load would get this for free. */}
      <p
        role="status"
        aria-live="polite"
        className={state.phase === 'error' ? 'result error' : 'result'}
      >
        {message}
      </p>

      {/* Never colour alone: the state is in the text as well as the styling. */}
    </section>
  )
}
