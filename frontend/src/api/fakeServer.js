// A fake application server, answering the shapes in
// backend/docs/openapi-v0-proposal.yaml.
//
// Why this exists: M1 and M8 are not delivered, and a client written only
// against a happy path does not survive a demo. Murchid did the same on
// Android (mobile/docs/M15-M24-against-a-fake-server.md); this is the web
// side of the same decision, so both clients are exercised against the same
// contract before the server exists.
//
// It refuses things ON PURPOSE. Every refusal below is a case the real server
// will produce, and each one is a screen state we would otherwise discover
// during the defence.

const LATENCY_MS = 350
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const fail = (status, code, details) => {
  const e = new Error(code)
  e.__envelope = { status, body: { error: { code, message: `fake: ${code}`, details: details ?? {} } } }
  throw e
}

// One confirmed account, one that exists but was never confirmed.
const USERS = {
  'pacome@epitech.eu': { password: 'correct-horse', confirmed: true, id: 'u-1' },
  'ghost@epitech.eu': { password: 'correct-horse', confirmed: false, id: 'u-2' },
}

let loginAttempts = 0

export async function handle(path, { method = 'GET', body } = {}) {
  await wait(LATENCY_MS)

  if (path === '/ping') return { status: '"ok"' }

  if (path === '/auth/register' && method === 'POST') {
    const problems = {}
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body?.email ?? '')) problems.email = 'format'
    if ((body?.password ?? '').length < 12) problems.password = 'too_short'
    // The server validates, not the browser. A client-side check is a
    // convenience; this is the authority.
    if (Object.keys(problems).length) fail(422, 'VALIDATION_FAILED', { fields: problems })
    return { id: 'u-new', email: body.email, confirmed: false }
  }

  if (path === '/auth/login' && method === 'POST') {
    loginAttempts += 1
    // SEC-AUTH: credential stuffing is the attack this feature must show
    // protection against, so the fake rate-limits like the real one will.
    if (loginAttempts > 5) fail(429, 'RATE_LIMITED', { retry_after: 30 })

    const user = USERS[body?.email]
    if (!user || user.password !== body?.password) fail(401, 'AUTH_INVALID_CREDENTIALS')
    // The real server answers AUTH_NOT_CONFIRMED here, not AUTH_FORBIDDEN.
    // Found by running against it: a fake that invents its own codes teaches
    // the client to handle errors the server never sends.
    if (!user.confirmed) fail(403, 'AUTH_NOT_CONFIRMED')

    loginAttempts = 0
    return {
      access_token: 'fake-access-token',
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      // refresh_token is OMITTED on the web: it arrives as an httpOnly
      // cookie instead. Contract 8.1, and section 3 on absent vs null.
      user: { id: user.id, email: body.email, confirmed: true },
    }
  }

  if (path === '/auth/logout' && method === 'POST') return null

  if (path === '/me') return { id: 'u-1', email: 'pacome@epitech.eu', confirmed: true }

  fail(404, 'NOT_FOUND')
}

export const isFake = () =>
  String(import.meta.env.VITE_USE_FAKE_API ?? 'true').toLowerCase() === 'true'
