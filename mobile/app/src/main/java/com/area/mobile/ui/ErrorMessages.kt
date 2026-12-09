package com.area.mobile.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.area.mobile.R
import com.area.mobile.data.ErrorCode

/**
 * Turns a server error **code** into a sentence in the user's language.
 *
 * This single function is why `docs/api-contract.md` section 4 insists the
 * server returns `AUTH_INVALID_CREDENTIALS` and not "Invalid email or
 * password." A code can be translated here; an English sentence arriving from
 * the server could only be shown as-is, in the middle of the registration
 * flow that the jury grades for internationalisation.
 *
 * A code this client has never seen falls back to a generic message rather
 * than crashing or showing a raw identifier — the contract requires exactly
 * that, so the server may add a code without a coordinated client release.
 */
@Composable
fun errorMessage(code: String): String = when (code) {
    ErrorCode.INVALID_CREDENTIALS -> stringResource(R.string.err_invalid_credentials)
    ErrorCode.TOKEN_EXPIRED -> stringResource(R.string.err_token_expired)
    ErrorCode.NOT_CONFIRMED -> stringResource(R.string.err_not_confirmed)
    ErrorCode.FORBIDDEN -> stringResource(R.string.err_forbidden)
    ErrorCode.NOT_FOUND -> stringResource(R.string.err_not_found)
    ErrorCode.SERVICE_NOT_CONNECTED -> stringResource(R.string.err_service_not_connected)
    ErrorCode.RATE_LIMITED -> stringResource(R.string.err_rate_limited)
    ErrorCode.VALIDATION_FAILED -> stringResource(R.string.err_validation_failed)
    ErrorCode.NOT_IMPLEMENTED -> stringResource(R.string.err_not_implemented)
    ErrorCode.UNREACHABLE -> stringResource(R.string.err_unreachable)
    else -> stringResource(R.string.err_generic)
}
