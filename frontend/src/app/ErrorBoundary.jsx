import { Component } from 'react'

/**
 * Without this, one thrown error unmounts the whole tree and leaves an empty
 * root — a black page that only a reload recovers from, with nothing said
 * about what happened. That is what users were hitting on the workflow
 * screen.
 *
 * A boundary cannot prevent the error; it contains it, keeps the shell alive
 * and, crucially, SHOWS what went wrong so it can be reported instead of
 * guessed at.
 *
 * Class component because React has no hook for this.
 */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Kept in the console as well: a screenshot of the panel may be cropped,
    // and the component stack is what names the culprit.
    console.error('[AREA] render error', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <section className="card" role="alert" style={{ margin: 'var(--space-5)' }}>
        <h2>{this.props.title ?? 'Something broke on this screen'}</h2>
        <p className="text-sm muted">
          The rest of the application is still running. Going back, or
          retrying, usually works.
        </p>
        <pre
          style={{
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            background: 'var(--surface-2)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)', padding: 'var(--space-3)',
            fontSize: 'var(--text-xs)', marginTop: 'var(--space-3)',
          }}
        >
          {String(error?.message ?? error)}
        </pre>
        <div className="actions" style={{ marginTop: 'var(--space-4)' }}>
          <button type="button" className="btn" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.history.back()}>
            Go back
          </button>
        </div>
      </section>
    )
  }
}
