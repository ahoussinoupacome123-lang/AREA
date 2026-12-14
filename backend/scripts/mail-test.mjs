// Proves the SMTP settings work, without starting the stack.
//
//   cd backend && npm run mail:test -- you@example.com
//
// It reads the same variables the server reads and sends one message through
// the same library, so a success here means registration will deliver. The
// point is to find a wrong app password now rather than during a defence.
//
// Secrets are never printed: the password is only ever reported as its length.

import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTransport } from 'nodemailer'

const here = dirname(fileURLToPath(import.meta.url))

// The server has no dotenv: in Compose the values are passed in by
// docker-compose.yml, which substitutes them from the .env beside it. This
// script is run by hand, so it reads that same file itself.
function fromEnvFile() {
  const out = {}
  for (const path of [join(here, '..', '..', '.env'), join(here, '..', '.env')]) {
    let text
    try { text = readFileSync(path, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line)
      if (!m) continue
      // Strip surrounding quotes, the way a shell would.
      out[m[1]] ??= m[2].trim().replace(/^(['"])(.*)\1$/, '$2')
    }
    console.log(`read ${path}`)
  }
  return out
}

const file = fromEnvFile()
// A variable exported in the shell wins over the file, as in the real stack.
const get = (k, d = '') => process.env[k] ?? file[k] ?? d

const to = process.argv[2]
if (!to) {
  console.error('usage: npm run mail:test -- you@example.com')
  process.exit(2)
}

const host = get('SMTP_HOST')
const port = Number(get('SMTP_PORT', '587'))
const user = get('SMTP_USER')
const pass = get('SMTP_PASSWORD')
const from = get('MAIL_FROM', 'AREA <no-reply@area.local>')
const secure = ['1', 'true', 'yes'].includes(get('SMTP_SECURE').toLowerCase()) || port === 465

console.log(`host=${host || '(empty)'} port=${port} secure=${secure}`)
console.log(`user=${user || '(none)'} password=${pass ? `${pass.length} characters` : '(none)'}`)
console.log(`from=${from}\nto=${to}\n`)

if (!host) {
  console.error(
    'SMTP_HOST is empty, so the server logs the confirmation code instead of\n' +
    'sending it. That is a working setup for a local demo — read the code with\n' +
    '  docker compose logs server | grep -i "confirmation code"\n' +
    'To send real mail, fill in the SMTP block in the .env beside docker-compose.yml.')
  process.exit(1)
}
if (pass.includes(' ')) {
  console.warn('note: the password contains a space. Gmail shows its app password in\n' +
               '      four groups of four; the spaces are for reading, not part of it.\n')
}

const transport = createTransport({
  host, port, secure,
  auth: user ? { user, pass } : undefined,
  // Same short timeouts as the server, so this script fails in seconds rather
  // than sitting at a blocked port for the two minutes nodemailer allows.
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
})

try {
  await transport.verify()
  console.log('the relay accepted the connection and the credentials')
  const info = await transport.sendMail({
    from,
    to,
    subject: '123456 is your AREA confirmation code',
    text: 'This is the AREA mail test. If you are reading it, account confirmation will work.\n',
  })
  console.log(`accepted for delivery: ${info.messageId}`)
  console.log(info.response ?? '')
  console.log('\nCheck the inbox — and the spam folder, which is where a first message from\n' +
              'a new sender often lands.')
} catch (err) {
  console.error(`\nFAILED: ${err.message}`)
  const hint = {
    EAUTH: 'The relay refused the credentials. With Gmail this is almost always a\n' +
           'normal account password instead of an app password, or 2-Step\n' +
           'Verification not turned on (Google will not issue an app password\n' +
           'without it): https://myaccount.google.com/apppasswords',
    ECONNECTION: 'Could not reach the host. Check SMTP_HOST and SMTP_PORT, and whether\n' +
                 'the network blocks outgoing SMTP — school and campus networks often do.',
    ETIMEDOUT: `Timed out reaching ${host}:${port}. On a school or campus network that\n` +
               'usually means outgoing SMTP is blocked rather than anything being\n' +
               'misconfigured. Try again from a phone hotspot to tell the two apart.',
    EENVELOPE: 'The relay rejected the addresses. MAIL_FROM must be an address this\n' +
               'account is allowed to send as — for Gmail, its own address.',
  }[err.code]
  if (hint) console.error(`\n${hint}`)
  process.exit(1)
} finally {
  transport.close()
}
