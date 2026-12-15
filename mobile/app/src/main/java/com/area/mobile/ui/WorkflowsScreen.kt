package com.area.mobile.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import com.area.mobile.data.Language
import com.area.mobile.data.ThemeChoice
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.area.mobile.R
import com.area.mobile.data.RunOutcome
import com.area.mobile.data.Workflow

/**
 * M24 — list the workflows, enable and disable them.
 *
 * This is the whole mobile scope the subject allows: the client *consumes and
 * monitors*. Building a workflow is web only, so nothing here edits a node.
 *
 * The switch is **optimistic with a rollback**: flipping it updates the row at
 * once, and if the server refuses — `SERVICE_NOT_CONNECTED`, for instance —
 * the row springs back and the reason is announced. A switch that waits for a
 * round trip feels broken on a phone; one that never springs back lies.
 */
@Composable
fun WorkflowsScreen(
    language: Language,
    theme: ThemeChoice,
    onLanguage: (Language) -> Unit,
    onTheme: (ThemeChoice) -> Unit,
    state: WorkflowsState,
    onToggle: (Workflow, Boolean) -> Unit,
    onSignOut: () -> Unit,
) {
    Column(modifier = Modifier.safeDrawingPadding().fillMaxSize()) {
        SettingsBar(language, theme, onLanguage, onTheme)
        Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp, 16.dp, 16.dp, 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = stringResource(R.string.workflows_title),
                style = MaterialTheme.typography.headlineSmall,
            )
            TextButton(onClick = onSignOut) { Text(stringResource(R.string.sign_out)) }
        }

        when (state) {
            is WorkflowsState.Loading -> Column(Modifier.padding(16.dp)) {
                CircularProgressIndicator()
            }

            is WorkflowsState.Failed -> Text(
                text = errorMessage(state.code),
                color = MaterialTheme.colorScheme.error,
                modifier = Modifier.padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite },
            )

            is WorkflowsState.Loaded -> {
                if (state.message != null) {
                    Text(
                        text = errorMessage(state.message),
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(horizontal = 16.dp)
                            .semantics { liveRegion = LiveRegionMode.Polite },
                    )
                }
                if (state.items.isEmpty()) {
                    Text(
                        text = stringResource(R.string.workflows_empty),
                        modifier = Modifier.padding(16.dp),
                    )
                } else {
                    LazyColumn(
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(state.items, key = { it.id }) { w ->
                            WorkflowRow(w) { onToggle(w, it) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WorkflowRow(workflow: Workflow, onToggle: (Boolean) -> Unit) {
    val enabledLabel = stringResource(
        if (workflow.enabled) R.string.state_enabled else R.string.state_disabled
    )
    Card(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(workflow.name, style = MaterialTheme.typography.titleMedium)
                Text(
                    text = workflow.lastRunSummary(),
                    style = MaterialTheme.typography.bodySmall,
                    color = if (workflow.lastRun?.outcome == RunOutcome.FAILED)
                        MaterialTheme.colorScheme.error
                    else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Switch(
                checked = workflow.enabled,
                onCheckedChange = onToggle,
                // The row already reads its name; the switch announces its state.
                modifier = Modifier.semantics { stateDescription = enabledLabel },
            )
        }
    }
}

@Composable
private fun Workflow.lastRunSummary(): String {
    val run = lastRun ?: return stringResource(R.string.never_run)
    return when (run.outcome) {
        RunOutcome.SUCCESS -> stringResource(R.string.last_run_success, run.startedAt)
        RunOutcome.RUNNING -> stringResource(R.string.last_run_running)
        RunOutcome.REJECTED -> stringResource(R.string.last_run_rejected)
        RunOutcome.FAILED -> run.failingNodeId
            ?.let { stringResource(R.string.last_run_failed_at, it) }
            ?: stringResource(R.string.last_run_failed)
        RunOutcome.UNKNOWN -> stringResource(R.string.last_run_unknown)
    }
}

sealed interface WorkflowsState {
    data object Loading : WorkflowsState
    data class Failed(val code: String) : WorkflowsState
    /** [message] is a transient error code, such as a refused toggle. */
    data class Loaded(val items: List<Workflow>, val message: String? = null) : WorkflowsState
}
