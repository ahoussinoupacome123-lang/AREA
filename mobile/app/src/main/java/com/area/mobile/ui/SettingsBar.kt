package com.area.mobile.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.area.mobile.R
import com.area.mobile.data.Language
import com.area.mobile.data.ThemeChoice

/**
 * Language and appearance, on every screen.
 *
 * On every screen on purpose: the subject asks for two languages across the
 * whole main flow, and a switch that only exists once you are signed in cannot
 * be used on the screen that asks you to sign in.
 */
@Composable
fun SettingsBar(
    language: Language,
    theme: ThemeChoice,
    onLanguage: (Language) -> Unit,
    onTheme: (ThemeChoice) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Chip(stringResource(R.string.lang_en), language == Language.ENGLISH) { onLanguage(Language.ENGLISH) }
        Chip(stringResource(R.string.lang_fr), language == Language.FRENCH) { onLanguage(Language.FRENCH) }

        Spacer(Modifier.width(12.dp))

        Chip(stringResource(R.string.theme_system), theme == ThemeChoice.SYSTEM) { onTheme(ThemeChoice.SYSTEM) }
        Chip(stringResource(R.string.theme_light), theme == ThemeChoice.LIGHT) { onTheme(ThemeChoice.LIGHT) }
        Chip(stringResource(R.string.theme_dark), theme == ThemeChoice.DARK) { onTheme(ThemeChoice.DARK) }
    }
}

@Composable
private fun Chip(label: String, selected: Boolean, onClick: () -> Unit) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = { Text(label) },
        // The chip already reads as selected to a screen reader through its
        // role; the label alone is what it announces.
        modifier = Modifier.semantics { contentDescription = label },
        colors = FilterChipDefaults.filterChipColors(),
    )
}
