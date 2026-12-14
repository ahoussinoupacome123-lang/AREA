// A fake application server, answering the shapes the real one answers.
//
// Why this exists: a client written only against a happy path does not
// survive a demo. Murchid did the same on Android
// (mobile/docs/M15-M24-against-a-fake-server.md); this is the web side of the
// same decision, so both clients are exercised against the same contract.
//
// It is a DEVELOPMENT FIXTURE, it is OFF by default, and it says so on
// screen whenever it is serving. Set VITE_USE_FAKE_API=true to turn it on;
// with it off, every call below goes to the real server instead, with no
// other change anywhere in the app.
//
// It refuses things ON PURPOSE. Every refusal is a case the real server
// produces, and each one is a screen state we would otherwise discover
// during the defence.
//
// The catalogue mirrors backend/src/nodes/connectors/ exactly. When a
// connector is added there, add it here too, or the fake teaches the client
// a catalogue the server does not have.

const LATENCY_MS = 220
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const fail = (status, code, details) => {
  const e = new Error(code)
  e.__envelope = { status, body: { error: { code, message: `fake: ${code}`, details: details ?? {} } } }
  throw e
}

// One confirmed account, one that exists but was never confirmed.
/** The one code this fake accepts, shown on the sign-in page in fake mode. */
export const FAKE_CONFIRMATION_CODE = '000000'

const USERS = {
  'pacome@epitech.eu': { password: 'correct-horse', confirmed: true, id: 'u-1' },
  'ghost@epitech.eu': { password: 'correct-horse', confirmed: false, id: 'u-2' },
}

const p = (id, type, required, extra = {}) => ({ id, type, required, ...extra })
const pub = (id, type) => ({ id, type })

/** Mirrors backend/src/nodes/connectors/. */
const ABOUT = {
  schema_version: '1.2',
  // Mirrors the real server (contract 5), so the confirmation screen counts
  // down here exactly as it does against a real one.
  login: {
    local: true,
    providers: [],
    confirmation: { required: true, code_length: 6, code_ttl_seconds: 900 },
  },
  server: { current_time: new Date().toISOString() },
  services: [
    {
      id: 'google', name: 'Google', auth: 'oauth2',
      actions: [{
        id: 'gmail.new_mail', name: 'New mail received',
        description: 'Fires when a message arrives in the connected mailbox.',
        params: [p('from', 'string', false, { description: 'Only messages from this address.' }),
                 p('subject_contains', 'string', false)],
        publishes: [pub('subject', 'string'), pub('from', 'string'), pub('snippet', 'string'),
                    pub('attachment_id', 'string'), pub('message_id', 'string')],
      }],
      reactions: [
        { id: 'gmail.send_mail', name: 'Send a mail',
          params: [p('to', 'string', true), p('subject', 'string', true), p('body', 'string', true)],
          publishes: [] },
        { id: 'gmail.add_label', name: 'Add a label',
          params: [p('message_id', 'string', true), p('label', 'string', true)], publishes: [] },
        { id: 'drive.save_attachment', name: 'Save an attachment to Drive',
          params: [p('attachment_id', 'string', true), p('folder', 'string', true)],
          publishes: [pub('file_id', 'string'), pub('file_url', 'string')] },
        { id: 'calendar.create_event', name: 'Create a calendar event',
          params: [p('title', 'string', true), p('start', 'string', true), p('duration', 'integer', true)],
          publishes: [] },
      ],
    },
    {
      id: 'github', name: 'GitHub', auth: 'oauth2',
      actions: [
        { id: 'github.issue_assigned', name: 'Issue assigned to me',
          params: [p('repo', 'string', false)],
          publishes: [pub('title', 'string'), pub('url', 'string'), pub('number', 'integer'),
                      pub('repo', 'string'), pub('labels', 'string')] },
        { id: 'github.review_requested', name: 'Review requested',
          params: [p('repo', 'string', false)],
          publishes: [pub('title', 'string'), pub('url', 'string'), pub('repo', 'string'), pub('author', 'string')] },
      ],
      reactions: [{ id: 'github.comment_issue', name: 'Comment on an issue',
        params: [p('repo', 'string', true), p('number', 'integer', true), p('text', 'string', true)],
        publishes: [] }],
    },
    {
      id: 'discord', name: 'Discord', auth: 'oauth2', actions: [],
      reactions: [{ id: 'discord.send_message', name: 'Send a message',
        params: [p('channel', 'string', true), p('text', 'string', true)], publishes: [] }],
    },
    {
      id: 'notion', name: 'Notion', auth: 'oauth2', actions: [],
      reactions: [{ id: 'notion.create_page', name: 'Create a page',
        params: [p('database', 'string', true), p('title', 'string', true), p('content', 'string', false)],
        publishes: [pub('page_url', 'string')] }],
    },
    {
      id: 'timer', name: 'Timer', auth: 'none',
      actions: [{ id: 'timer.weekly_at', name: 'Every week at a time',
        params: [p('time', 'string', true, { description: 'HH:MM, 24-hour.' }), p('weekdays', 'string', true)],
        publishes: [pub('date', 'string'), pub('weekday', 'string')] }],
      reactions: [],
    },
  ],
  conditions: [
    { id: 'text.contains', name: 'Text contains',
      params: [p('value', 'string', true), p('needle', 'string', true), p('case_sensitive', 'boolean', false)],
      publishes: [] },
    { id: 'text.equals', name: 'Text equals',
      params: [p('value', 'string', true), p('expected', 'string', true)], publishes: [] },
    { id: 'number.gt', name: 'Number is greater than',
      params: [p('value', 'integer', true), p('threshold', 'integer', true)], publishes: [] },
  ],
}

const SERVICE_OF = new Map()
for (const s of ABOUT.services) {
  for (const c of [...s.actions, ...s.reactions]) SERVICE_OF.set(c.id, s)
}
const COMPONENT = new Map()
for (const s of ABOUT.services) for (const c of [...s.actions, ...s.reactions]) COMPONENT.set(c.id, c)
for (const c of ABOUT.conditions) COMPONENT.set(c.id, c)

// --- mutable state, for one browser session --------------------------------
let loginAttempts = 0
let signedIn = false
let nextId = 1
const uuid = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, '0')}`

const subscriptions = new Map(ABOUT.services.map((s) => [
  s.id, { id: s.id, service: s.id, connected: s.auth === 'none', connected_at: null },
]))

const workflows = []
const runs = []

/**
 * The same structural rules the server enforces (contract section 6).
 * Kept here so the fake refuses exactly what the real validator refuses —
 * a fake that accepts everything teaches the editor nothing.
 */
function validate(body) {
  const bad = (reason, extra) => fail(422, 'WORKFLOW_INVALID_STRUCTURE', { reason, ...extra })

  if (!body?.name || !String(body.name).trim())
    fail(422, 'VALIDATION_FAILED', { fields: { name: ['isNotEmpty'] } })
  if (!body?.trigger?.action_id) bad('UNKNOWN_ACTION', { node_id: 'trigger' })
  if (!COMPONENT.has(body.trigger.action_id)) bad('UNKNOWN_ACTION', { node_id: 'trigger' })

  const nodes = body.nodes ?? []
  if (!nodes.some((n) => n.type === 'reaction')) bad('NO_REACTION')
  if (nodes.filter((n) => n.type === 'condition').length > 1) bad('TOO_MANY_CONDITIONS')

  const ids = new Set()
  for (const n of nodes) {
    if (ids.has(n.id)) bad('DUPLICATE_NODE_ID', { node_id: n.id })
    ids.add(n.id)
  }
  for (const n of nodes) {
    if (n.type === 'reaction') {
      if (!n.reaction_id) bad('MISSING_REACTION_ID', { node_id: n.id })
      if (!COMPONENT.has(n.reaction_id)) bad('UNKNOWN_REACTION', { node_id: n.id })
    } else {
      if (!n.expression) bad('MISSING_EXPRESSION', { node_id: n.id })
      if (!COMPONENT.has(n.expression)) bad('UNKNOWN_EXPRESSION', { node_id: n.id })
    }
    for (const key of ['next', 'on_true', 'on_false']) {
      if (n[key] && !ids.has(n[key])) bad('UNKNOWN_SUCCESSOR', { node_id: n.id })
      if (n[key] === n.id) bad('SELF_LOOP', { node_id: n.id })
    }
  }

  // Every required parameter must carry a value.
  const all = [{ id: 'trigger', componentId: body.trigger.action_id, params: body.trigger.params },
    ...nodes.map((n) => ({ id: n.id, componentId: n.reaction_id ?? n.expression, params: n.params }))]
  for (const node of all) {
    const spec = COMPONENT.get(node.componentId)
    for (const param of spec?.params ?? []) {
      const v = node.params?.[param.id]
      if (param.required && (v === undefined || v === null || String(v).trim() === ''))
        fail(422, 'WORKFLOW_INVALID_STRUCTURE', { reason: 'MISSING_PARAM', node_id: node.id, param: param.id })
    }
  }

  // A `{{ }}` reference may only name a key a step BEFORE it publishes.
  const order = ['trigger', ...nodes.map((n) => n.id)]
  const publishedBy = new Map(all.map((n) => [n.id, (COMPONENT.get(n.componentId)?.publishes ?? []).map((x) => x.id)]))
  for (const node of all) {
    for (const [param, raw] of Object.entries(node.params ?? {})) {
      for (const m of String(raw).matchAll(/\{\{\s*([a-z0-9_]+)\.([a-z0-9_]+)\s*\}\}/gi)) {
        const [, from, key] = m
        if (!publishedBy.has(from))
          fail(422, 'WORKFLOW_UNDECLARED_REFERENCE', { reason: 'UNKNOWN_SOURCE', node_id: node.id, param })
        if (order.indexOf(from) >= order.indexOf(node.id))
          fail(422, 'WORKFLOW_UNDECLARED_REFERENCE', { reason: 'SOURCE_NOT_BEFORE', node_id: node.id, param })
        if (!publishedBy.get(from).includes(key))
          fail(422, 'WORKFLOW_UNDECLARED_REFERENCE', { reason: 'UNDECLARED_KEY', node_id: node.id, param })
      }
    }
  }
}

/** Which services a workflow needs. Enabling requires every one connected. */
function servicesOf(body) {
  const ids = [body.trigger?.action_id, ...(body.nodes ?? []).map((n) => n.reaction_id)].filter(Boolean)
  return [...new Set(ids.map((cid) => SERVICE_OF.get(cid)?.id).filter(Boolean))]
}

const store = (body, existing) => ({
  id: existing?.id ?? uuid(),
  name: body.name,
  enabled: existing?.enabled ?? false,
  trigger: { ...body.trigger, params: { ...(body.trigger.params ?? {}) } },
  nodes: (body.nodes ?? []).map((n) => ({ ...n, params: { ...(n.params ?? {}) } })),
  created_at: existing?.created_at ?? new Date().toISOString(),
  updated_at: new Date().toISOString(),
  last_run: existing?.last_run,
})

const page = (items) => ({ items })

export async function handle(path, { method = 'GET', body } = {}) {
  await wait(LATENCY_MS)
  const [route, queryString] = path.split('?')
  const query = new URLSearchParams(queryString ?? '')

  if (route === '/ping') return { status: 'ok' }
  if (route === '/about.json') return { ...ABOUT, server: { current_time: new Date().toISOString() } }

  // --- auth ---------------------------------------------------------------
  if (route === '/auth/register' && method === 'POST') {
    const problems = {}
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body?.email ?? '')) problems.email = ['isEmail']
    if ((body?.password ?? '').length < 12) problems.password = ['minLength']
    // The server validates, not the browser. A client-side check is a
    // convenience; this is the authority.
    if (Object.keys(problems).length) fail(422, 'VALIDATION_FAILED', { fields: problems })
    // The real server answers 202 and mails a code; the account exists but
    // cannot sign in yet. The fake keeps it in the same unconfirmed state so
    // the code step is exercised here too.
    USERS[body.email] = { id: 'u-new', password: body.password, confirmed: false }
    return null
  }

  // The code the fake accepts is fixed and the sign-in page says so on
  // screen: there is no mail here to read a real one from.
  if (route === '/auth/confirm' && method === 'POST') {
    const user = USERS[body?.email]
    // Wrong code, unknown address: one answer, as on the real server.
    if (!user?.confirmed && body?.code !== FAKE_CONFIRMATION_CODE) {
      fail(422, 'VALIDATION_FAILED', { fields: { code: ['invalid'] } })
    }
    if (user) user.confirmed = true
    return null
  }

  if (route === '/auth/confirm/resend' && method === 'POST') return null

  if (route === '/auth/login' && method === 'POST') {
    loginAttempts += 1
    // SEC-AUTH: credential stuffing is the attack this feature must protect
    // against, so the fake rate-limits like the real one does.
    if (loginAttempts > 5) fail(429, 'RATE_LIMITED', { retry_after: 30 })

    const user = USERS[body?.email]
    if (!user || user.password !== body?.password) fail(401, 'AUTH_INVALID_CREDENTIALS')
    // The real server answers AUTH_NOT_CONFIRMED here, not AUTH_FORBIDDEN.
    // Found by running against it: a fake that invents its own codes teaches
    // the client to handle errors the server never sends.
    if (!user.confirmed) fail(403, 'AUTH_NOT_CONFIRMED')

    loginAttempts = 0
    signedIn = true
    return {
      access_token: 'fake-access-token',
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      // refresh_token is OMITTED on the web: it arrives as an httpOnly
      // cookie instead. Contract 8.1, and section 3 on absent vs null.
      user: { id: user.id, email: body.email, confirmed: true },
    }
  }

  // A reload has no token in memory, so the client asks for a new one. The
  // fake refuses until someone has signed in at least once this session,
  // which is what an expired or absent cookie does.
  if (route === '/auth/refresh' && method === 'POST') {
    if (!signedIn) fail(401, 'AUTH_TOKEN_EXPIRED')
    return {
      access_token: 'fake-access-token',
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      user: { id: 'u-1', email: 'pacome@epitech.eu', confirmed: true },
    }
  }

  if (route === '/auth/logout' && method === 'POST') { signedIn = false; return null }
  if (route === '/me') return { id: 'u-1', email: 'pacome@epitech.eu', confirmed: true }

  // --- services -----------------------------------------------------------
  if (route === '/services') return page([...subscriptions.values()])

  const oauth = /^\/oauth\/([^/]+)\/start$/.exec(route)
  if (oauth && method === 'POST') {
    const service = oauth[1]
    if (!subscriptions.has(service)) fail(404, 'NOT_FOUND')
    // The real flow leaves for the provider. The fake cannot, so it says so
    // rather than pretending a connection happened.
    fail(501, 'NOT_IMPLEMENTED', { service })
  }

  // --- workflows ----------------------------------------------------------
  if (route === '/workflows' && method === 'GET') return page(workflows)

  if (route === '/workflows/validate' && method === 'POST') { validate(body); return { valid: true } }

  if (route === '/workflows' && method === 'POST') {
    validate(body)
    const made = store(body)
    workflows.push(made)
    return made
  }

  const one = /^\/workflows\/([^/]+)$/.exec(route)
  if (one) {
    const i = workflows.findIndex((w) => w.id === one[1])
    if (i < 0) fail(404, 'NOT_FOUND')
    if (method === 'GET') return workflows[i]
    if (method === 'PUT') { validate(body); workflows[i] = store(body, workflows[i]); return workflows[i] }
    if (method === 'DELETE') {
      workflows.splice(i, 1)
      for (let r = runs.length - 1; r >= 0; r -= 1) if (runs[r].workflow_id === one[1]) runs.splice(r, 1)
      return null
    }
  }

  const enabled = /^\/workflows\/([^/]+)\/enabled$/.exec(route)
  if (enabled && method === 'PUT') {
    const w = workflows.find((x) => x.id === enabled[1])
    if (!w) fail(404, 'NOT_FOUND')
    if (body?.enabled) {
      // Enabling needs every service of the workflow connected — the most
      // common refusal in the real product, so the fake produces it too.
      const missing = servicesOf(w).filter((s) => !subscriptions.get(s)?.connected)
      if (missing.length) fail(409, 'SERVICE_NOT_CONNECTED', { services: missing })
    }
    w.enabled = Boolean(body?.enabled)
    w.updated_at = new Date().toISOString()
    return w
  }

  // --- runs ---------------------------------------------------------------
  if (route === '/runs' && method === 'GET') {
    const wid = query.get('workflow_id')
    return page(wid ? runs.filter((r) => r.workflow_id === wid) : runs)
  }

  fail(404, 'NOT_FOUND')
}

// The real server is the default, everywhere, including `npm run dev`.
//
// It was 'true' while M1 and M8 were unfinished and the client had nothing
// to talk to. They are delivered: every route this file imitates exists on
// the server and answers. Defaulting to the fixture now would mean the app
// most people run is the one nobody is shipping, and a connector added to
// the backend would be invisible until someone remembered to copy it here.
//
// Opt in deliberately with VITE_USE_FAKE_API=true to work offline or to
// reach a refusal the real server will not produce on demand.
export const isFake = () =>
  String(import.meta.env.VITE_USE_FAKE_API ?? 'false').toLowerCase() === 'true'
