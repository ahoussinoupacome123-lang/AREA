package com.area.mobile.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys

/**
 * Where the session lives on the phone.
 *
 * `docs/api-contract.md` section 8.1 requires both tokens in
 * **EncryptedSharedPreferences** on Android. The key material sits in the
 * Android Keystore, which is hardware-backed on most devices and never leaves
 * it — so a device backup or an `adb` pull of the app's data folder yields
 * ciphertext, not a 30-day session.
 *
 * That is also the first claim **SEC-AUTH** has to demonstrate, and the reason
 * `allowBackup` is off in the manifest.
 */
class SessionStore(context: Context) {

    private val prefs: SharedPreferences = run {
        // security-crypto 1.0.0: the master key is an alias into the Android
        // Keystore, not an object. The key material never leaves the Keystore.
        val alias = MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC)
        EncryptedSharedPreferences.create(
            FILE,
            alias,
            context,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    val accessToken: String? get() = prefs.getString(KEY_ACCESS, null)
    val isSignedIn: Boolean get() = accessToken != null
    val email: String? get() = prefs.getString(KEY_EMAIL, null)

    fun save(session: Session) {
        prefs.edit()
            .putString(KEY_ACCESS, session.accessToken)
            .putString(KEY_REFRESH, session.refreshToken)
            .putString(KEY_EMAIL, session.user?.email)
            .apply()
    }

    /** Signing out removes the tokens rather than marking them unused. */
    fun clear() = prefs.edit().clear().apply()

    private companion object {
        const val FILE = "area.session"
        const val KEY_ACCESS = "access_token"
        const val KEY_REFRESH = "refresh_token"
        const val KEY_EMAIL = "email"
    }
}
