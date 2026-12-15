package com.area.mobile.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.area.mobile.data.ThemeChoice

// The same palette as the web client (frontend/src/design/tokens.css), so the
// two clients of one product do not look like two products. Swiss editorial:
// true neutrals, one accent, ink-coloured actions.
private val Brand = Color(0xFF1F4FD8)
private val BrandDark = Color(0xFF7CA0FF)
private val Ink = Color(0xFF0A0A0A)
private val Paper = Color(0xFFFAFAFA)
private val Danger = Color(0xFFB3261E)
private val DangerDark = Color(0xFFFF8A80)

private val Light = lightColorScheme(
    primary = Brand,
    onPrimary = Color.White,
    background = Paper,
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    surfaceVariant = Color(0xFFEFEFEF),
    onSurfaceVariant = Color(0xFF5A5A5A),
    outline = Color(0xFFD4D4D4),
    error = Danger,
    onError = Color.White,
)

private val Dark = darkColorScheme(
    primary = BrandDark,
    onPrimary = Ink,
    background = Ink,
    onBackground = Color(0xFFF2F2F2),
    surface = Color(0xFF141414),
    onSurface = Color(0xFFF2F2F2),
    surfaceVariant = Color(0xFF1F1F1F),
    onSurfaceVariant = Color(0xFFA0A0A0),
    outline = Color(0xFF2A2A2A),
    error = DangerDark,
    onError = Ink,
)

/**
 * [choice] decides; SYSTEM follows the phone, which is what most people expect
 * and what the web client calls "Follow the system".
 */
@Composable
fun AreaTheme(choice: ThemeChoice, content: @Composable () -> Unit) {
    val dark = when (choice) {
        ThemeChoice.SYSTEM -> isSystemInDarkTheme()
        ThemeChoice.LIGHT -> false
        ThemeChoice.DARK -> true
    }
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
