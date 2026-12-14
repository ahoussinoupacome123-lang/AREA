// Error code -> translation key.
//
// Contract section 4: the server sends a code and an English message that is
// for developers and logs and is NEVER shown to a user. This map is the whole
// reason that rule exists - it is what lets the same failure read correctly in
// both languages.
//
// Every code in the OpenAPI ErrorEnvelope enum appears here. A code with no
// entry falls back to `errors.unknown`, which is a poor message but never a
// blank screen.

import { NETWORK_ERROR, TIMEOUT_ERROR } from './client.js'

const KEYS = {
  AUTH_INVALID_CREDENTIALS: 'errors.auth_invalid_credentials',
  AUTH_TOKEN_EXPIRED: 'errors.auth_token_expired',
  AUTH_NOT_CONFIRMED: 'errors.auth_not_confirmed',
  AUTH_FORBIDDEN: 'errors.auth_forbidden',
  VALIDATION_FAILED: 'errors.validation_failed',
  WORKFLOW_INVALID_STRUCTURE: 'errors.workflow_invalid_structure',
  WORKFLOW_UNDECLARED_REFERENCE: 'errors.workflow_undeclared_reference',
  NOT_FOUND: 'errors.not_found',
  SERVICE_NOT_CONNECTED: 'errors.service_not_connected',
  RATE_LIMITED: 'errors.rate_limited',
  OAUTH_STATE_INVALID: 'errors.oauth_state_invalid',
  NOT_IMPLEMENTED: 'errors.not_implemented',
  RUN_MISSING_VALUE: 'errors.run_missing_value',
  INTERNAL: 'errors.internal',
  [NETWORK_ERROR]: 'errors.network_unreachable',
  [TIMEOUT_ERROR]: 'errors.network_timeout',
}

export const errorKey = (code) => KEYS[code] ?? 'errors.unknown'
export const knownCodes = () => Object.keys(KEYS)

// WORKFLOW_INVALID_STRUCTURE and WORKFLOW_UNDECLARED_REFERENCE carry a
// `reason` in details, from backend/src/workflows/workflow.validator.ts. The
// generic message says "this workflow is wrong"; the reason says WHY, and lets
// the builder point at the node that caused it.
const REASONS = new Set([
  'NO_REACTION', 'DUPLICATE_NODE_ID', 'UNKNOWN_ACTION', 'UNKNOWN_REACTION',
  'UNKNOWN_EXPRESSION', 'MISSING_REACTION_ID', 'MISSING_EXPRESSION',
  'MISPLACED_FIELD', 'TOO_MANY_CONDITIONS', 'UNKNOWN_SUCCESSOR', 'SELF_LOOP',
  'MERGE', 'CYCLE', 'UNREACHABLE_NODE', 'MISSING_PARAM', 'UNKNOWN_PARAM',
  'INVALID_PARAM_VALUE', 'MALFORMED_REFERENCE', 'UNKNOWN_SOURCE',
  'SOURCE_NOT_BEFORE', 'UNDECLARED_KEY',
])

/** Translation key for a structural reason, or null if we do not know it. */
export const reasonKey = (reason) =>
  REASONS.has(reason) ? `reasons.${reason.toLowerCase()}` : null


/**
 * Turn the server's `details.fields` into something a person can act on.
 *
 * VALIDATION_FAILED arrives with paths and constraint names:
 *
 *   { "name": ["isNotEmpty"], "nodes.0.reaction_id": ["isString"] }
 *
 * On its own the client could only say "some of what you entered is not
 * valid", which tells the user nothing about WHERE to look. The paths do
 * carry that, so they are translated into "Name" and "Step 1 — Action".
 *
 * `step` and `trigger` are passed in already translated, because this file
 * has no access to t().
 */
export function describeFields(fields, { step, trigger, humanise }) {
  if (!fields || typeof fields !== 'object') return []
  const seen = new Set()
  const out = []
  for (const path of Object.keys(fields)) {
    let label
    const inNode = /^nodes\.(\d+)(?:\.(.+))?$/.exec(path)
    if (inNode) {
      // The wire is 0-based; people count from one.
      label = step(Number(inNode[1]) + 1)
      if (inNode[2] && inNode[2] !== 'id' && inNode[2] !== 'type') {
        label += ` — ${humanise(inNode[2])}`
      }
    } else if (path === 'trigger' || path.startsWith('trigger.')) {
      label = trigger
    } else {
      label = humanise(path.split('.').pop())
    }
    if (!seen.has(label)) { seen.add(label); out.push(label) }
  }
  return out
}
