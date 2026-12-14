// The server's own vocabulary, in the reader's language.
//
// about.json names every Action, REAction, condition and parameter — in
// English, because a catalogue entry is an interface between programs and the
// server has no idea who is reading. Switching the interface to French used to
// leave the entire builder in English: "New mail received", "Subject contains",
// "Case sensitive". The chrome was translated and the content was not, which is
// most of what there is to read on that screen.
//
// Translating it here rather than on the server is deliberate:
//
//   - about.json is the contract between three clients. Adding a language to
//     it means Accept-Language or a `name_fr` field, agreed with Moïse and
//     Murchid and implemented by both, and the Android client would then have
//     to send the header on every call. That is a change for after the MVP.
//   - A missing translation falls back to the server's own name, so a
//     connector that lands before its wording still appears and still works.
//     It reads in English for a French user, which is a visible gap rather
//     than a broken screen, and check-i18n fails the build that caused it.
//
// Nothing here hardcodes the catalogue: these are lookups keyed by whatever id
// the server sent. A service the server stops publishing simply stops being
// asked about.

import { humanise } from '../builder/model.js'

/**
 * An Action, REAction or condition by its id — `gmail.new_mail`.
 *
 * `serverName` is about.json's own `name`, used when nothing is translated
 * yet. Without it the tail of the id is humanised, which is still better than
 * showing a dotted identifier.
 */
export function capName(t, id, serverName) {
  if (!id) return serverName ?? ''
  return t(`cat.cap.${id}`, { defaultValue: serverName || humanise(id.slice(id.lastIndexOf('.') + 1)) })
}

/**
 * A parameter or a published key — `subject_contains`, `attachment_id`.
 *
 * These have no name in about.json at all; the client has always generated the
 * label from the id, which is why they were English even in French mode.
 */
export function fieldLabel(t, id) {
  if (!id) return ''
  return t(`cat.field.${id}`, { defaultValue: humanise(id) })
}

/** The pair of label-makers `availableRefs` takes, bound to one `t`. */
export const catalogueLabels = (t) => ({
  field: (id) => fieldLabel(t, id),
  cap: (id, serverName) => capName(t, id, serverName),
})
