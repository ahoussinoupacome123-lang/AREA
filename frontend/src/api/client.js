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

import { handle as fakeHandle, isFake, FAKE_CONFIRMATION_CODE } from './fakeServer.js'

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
  // Requests go to the real server unless the development fixture has been
  // turned on explicitly (VITE_USE_FAKE_API=true). Which one answered is
  // known nowhere outside this file.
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

/**
 * The external identity providers this server has CONFIGURED for login.
 *
 * Contract 8.2b. The answer comes from the server, never from a constant
 * here: a provider needs a client id and secret that only the deployment
 * knows, so a button hard-coded in the client would be a promise the server
 * cannot keep. An empty list means no button, which is the correct state
 * today - the OIDC routes answer NOT_IMPLEMENTED until F1 lands.
 *
 * `login.providers` is absent on servers older than that field; absent and
 * empty mean the same thing here.
 */
export const loginProviders = (about) => about?.login?.providers ?? []

export const apiBaseUrl = () => (isFake() ? 'fake server (VITE_USE_FAKE_API)' : BASE_URL)
export const serverOrigin = () => ORIGIN
export const usingFake = isFake
// Only meaningful while usingFake() is true; the sign-in page shows it there
// so nobody has to go looking for a code that was never mailed.
export const fakeConfirmationCode = () => FAKE_CONFIRMATION_CODE

// --- auth ------------------------------------------------------------------
// Shapes from backend/docs/openapi-v0-proposal.yaml.

export const register = (email, password) =>
  request('/auth/register', { method: 'POST', body: { email, password } })

/**
 * Finishes a manual registration with the six digits that were mailed.
 *
 * Code, not a link: a link has to survive a mail client rewriting it and
 * lands the person in whatever browser that client prefers, which on a phone
 * is rarely the one they registered in. Six digits are read on one device and
 * typed on another.
 *
 * The address goes with the code because the server stores the code hashed
 * under the account id — it has nothing to look up without knowing whose
 * code this is. (Contract 8.1; POST /auth/confirm.)
 */
export const confirmAccount = (email, code) =>
  request('/auth/confirm', { method: 'POST', body: { email, code } })

/** 202 whatever happens, including for an address with no account. */
export const resendConfirmation = (email) =>
  request('/auth/confirm/resend', { method: 'POST', body: { email } })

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

export const getWorkflow = (id) => request(`/workflows/${id}`)
export const replaceWorkflow = (id, input) => request(`/workflows/${id}`, { method: 'PUT', body: input })
export const deleteWorkflow = (id) => request(`/workflows/${id}`, { method: 'DELETE' })

/**
 * What the workflows did, newest first (contract 8.3).
 *
 * There is no `GET /runs/:id` on the server, so a run's detail is read from
 * the object the list already returns — it carries the per-node outcomes.
 * Inventing a single-run endpoint here would be a client that only works
 * against a server that does not exist.
 */
export const listRuns = (workflowId) =>
  request(`/runs${workflowId ? `?workflow_id=${encodeURIComponent(workflowId)}` : ''}`)

// --- services --------------------------------------------------------------
/** One entry per service in the catalogue, with whether this user connected it. */
export const listServices = () => request('/services')

/**
 * Begin OAuth2 delegation. The provider redirects to the SERVER, never to a
 * client (contract 8.2); the server sends the browser back to
 * /services?service=…&status=… when it is done.
 */
export const startOAuthConnect = (service) =>
  request(`/oauth/${encodeURIComponent(service)}/start?client=web`, { method: 'POST' })

/**
 * Re-establish a session after a reload.
 *
 * The access token lives in memory only (contract 8.1), so a refresh is the
 * cost of not putting it in localStorage where any script on the page could
 * read it. The refresh token is an httpOnly cookie the browser sends itself.
 */
export async function refreshSession() {
  const session = await request('/auth/refresh', { method: 'POST' })
  setAccessToken(session.access_token)
  return session
}
