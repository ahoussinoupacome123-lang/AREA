package com.area.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.area.mobile.data.ApiResult
import com.area.mobile.data.AreaApi
import com.area.mobile.data.FakeAreaApi
import com.area.mobile.data.HttpAreaApi
import com.area.mobile.data.ServerConfig
import com.area.mobile.data.SessionStore
import com.area.mobile.data.Workflow
import com.area.mobile.ui.LoginScreen
import com.area.mobile.ui.LoginState
import com.area.mobile.ui.ServerAddressScreen
import com.area.mobile.ui.ServerStatus
import com.area.mobile.ui.WorkflowsScreen
import com.area.mobile.ui.WorkflowsState
import kotlinx.coroutines.launch

/**
 * Where the three screens are wired together, and the only place that knows
 * whether the server is real.
 *
 * **Swapping the API is one line.** `USE_FAKE_SERVER` exists because M8 (the
 * frozen OpenAPI) and M13 (auth) were not delivered when the mobile screens
 * were due. The screens are built against [FakeAreaApi], which answers the
 * shapes drafted in `backend/docs/openapi-v0-proposal.yaml`. Flip the flag and
 * the same screens talk to the real server, with no other change.
 */
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val config = ServerConfig(applicationContext)
        val session = SessionStore(applicationContext)
        val api: AreaApi = if (USE_FAKE_SERVER) FakeAreaApi() else HttpAreaApi(config, session)

        setContent { MaterialTheme { AreaApp(config, session, api) } }
    }

    private companion object {
        /** Until M8 and M13 land. The real client is one edit away. */
        const val USE_FAKE_SERVER = true
    }
}

private enum class Screen { SERVER, LOGIN, WORKFLOWS }

@Composable
private fun AreaApp(config: ServerConfig, session: SessionStore, api: AreaApi) {
    // A phone that already knows its server and is signed in opens on the list.
    var screen by remember {
        mutableStateOf(
            when {
                session.isSignedIn -> Screen.WORKFLOWS
                config.isConfigured -> Screen.LOGIN
                else -> Screen.SERVER
            }
        )
    }
    val scope = rememberCoroutineScope()

    when (screen) {
        Screen.SERVER -> {
            var address by remember { mutableStateOf(config.address) }
            var status by remember { mutableStateOf<ServerStatus>(ServerStatus.Untested) }
            ServerAddressScreen(
                address = address,
                status = status,
                onAddressChange = { address = it; status = ServerStatus.Untested },
                onSubmit = {
                    if (!ServerConfig.isValid(address)) {
                        status = ServerStatus.BadAddress
                    } else {
                        config.address = address
                        address = config.address
                        status = ServerStatus.Testing
                        scope.launch {
                            status = when (val r = api.ping()) {
                                is ApiResult.Ok -> ServerStatus.Reachable.also { screen = Screen.LOGIN }
                                is ApiResult.Failed -> ServerStatus.Unreachable(r.code)
                            }
                        }
                    }
                },
            )
        }

        Screen.LOGIN -> {
            var email by remember { mutableStateOf(session.email.orEmpty()) }
            var password by remember { mutableStateOf("") }
            var state by remember { mutableStateOf<LoginState>(LoginState.Idle) }
            LoginScreen(
                email = email,
                password = password,
                state = state,
                onEmailChange = { email = it; state = LoginState.Idle },
                onPasswordChange = { password = it; state = LoginState.Idle },
                onChangeServer = { screen = Screen.SERVER },
                onSubmit = {
                    state = LoginState.Submitting
                    scope.launch {
                        when (val r = api.login(email.trim(), password)) {
                            is ApiResult.Ok -> {
                                session.save(r.value)
                                password = ""
                                state = LoginState.Idle
                                screen = Screen.WORKFLOWS
                            }
                            is ApiResult.Failed -> state = LoginState.Failed(r.code)
                        }
                    }
                },
            )
        }

        Screen.WORKFLOWS -> {
            var state by remember { mutableStateOf<WorkflowsState>(WorkflowsState.Loading) }

            suspend fun load() {
                state = when (val r = api.workflows()) {
                    is ApiResult.Ok -> WorkflowsState.Loaded(r.value.items)
                    is ApiResult.Failed -> WorkflowsState.Failed(r.code)
                }
            }
            LaunchedEffect(Unit) { load() }

            WorkflowsScreen(
                state = state,
                onSignOut = {
                    session.clear()
                    screen = Screen.LOGIN
                },
                onToggle = { workflow, wanted ->
                    val loaded = state as? WorkflowsState.Loaded ?: return@WorkflowsScreen
                    // Optimistic: the row moves now, and springs back if refused.
                    val before = loaded.items
                    state = WorkflowsState.Loaded(before.replace(workflow.id) { it.copy(enabled = wanted) })
                    scope.launch {
                        when (val r = api.setEnabled(workflow.id, wanted)) {
                            is ApiResult.Ok -> state = WorkflowsState.Loaded(
                                (state as WorkflowsState.Loaded).items.replace(workflow.id) { r.value }
                            )
                            is ApiResult.Failed ->
                                state = WorkflowsState.Loaded(before, message = r.code)
                        }
                    }
                },
            )
        }
    }
}

private fun List<Workflow>.replace(id: String, block: (Workflow) -> Workflow) =
    map { if (it.id == id) block(it) else it }
