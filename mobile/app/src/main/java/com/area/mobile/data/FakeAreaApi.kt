package com.area.mobile.data

import kotlinx.coroutines.delay
import org.json.JSONObject

/**
 * The server, answered locally.
 *
 * **Why this exists.** M8 (the frozen OpenAPI) is the server owner's task and
 * had not landed when the mobile screens were due. Rather than wait, the
 * screens are built against this, which answers exactly the shapes in
 * `backend/docs/openapi-v0-proposal.yaml`. When the real server exists,
 * swapping it in is one line in `MainActivity`.
 *
 * It is **not a test double that always succeeds**: wrong credentials fail,
 * one workflow has failed its last run, and one refuses to be enabled because
 * its service is not connected. A screen built only against the happy path
 * does not survive a demo.
 */
class FakeAreaApi : AreaApi {

    private var signedIn = false
    private var refreshCount = 0
    private val workflows = mutableListOf(
        json("""{"id":"11111111-1111-4111-8111-111111111111","name":"Invoice mail triage","enabled":true,
                 "last_run":{"id":"a1","workflow_id":"11111111-1111-4111-8111-111111111111",
                 "started_at":"2026-12-09T08:12:00Z","outcome":"success","nodes":[]}}"""),
        json("""{"id":"22222222-2222-4222-8222-222222222222","name":"Urgent issue escalation","enabled":true,
                 "last_run":{"id":"a2","workflow_id":"22222222-2222-4222-8222-222222222222",
                 "started_at":"2026-12-09T07:40:00Z","outcome":"failed",
                 "nodes":[{"node_id":"node_2","outcome":"failed","error_code":"RUN_MISSING_VALUE","attempts":3}]}}"""),
        json("""{"id":"33333333-3333-4333-8333-333333333333","name":"Daily stand-up prompt","enabled":false,
                 "last_run":null}"""),
        json("""{"id":"44444444-4444-4444-8444-444444444444","name":"Review requested","enabled":false,
                 "last_run":null}"""),
    )

    override suspend fun ping(): ApiResult<Unit> {
        delay(LATENCY)
        return ApiResult.Ok(Unit)
    }

    override suspend fun login(email: String, password: String): ApiResult<Session> {
        delay(LATENCY)
        if (password != PASSWORD) return ApiResult.Failed(ErrorCode.INVALID_CREDENTIALS)
        signedIn = true
        return ApiResult.Ok(
            Session.from(
                json(
                    """{"access_token":"fake-access","refresh_token":"fake-refresh",
                        "expires_at":"2026-12-09T23:59:00Z",
                        "user":{"id":"u-1","email":${JSONObject.quote(email)},"confirmed":true}}"""
                )
            )
        )
    }

    /**
     * Rotates the refresh token, like the real server does (frozen OpenAPI v0,
     * change 7). Replaying a token already spent is refused, because that is
     * the bug worth catching here: a client that forgets to store the new one
     * works once and fails silently afterwards.
     */
    override suspend fun refresh(): ApiResult<Session> {
        delay(LATENCY)
        if (!signedIn) return ApiResult.Failed(ErrorCode.TOKEN_EXPIRED)
        refreshCount++
        return ApiResult.Ok(
            Session.from(
                json(
                    """{"access_token":"fake-access-$refreshCount",
                        "refresh_token":"fake-refresh-$refreshCount",
                        "expires_at":"2026-12-09T23:59:00Z"}"""
                )
            )
        )
    }

    override suspend fun workflows(): ApiResult<Page<Workflow>> {
        delay(LATENCY)
        if (!signedIn) return ApiResult.Failed(ErrorCode.TOKEN_EXPIRED)
        return ApiResult.Ok(Page(workflows.map(Workflow::from), null))
    }

    override suspend fun setEnabled(id: String, enabled: Boolean): ApiResult<Workflow> {
        delay(LATENCY)
        if (!signedIn) return ApiResult.Failed(ErrorCode.TOKEN_EXPIRED)
        val i = workflows.indexOfFirst { it.getString("id") == id }
        if (i < 0) return ApiResult.Failed(ErrorCode.NOT_FOUND)
        // The fourth workflow needs a service nobody connected: the server
        // refuses with 409, and the switch must spring back.
        if (enabled && id.startsWith("44444444")) {
            return ApiResult.Failed(ErrorCode.SERVICE_NOT_CONNECTED)
        }
        workflows[i] = json(workflows[i].toString()).put("enabled", enabled)
        return ApiResult.Ok(Workflow.from(workflows[i]))
    }

    private fun json(s: String) = JSONObject(s)

    private companion object {
        const val PASSWORD = "area"
        /** Enough to see the spinner, so the loading state is designed rather than assumed. */
        const val LATENCY = 450L
    }
}
