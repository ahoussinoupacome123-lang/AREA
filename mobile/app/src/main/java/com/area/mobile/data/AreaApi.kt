package com.area.mobile.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/** What a call to the server can return, without leaking exceptions to the UI. */
sealed interface ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>
    data class Failed(val reason: String) : ApiResult<Nothing>
}

/**
 * Every call the client makes to the application server.
 *
 * Deliberately thin: the client holds no business logic. It reads what the
 * server exposes and shows it. The endpoints beyond /ping arrive with the
 * OpenAPI contract (M8).
 */
class AreaApi(private val config: ServerConfig) {

    suspend fun ping(): ApiResult<String> = get("/ping")

    private suspend fun get(path: String): ApiResult<String> = withContext(Dispatchers.IO) {
        val base = config.address
        if (base.isEmpty()) return@withContext ApiResult.Failed("no server address set")
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(base + path).openConnection() as HttpURLConnection).apply {
                connectTimeout = TIMEOUT_MS
                readTimeout = TIMEOUT_MS
                requestMethod = "GET"
            }
            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code in 200..299) ApiResult.Ok(body)
            else ApiResult.Failed("HTTP $code")
        } catch (e: Exception) {
            ApiResult.Failed(e.message ?: e.javaClass.simpleName)
        } finally {
            conn?.disconnect()
        }
    }

    private companion object {
        /** Bounded so a wrong address fails fast instead of hanging the screen. */
        const val TIMEOUT_MS = 5000
    }
}
