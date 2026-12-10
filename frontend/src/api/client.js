// The ONE place this client talks to the application server.
//
// Mirrors AreaApi in the Android client on purpose: when the OpenAPI
// description is frozen (M8) the generated types replace the hand-written
// shapes in here, and nothing outside this file changes.
//
// Contract: docs/api-contract.md
//   3    snake_case on the wire, Bearer on Authorization
//   4    every error carries a machine-readable code
//   8.1  the access token lives in memory only, never in localStorage

import { handle as fakeHandle, isFake } from './fakeServer.js'

// The server mounts every route under this prefix (backend/src/setup.ts,
// API_PREFIX). It belongs here and nowhere else: no caller writes it.
const API_PREFIX = '/api/v1'
const ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080').replace(/\/+$/, '')
const BASE_URL = `${ORIGIN}${API_PREFIX}`
const TIMEOUT_MS = 10_000

// In memory, deliberately. localStorage is readable by any script on the page,
// so one XSS anywhere in the builder would hand over a session. A reload costs
// one silent /auth/refresh call, which the user never sees.
let accessToken = null
export const setAccessToken = (t) => { accessToken = t }
export const getAccessToken = () => accessToken

/** An error we can translate, because it carries a code. */
export class ApiError extends Error {
  constructor(code, message, details, status) {
    super(message ?? code)
    this.name = 'ApiError'
    this.code = code
    this.details = details ?? {}
    this.status = status
  }
}

export const NETWORK_ERROR = 'NETWORK_UNREACHABLE'
export const TIMEOUT_ERROR = 'NETWORK_TIMEOUT'

/**
 * Every call goes through here, so the timeout, the Authorization header and
 * the error envelope are handled in exactly one place.
 */
export async function request(path, { method = 'GET', body, signal } = {}) {
  // Until M1 and M8 land, requests go to the fake server. Flipping
  // VITE_USE_FAKE_API to false is the whole switch to the real one: nothing
  // outside this file knows which answered.
  if (isFake()) {
    try {
      return await fakeHandle(path, { method, body })
    } catch (err) {
      const env = err.__envelope
      if (!env) throw new ApiError('INTERNAL', String(err), {}, 0)
      throw new ApiError(env.body.error.code, env.body.error.message, env.body.error.details, env.status)
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true })

  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      // The refresh token is an httpOnly cookie on the web (contract 8.1),
      // so the browser must be allowed to send it.
      credentials: 'include',
    })
  } catch (err) {
    clearTimeout(timer)
    throw new ApiError(controller.signal.aborted ? TIMEOUT_ERROR : NETWORK_ERROR, String(err), {}, 0)
  }
  clearTimeout(timer)

  const text = await response.text()
  let payload = null
  try { payload = text ? JSON.parse(text) : null } catch { /* not JSON; handled below */ }

  if (!response.ok) {
    const e = payload?.error
    // A server that answers without our envelope is still an error we must
    // name, never an unexplained blank screen.
    throw new ApiError(e?.code ?? 'INTERNAL', e?.message, e?.details, response.status)
  }
  return payload
}

/** Liveness. The three back-end spikes and the Compose stack all answer this. */
export async function ping() {
  const started = performance.now()
  const body = await request('/ping')
  return { body, latencyMs: Math.round(performance.now() - started) }
}

/**
 * The connector catalogue. The builder is built from this at runtime and never
 * hard-codes a service, which the subject requires by name.
 */
export const fetchAbout = () => request('/about.json')

export const apiBaseUrl = () => (isFake() ? 'fake server (VITE_USE_FAKE_API)' : BASE_URL)
export const serverOrigin = () => ORIGIN
export const usingFake = isFake

// --- auth ------------------------------------------------------------------
// Shapes from backend/docs/openapi-v0-proposal.yaml.

export const register = (email, password) =>
  request('/auth/register', { method: 'POST', body: { email, password } })

export async function login(email, password) {
  const session = await request('/auth/login', { method: 'POST', body: { email, password } })
  setAccessToken(session.access_token)
  return session
}

export async function logout() {
  try { await request('/auth/logout', { method: 'POST' }) } finally { setAccessToken(null) }
}

export const me = () => request('/me')

// --- workflows (M23) -------------------------------------------------------
export const listWorkflows = () => request('/workflows')
export const createWorkflow = (input) => request('/workflows', { method: 'POST', body: input })
export const setEnabled = (id, enabled) =>
  request(`/workflows/${id}/enabled`, { method: 'PUT', body: { enabled } })

/**
 * Dry run of the same validation POST /workflows performs, writing nothing.
 *
 * This endpoint is why the builder can give immediate feedback without the
 * rules existing twice. The browser could re-implement "a condition has two
 * branches that do not merge" - and then the Android client would not have it,
 * and the two would drift. The server stays the only authority; the builder
 * just asks early. (docs/architecture-questions.md, Pacome.)
 */
export const validateWorkflow = (input) =>
  request('/workflows/validate', { method: 'POST', body: input })
