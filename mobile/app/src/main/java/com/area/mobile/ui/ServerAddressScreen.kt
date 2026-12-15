package com.area.mobile.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import com.area.mobile.data.Language
import com.area.mobile.data.ThemeChoice
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.text.KeyboardOptions
import com.area.mobile.R

/**
 * The first screen: the user says where their AREA server is.
 *
 * Accessibility notes, because WCAG AA is audited (F7):
 *  - every control has a visible label, not a placeholder standing in for one;
 *  - the status line is a polite live region, so a screen reader announces the
 *    result of the test without the user hunting for it;
 *  - the whole screen scrolls, so a large font size never traps content.
 */
@Composable
fun ServerAddressScreen(
    language: Language,
    theme: ThemeChoice,
    onLanguage: (Language) -> Unit,
    onTheme: (ThemeChoice) -> Unit,
    address: String,
    status: ServerStatus,
    onAddressChange: (String) -> Unit,
    onSubmit: () -> Unit,
) {
    Column(
        modifier = Modifier
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SettingsBar(language, theme, onLanguage, onTheme)
        Text(
            text = stringResource(R.string.server_section),
            style = MaterialTheme.typography.titleLarge,
        )
        Text(
            text = stringResource(R.string.server_help),
            style = MaterialTheme.typography.bodyMedium,
        )
        OutlinedTextField(
            value = address,
            onValueChange = onAddressChange,
            label = { Text(stringResource(R.string.server_address)) },
            placeholder = { Text(stringResource(R.string.server_hint)) },
            singleLine = true,
            isError = status is ServerStatus.BadAddress,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Uri,
                imeAction = ImeAction.Go,
            ),
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            onClick = onSubmit,
            enabled = status !is ServerStatus.Testing,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(stringResource(R.string.save_and_test))
        }
        Text(
            text = status.message(),
            style = MaterialTheme.typography.bodyMedium,
            color = when (status) {
                is ServerStatus.Reachable -> MaterialTheme.colorScheme.primary
                is ServerStatus.Unreachable, is ServerStatus.BadAddress ->
                    MaterialTheme.colorScheme.error
                else -> MaterialTheme.colorScheme.onSurfaceVariant
            },
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
    }
}

/** What the screen can say about the server, in one place. */
sealed interface ServerStatus {
    data object Untested : ServerStatus
    data object Testing : ServerStatus
    data object Reachable : ServerStatus
    data object BadAddress : ServerStatus
    data class Unreachable(val reason: String) : ServerStatus
}

@Composable
private fun ServerStatus.message(): String = when (this) {
    ServerStatus.Untested -> stringResource(R.string.status_untested)
    ServerStatus.Testing -> stringResource(R.string.status_testing)
    ServerStatus.Reachable -> stringResource(R.string.status_reachable)
    ServerStatus.BadAddress -> stringResource(R.string.status_bad_address)
    is ServerStatus.Unreachable -> stringResource(R.string.status_unreachable, reason)
}
