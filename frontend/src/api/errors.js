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
  AUTH_FORBIDDEN: 'errors.auth_forbidden',
  VALIDATION_FAILED: 'errors.validation_failed',
  WORKFLOW_INVALID_STRUCTURE: 'errors.workflow_invalid_structure',
  WORKFLOW_UNDECLARED_REFERENCE: 'errors.workflow_undeclared_reference',
  NOT_FOUND: 'errors.not_found',
  SERVICE_NOT_CONNECTED: 'errors.service_not_connected',
  RATE_LIMITED: 'errors.rate_limited',
  OAUTH_STATE_INVALID: 'errors.oauth_state_invalid',
  INTERNAL: 'errors.internal',
  [NETWORK_ERROR]: 'errors.network_unreachable',
  [TIMEOUT_ERROR]: 'errors.network_timeout',
}

export const errorKey = (code) => KEYS[code] ?? 'errors.unknown'
export const knownCodes = () => Object.keys(KEYS)
