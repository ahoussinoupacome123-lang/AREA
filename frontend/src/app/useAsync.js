import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client.js'

/**
 * Load something from the server, once per dependency change.
 *
 * Returns the three states a screen actually has — loading, failed, loaded —
 * rather than a bare value that is `null` for two different reasons. A page
 * that cannot tell "still loading" from "nothing there" shows an empty state
 * to someone whose data is a second away.
 */
export default function useAsync(fn, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ loading: enabled, data: null, code: null })
  const alive = useRef(true)
  const run = useRef(fn)
  run.current = fn

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, code: null }))
    try {
      const data = await run.current()
      if (alive.current) setState({ loading: false, data, code: null })
      return data
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'INTERNAL'
      if (alive.current) setState({ loading: false, data: null, code })
      return undefined
    }
  }, [])

  useEffect(() => {
    alive.current = true
    if (enabled) reload()
    else setState({ loading: false, data: null, code: null })
    return () => { alive.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  // `set` lets a page apply an optimistic change without a round trip.
  const set = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }))
  }, [])

  return { ...state, reload, set }
}
