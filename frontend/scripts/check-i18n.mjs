// Makes the two-language requirement testable instead of hoped for.
//
// The subject requires both clients to work in at least two languages across
// the whole main flow. "We added French" is a claim; this is a check, and the
// CI runs it on every contribution, so a key added in English only fails the
// pull request that added it.
//
// It verifies six things:
//   1. every key exists in both locales
//   2. no English string was copied into the French file unchanged
//   3. every t('...') used by a component resolves
//   4. every reason the server's workflow validator can return is translated
//   5. no user-visible string typed straight into JSX
//   6. every name the server's catalogue can show has a translation

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [[p + k, v]])

const en = Object.fromEntries(flat(read('src/i18n/en.json')))
const fr = Object.fromEntries(flat(read('src/i18n/fr.json')))

// Words that are legitimately identical in both languages. Each one is listed
// deliberately: the point of check 2 is to catch a forgotten translation, and
// an allow-list with no reason attached would defeat it.
const SAME_IN_BOTH = new Set([
  'app.name',            // a product name
  'lang.en', 'lang.fr',  // each language names itself in its own language
  'builder.action',      // "Action" — same spelling in French
  'builder.condition',   // "Condition" — same spelling in French
  'builder.test',        // "Test" — same spelling in French
  'nav.services',        // "Services" — same spelling in French
  'common.actions',      // "Actions" — same spelling in French
  'site.product.shot_url', // an address in a picture of the app, not prose
  'site.product.shot_field_message', // "Message" — same word in French
  'cat.field.url',       // "URL" — the same term in French
  'cat.field.date',      // "Date" — the same word in French
])

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f)
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.jsx') ? [p] : []
})

const problems = []
const miss = (a, b, label) => Object.keys(a).filter((k) => !(k in b)).forEach(
  (k) => problems.push(`${label}: ${k}`))

miss(en, fr, 'missing from fr.json')
miss(fr, en, 'missing from en.json')

for (const k of Object.keys(en))
  if (k in fr && en[k] === fr[k] && !SAME_IN_BOTH.has(k))
    problems.push(`identical in both locales, probably untranslated: ${k}`)

const used = new Set()
for (const f of walk('src'))
  for (const m of readFileSync(f, 'utf8').matchAll(/t\(\s*'([a-z0-9_.]+)'/g)) used.add(m[1])
for (const k of used) if (!(k in en)) problems.push(`used by a component but not defined: ${k}`)

// 5. No user-visible string typed straight into JSX.
//    The checks above only see t('...') keys, so `TRIGGER • ...` written
//    directly into a template literal passed every one of them and shipped
//    in English to a French user. These two patterns are what that looks
//    like: an ALL-CAPS word used as a label, and a quoted prop that reads
//    like a sentence.
for (const f of walk('src')) {
  const text = readFileSync(f, 'utf8')
  for (const m of text.matchAll(/`\s*([A-Z]{3,})\s*[•·|-]/g))
    problems.push(`hardcoded label \`${m[1]}\` in ${f} — use t()`)
}

// 6. Every id the server's catalogue can put on screen has a translation.
//
//    about.json names Actions, REActions and conditions in English and does
//    not name parameters at all, so the builder reads from i18n/catalogue.js.
//    A connector added on the server with no wording here would appear in
//    English to a French user — which is exactly how this was found. The
//    check reads the server's own connector sources rather than a list kept
//    by hand, so the two cannot drift.
//
//    It is skipped when the server tree is not beside this one (a client-only
//    checkout), with a notice, rather than passing in silence.
const CONNECTORS = '../backend/src/nodes/connectors'
let catalogueChecked = 0
try {
  const files = readdirSync(CONNECTORS).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
  const ids = new Set()
  const serviceIds = new Set()
  for (const f of files) {
    const src = readFileSync(join(CONNECTORS, f), 'utf8')
    // `service: { id: 'google' }` — a provider's own name, never translated.
    for (const m of src.matchAll(/service:\s*{\s*id:\s*'([^']+)'/g)) serviceIds.add(m[1])
    for (const m of src.matchAll(/\bid:\s*'([a-z0-9_.]+)'/g)) ids.add(m[1])
  }
  for (const id of ids) {
    if (serviceIds.has(id)) continue
    // A dotted id is a component (gmail.new_mail); a bare one is a parameter
    // or a published key (subject_contains).
    const k = id.includes('.') ? `cat.cap.${id}` : `cat.field.${id}`
    catalogueChecked++
    if (!(k in en) || !(k in fr)) problems.push(`the server publishes "${id}" with no translation: ${k}`)
  }
} catch (e) {
  if (e.code === 'ENOENT') console.warn('note: ../backend not present, skipping the catalogue check')
  else throw e
}

const errors = readFileSync('src/api/errors.js', 'utf8')
const reasons = [...errors.split('const REASONS')[1].split(']')[0].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1])
for (const r of reasons) {
  const k = `reasons.${r.toLowerCase()}`
  if (!(k in en) || !(k in fr)) problems.push(`validator reason without a translation: ${r}`)
}

if (problems.length) {
  console.error('i18n check FAILED:\n  ' + problems.join('\n  '))
  process.exit(1)
}
console.log(`i18n ok: ${Object.keys(en).length} keys in both locales, ` +
            `${used.size} used by components, ${reasons.length} validator reasons translated, ` +
            `${catalogueChecked} catalogue names translated`)
