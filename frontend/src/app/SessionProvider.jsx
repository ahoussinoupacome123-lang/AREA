import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiError, login as apiLogin, logout as apiLogout, refreshSession, usingFake } from '../api/client.js'

const SessionCtx = createContext(null)
export const useSession = () => useContext(SessionCtx)

/**
 * Who is signed in.
 *
 * The access token is held in memory by the API client and nowhere else
 * (contract 8.1), so a reload has no session until /auth/refresh answers
 * from the httpOnly cookie. `ready` exists so the router can wait for that
 * one call instead of flashing the sign-in screen at someone who is in
 * fact signed in.
 *
 * RATE_LIMITED is not "signed out". The server allows ten /auth calls a
 * minute per address (AUTH_RATE_LIMIT_PER_MINUTE), and every reload and
 * every open tab spends one, so a few quick reloads — or a handful of tabs
 * — used to end with the person dumped on the sign-in screen holding a
 * perfectly good cookie. A 429 means "ask again later", so that is what
 * this does, backing off, before concluding anything.
 */
const RETRY_MS = [1200, 2600, 5000]
export default function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  // True when the bootstrap gave up because the server was rate limiting,
  // not because there was no session: the sign-in screen can say so.
  const [limited, setLimited] = useState(false)

  useEffect(() => {
    let alive = true
    let timer = null

    const attempt = (n) => {
      refreshSession()
        .then((s) => { if (alive) { setUser(s.user); setReady(true) } })
        .catch((err) => {
          if (!alive) return
          const wasLimited = err instanceof ApiError && err.code === 'RATE_LIMITED'
          if (wasLimited && n < RETRY_MS.length) {
            // The server may name its own interval; otherwise back off.
            const after = Number(err.details?.retry_after) * 1000
            timer = setTimeout(() => attempt(n + 1), Number.isFinite(after) && after > 0 ? after : RETRY_MS[n])
            return
          }
          // No cookie, or it expired: simply not signed in.
          if (wasLimited) setLimited(true)
          setReady(true)
        })
    }
    attempt(0)

    return () => { alive = false; if (timer) clearTimeout(timer) }
  }, [])

  const signIn = useCallback(async (email, password) => {
    setLimited(false)
    const session = await apiLogin(email, password)
    setUser(session.user)
    return session
  }, [])

  const signOut = useCallback(async () => {
    try { await apiLogout() } finally { setUser(null) }
  }, [])

  const value = useMemo(
    () => ({ user, ready, limited, signIn, signOut, fake: usingFake() }),
    [user, ready, limited, signIn, signOut],
  )
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}
