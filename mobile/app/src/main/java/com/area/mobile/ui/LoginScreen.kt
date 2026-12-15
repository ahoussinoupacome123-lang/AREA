package com.area.mobile.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.area.mobile.R

/**
 * M15 — the login screen.
 *
 * Built against [com.area.mobile.data.FakeAreaApi] while M8 and M13 are being
 * written. It calls `POST /auth/login` as drafted in the OpenAPI proposal, and
 * nothing here changes when the real server arrives.
 *
 * Accessibility (F7): the password field has a visible label and the right
 * keyboard type, errors are announced through a polite live region rather than
 * only coloured, and the screen scrolls so a large font never traps content.
 */
@Composable
fun LoginScreen(
    language: Language,
    theme: ThemeChoice,
    onLanguage: (Language) -> Unit,
    onTheme: (ThemeChoice) -> Unit,
    email: String,
    password: String,
    state: LoginState,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onChangeServer: () -> Unit,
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
            text = stringResource(R.string.login_title),
            style = MaterialTheme.typography.headlineSmall,
        )
        OutlinedTextField(
            value = email,
            onValueChange = onEmailChange,
            label = { Text(stringResource(R.string.email)) },
            singleLine = true,
            enabled = state !is LoginState.Submitting,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Email,
                imeAction = ImeAction.Next,
            ),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = password,
            onValueChange = onPasswordChange,
            label = { Text(stringResource(R.string.password)) },
            singleLine = true,
            enabled = state !is LoginState.Submitting,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Password,
                imeAction = ImeAction.Go,
            ),
            isError = state is LoginState.Failed,
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            onClick = onSubmit,
            enabled = state !is LoginState.Submitting && email.isNotBlank() && password.isNotBlank(),
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (state is LoginState.Submitting) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.onPrimary,
                )
            } else {
                Text(stringResource(R.string.sign_in))
            }
        }
        Text(
            text = state.message(),
            style = MaterialTheme.typography.bodyMedium,
            color = if (state is LoginState.Failed) MaterialTheme.colorScheme.error
                    else MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        TextButton(onClick = onChangeServer, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.change_server))
        }
    }
}

sealed interface LoginState {
    data object Idle : LoginState
    data object Submitting : LoginState
    /** Carries the contract's error **code**, never a sentence from the server. */
    data class Failed(val code: String) : LoginState
}

@Composable
private fun LoginState.message(): String = when (this) {
    LoginState.Idle -> ""
    LoginState.Submitting -> stringResource(R.string.signing_in)
    is LoginState.Failed -> errorMessage(code)
}
