package com.area.mobile.data

import org.json.JSONObject

/**
 * The objects the server sends, as `docs/api-contract.md` defines them.
 *
 * Parsed with `org.json`, which ships with Android: no dependency to audit,
 * which is the argument that chose this toolkit in the first place. The
 * contract requires clients to **ignore fields they do not know**, and reading
 * named keys does exactly that.
 */

data class User(
    val id: String,
    val email: String,
    val confirmed: Boolean,
) {
    companion object {
        fun from(o: JSONObject) = User(
            id = o.getString("id"),
            email = o.getString("email"),
            confirmed = o.optBoolean("confirmed", false),
        )
    }
}

/** Contract 8.1: a 15-minute access token, plus a refresh token in the body for Android. */
data class Session(
    val accessToken: String,
    val refreshToken: String?,
    val expiresAt: String,
    val user: User?,
) {
    companion object {
        fun from(o: JSONObject) = Session(
            accessToken = o.getString("access_token"),
            // Omitted for the web client, which gets a cookie. Present for us.
            refreshToken = o.optString("refresh_token").ifEmpty { null },
            expiresAt = o.optString("expires_at"),
            user = o.optJSONObject("user")?.let(User::from),
        )
    }
}

enum class RunOutcome { SUCCESS, FAILED, REJECTED, RUNNING, UNKNOWN;
    companion object {
        /** An outcome the server adds later must not crash an installed APK. */
        fun parse(s: String?) = entries.firstOrNull { it.name.equals(s, true) } ?: UNKNOWN
    }
}

data class Run(
    val id: String,
    val workflowId: String,
    val startedAt: String,
    val outcome: RunOutcome,
    val failingNodeId: String?,
    val failingErrorCode: String?,
) {
    companion object {
        fun from(o: JSONObject): Run {
            var node: String? = null
            var code: String? = null
            val nodes = o.optJSONArray("nodes")
            if (nodes != null) {
                for (i in 0 until nodes.length()) {
                    val n = nodes.getJSONObject(i)
                    if (n.optString("outcome") == "failed") {
                        node = n.optString("node_id").ifEmpty { null }
                        code = n.optString("error_code").ifEmpty { null }
                        break
                    }
                }
            }
            return Run(
                id = o.getString("id"),
                workflowId = o.optString("workflow_id"),
                startedAt = o.optString("started_at"),
                outcome = RunOutcome.parse(o.optString("outcome")),
                failingNodeId = node,
                failingErrorCode = code,
            )
        }
    }
}

/**
 * What the mobile client shows and toggles. The node graph is deliberately not
 * modelled: the builder is web only, so this client never edits a workflow.
 */
data class Workflow(
    val id: String,
    val name: String,
    val enabled: Boolean,
    val lastRun: Run?,
) {
    companion object {
        fun from(o: JSONObject) = Workflow(
            id = o.getString("id"),
            name = o.optString("name"),
            enabled = o.optBoolean("enabled", false),
            lastRun = o.optJSONObject("last_run")?.let(Run::from),
        )
    }
}

/** One page of a collection. Contract 3: never a bare array. */
data class Page<T>(val items: List<T>, val nextCursor: String?)
