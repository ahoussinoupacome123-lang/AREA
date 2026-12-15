package com.area.mobile.data

import android.content.Context

/** Language the person chose, or the phone's own. */
enum class Language(val tag: String) {
    SYSTEM(""), ENGLISH("en"), FRENCH("fr");

    companion object {
        fun of(tag: String?) = entries.firstOrNull { it.tag == tag } ?: SYSTEM
    }
}

/** Light, dark, or whatever the phone is set to. */
enum class ThemeChoice(val key: String) {
    SYSTEM("system"), LIGHT("light"), DARK("dark");

    companion object {
        fun of(key: String?) = entries.firstOrNull { it.key == key } ?: SYSTEM
    }
}

/**
 * The two choices this client remembers between launches.
 *
 * Plain SharedPreferences, not the encrypted store: a language and a theme are
 * not secrets, and putting them beside the session token would mean unlocking
 * the keystore before the first frame can be drawn.
 */
class AppSettings(context: Context) {

    private val prefs = context.applicationContext
        .getSharedPreferences("area.settings", Context.MODE_PRIVATE)

    var language: Language
        get() = Language.of(prefs.getString(KEY_LANGUAGE, null))
        set(value) = prefs.edit().putString(KEY_LANGUAGE, value.tag).apply()

    var theme: ThemeChoice
        get() = ThemeChoice.of(prefs.getString(KEY_THEME, null))
        set(value) = prefs.edit().putString(KEY_THEME, value.key).apply()

    private companion object {
        const val KEY_LANGUAGE = "language"
        const val KEY_THEME = "theme"
    }
}
