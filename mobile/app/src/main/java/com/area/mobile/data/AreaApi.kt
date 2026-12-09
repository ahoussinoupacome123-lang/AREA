package com.area.mobile.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * What a call can return.
 *
 * A failure carries the **error code** from `docs/api-contract.md` section 4,
 * never the server's English `message`. The client is bilingual: a sentence
 * from the server cannot be shown to a user, a code can be translated.
 */
sealed interface ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>
    data class Failed(val code: String, val detail: String? = null) : ApiResult<Nothing>
}

/** Codes this client reacts to. Any other falls back to a generic message. */
object ErrorCode {
    const val INVALID_CREDENTIALS = "AUTH_INVALID_CREDENTIALS"
    const val TOKEN_EXPIRED = "AUTH_TOKEN_EXPIRED"
    const val FORBIDDEN = "AUTH_FORBIDDEN"
    const val NOT_FOUND = "NOT_FOUND"
    const val SERVICE_NOT_CONNECTED = "SERVICE_NOT_CONNECTED"
    const val RATE_LIMITED = "RATE_LIMITED"
    const val VALIDATION_FAILED = "VALIDATION_FAILED"
    const val INTERNAL = "INTERNAL"

    /**
     * The password was right but the account was never confirmed (403).
     * Frozen OpenAPI v0, change 2: it needed its own message, because telling
     * the user "wrong password" when the password is correct is a dead end.
     */
    const val NOT_CONFIRMED = "AUTH_NOT_CONFIRMED"

    /**
     * The route exists in the frozen description but its behaviour lands later
     * (501). Today: the OIDC routes until F1, and an unconfigured provider.
     * An honest answer beats a 404 that looks like a typo in our base URL.
     */
    const val NOT_IMPLEMENTED = "NOT_IMPLEMENTED"

    /** Not from the server: the phone could not reach it at all. */
    const val UNREACHABLE = "CLIENT_UNREACHABLE"
}

/**
 * Everything this client asks of the application server.
 *
 * Two implementations: [HttpAreaApi] talks to a real server, [FakeAreaApi]
 * answers locally. Swapping them is one line in [com.area.mobile.MainActivity],
 * which is what lets the mobile screens be built before M8 is frozen.
 */
interface AreaApi {
    suspend fun ping(): ApiResult<Unit>
    suspend fun login(email: String, password: String): ApiResult<Session>
    suspend fun refresh(): ApiResult<Session>
    suspend fun workflows(): ApiResult<Page<Workflow>>
    suspend fun setEnabled(id: String, enabled: Boolean): ApiResult<Workflow>
}

class HttpAreaApi(
    private val config: ServerConfig,
    private val session: SessionStore,
) : AreaApi {

    override suspend fun ping(): ApiResult<Unit> =
        when (val r = call("GET", "/ping", auth = false)) {
            is ApiResult.Ok -> ApiResult.Ok(Unit)
            is ApiResult.Failed -> r
        }

    override suspend fun login(email: String, password: String): ApiResult<Session> {
        val body = JSONObject()
            .put("email", email)
            .put("password", password)
            // Frozen OpenAPI v0, change 6. Without this the server defaults to
            // `web`, which means it sets the refresh token as an httpOnly
            // cookie and omits it from the body (contract 8.1) - so the phone
            // would never receive it and the session would die in 15 minutes.
            .put("client", CLIENT)
        return when (val r = call("POST", "/auth/login", body = body, auth = false)) {
            is ApiResult.Ok -> ApiResult.Ok(Session.from(r.value))
            is ApiResult.Failed -> r
        }
    }

    /**
     * Trades the stored refresh token for a new access token.
     *
     * Frozen OpenAPI v0, changes 7 and 8: sending `refresh_token` in the body
     * is how the server knows we are not the web client, and **the refresh
     * token rotates** - the one we just sent stops working. So the answer has
     * to be written back before anything else can use it; a client that keeps
     * the old one is signed out at its next refresh.
     */
    override suspend fun refresh(): ApiResult<Session> {
        val stored = session.refreshToken
            ?: return ApiResult.Failed(ErrorCode.TOKEN_EXPIRED)
        val body = JSONObject().put("refresh_token", stored)
        return when (val r = call("POST", "/auth/refresh", body = body, auth = false)) {
            is ApiResult.Ok -> {
                val fresh = Session.from(r.value)
                session.save(fresh)
                ApiResult.Ok(fresh)
            }
            is ApiResult.Failed -> r
        }
    }

    override suspend fun workflows(): ApiResult<Page<Workflow>> =
        when (val r = call("GET", "/workflows?limit=$PAGE_SIZE")) {
            is ApiResult.Ok -> {
                val arr = r.value.optJSONArray("items")
                val items = buildList {
                    for (i in 0 until (arr?.length() ?: 0)) add(Workflow.from(arr!!.getJSONObject(i)))
                }
                ApiResult.Ok(Page(items, r.value.optString("next_cursor").ifEmpty { null }))
            }
            is ApiResult.Failed -> r
        }

    override suspend fun setEnabled(id: String, enabled: Boolean): ApiResult<Workflow> {
        val body = JSONObject().put("enabled", enabled)
        return when (val r = call("PUT", "/workflows/$id/enabled", body = body)) {
            is ApiResult.Ok -> ApiResult.Ok(Workflow.from(r.value))
            is ApiResult.Failed -> r
        }
    }

    private suspend fun call(
        method: String,
        path: String,
        body: JSONObject? = null,
        auth: Boolean = true,
    ): ApiResult<JSONObject> = withContext(Dispatchers.IO) {
        val base = config.address
        if (base.isEmpty()) return@withContext ApiResult.Failed(ErrorCode.UNREACHABLE)
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(base + BASE_PATH + path).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = TIMEOUT_MS
                readTimeout = TIMEOUT_MS
                setRequestProperty("Accept", "application/json")
                if (auth) session.accessToken?.let {
                    setRequestProperty("Authorization", "Bearer $it")
                }
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    outputStream.bufferedWriter().use { it.write(body.toString()) }
                }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use(BufferedReader::readText).orEmpty()
            if (code in 200..299) {
                ApiResult.Ok(if (text.isBlank()) JSONObject() else JSONObject(text))
            } else {
                // Contract 4: every error response is {"error": {"code", ...}}
                val err = runCatching { JSONObject(text).getJSONObject("error") }.getOrNull()
                ApiResult.Failed(
                    err?.optString("code")?.ifEmpty { null } ?: ErrorCode.INTERNAL,
                    conn.getHeaderField("Retry-After"),
                )
            }
        } catch (e: Exception) {
            ApiResult.Failed(ErrorCode.UNREACHABLE, e.message)
        } finally {
            conn?.disconnect()
        }
    }

    private companion object {
        /** Contract 3: versioned from the first commit. */
        const val BASE_PATH = "/api/v1"
        const val TIMEOUT_MS = 5000

        /** Frozen OpenAPI v0, change 6: which client is signing in. */
        const val CLIENT = "android"
        const val PAGE_SIZE = 25
    }
}
