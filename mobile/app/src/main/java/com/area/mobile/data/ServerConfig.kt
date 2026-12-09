package com.area.mobile.data

import android.content.Context

/**
 * Where the application server lives, as typed by the user.
 *
 * The subject requires this address to be configurable, so it cannot be a
 * build-time constant. It is not a secret, which is why plain preferences are
 * enough here: the session token that M15 introduces goes to the Android
 * Keystore instead, never to this file.
 */
class ServerConfig(context: Context) {

    private val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    var address: String
        get() = prefs.getString(KEY_ADDRESS, "").orEmpty()
        set(value) = prefs.edit().putString(KEY_ADDRESS, normalise(value)).apply()

    val isConfigured: Boolean get() = address.isNotEmpty()

    companion object {
        private const val FILE = "area.server"
        private const val KEY_ADDRESS = "address"

        /** Drops surrounding spaces and any trailing slashes, so paths concatenate cleanly. */
        fun normalise(raw: String): String = raw.trim().trimEnd('/')

        /** The client refuses anything that is not an absolute http(s) URL. */
        fun isValid(raw: String): Boolean {
            val v = normalise(raw)
            return (v.startsWith("http://") || v.startsWith("https://")) && v.length > 8
        }
    }
}
