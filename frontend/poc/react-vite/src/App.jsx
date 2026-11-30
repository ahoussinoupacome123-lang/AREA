import { useState } from 'react'

const DEFAULT_BASE_URL = 'http://localhost:8080'
const EXPECTED_BODY = '{"status":"ok"}'

export default function App() {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState(null)

  async function ping(event) {
    event.preventDefault()
    setPending(true)
    setResult(null)

    const url = `${baseUrl.replace(/\/+$/, '')}/ping`
    const startedAt = performance.now()

    try {
      const response = await fetch(url)
      const body = await response.text()
      const elapsed = Math.round(performance.now() - startedAt)
      setResult({
        ok: response.ok && body.trim() === EXPECTED_BODY,
        status: `${response.status} ${response.statusText}`,
        body,
        elapsed,
        url,
      })
    } catch (error) {
      setResult({
        ok: false,
        status: 'request failed',
        body: String(error),
        elapsed: Math.round(performance.now() - startedAt),
        url,
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <main>
      <h1>AREA — front-end PoC</h1>
      <p className="sub">React + Vite. Calls <code>GET /ping</code> on the application server.</p>

      <form onSubmit={ping}>
        <label htmlFor="base-url">Application server address</label>
        <input
          id="base-url"
          type="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder={DEFAULT_BASE_URL}
          required
        />
        <button type="submit" disabled={pending}>
          {pending ? 'Pinging…' : 'Ping the server'}
        </button>
      </form>

      {result && (
        <div className="result" data-state={result.ok ? 'ok' : 'ko'} role="status" aria-live="polite">
          <p className="verdict" data-state={result.ok ? 'ok' : 'ko'}>
            {result.ok ? 'PASS — body is exactly ' + EXPECTED_BODY : 'FAIL — see below'}
          </p>
          <pre>{result.body}</pre>
          <dl>
            <dt>URL</dt><dd>{result.url}</dd>
            <dt>Status</dt><dd>{result.status}</dd>
            <dt>Round trip</dt><dd>{result.elapsed} ms</dd>
          </dl>
        </div>
      )}
    </main>
  )
}
