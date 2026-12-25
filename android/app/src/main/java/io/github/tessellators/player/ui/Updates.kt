package io.github.tessellators.player.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.BuildConfigInfo
import io.github.tessellators.player.R
import io.github.tessellators.player.data.UpdateState
import io.github.tessellators.player.data.Updates
import io.github.tessellators.player.ma.text
import io.github.tessellators.player.ui.components.AppIcon
import java.text.DateFormat
import java.util.Date

const val UPDATE_PRIVACY_URL = "https://github.com/tessellators/tessellators-player#update-check-opt-in"

/** The consent question (once, after setup) or the card for an offered update. Plain text only. */
@Composable
fun UpdateNotices(updates: Updates, u: UpdateState) {
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    val offered = u.offered
    if (!u.loaded || (u.mode != "ask" && (offered == null || u.cardHidden))) return
    Card(
        Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp),
        colors = CardDefaults.cardColors(containerColor = c.secondaryContainer),
    ) {
        Column(Modifier.padding(16.dp)) {
            if (u.mode == "ask") {
                Text(stringResource(R.string.update_ask_title), style = MaterialTheme.typography.titleMedium)
                Text(
                    stringResource(R.string.update_ask_text),
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp),
                )
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { runCatching { uri.openUri(UPDATE_PRIVACY_URL) } }) { Text(stringResource(R.string.update_details)) }
                    TextButton(onClick = { updates.setMode(false) }) { Text(stringResource(R.string.update_no_thanks)) }
                    Button(onClick = { updates.setMode(true) }) { Text(stringResource(R.string.update_check_daily)) }
                }
            } else if (offered != null) {
                Text(stringResource(R.string.update_card_title, offered.version), style = MaterialTheme.typography.titleMedium)
                offered.summary.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp)) }
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { updates.skip(offered.version) }) { Text(stringResource(R.string.update_skip)) }
                    TextButton(onClick = { updates.later() }) { Text(stringResource(R.string.update_later)) }
                    Button(onClick = { runCatching { uri.openUri(offered.url) } }) { Text(stringResource(R.string.update_download)) }
                }
            }
        }
    }
}

/** Settings > Updates: the switch. Version, status and Check now are in About. */
@Composable
fun UpdateSettings(updates: Updates, u: UpdateState) {
    val tc = ListItemDefaults.colors(containerColor = Color.Transparent)
    ListItem(
        colors = tc,
        leadingContent = { AppIcon(R.drawable.ic_download, null) },
        headlineContent = { Text(stringResource(R.string.update_auto)) },
        supportingContent = { Text(stringResource(R.string.update_auto_text)) },
        trailingContent = { Switch(checked = u.mode == "on", onCheckedChange = { updates.setMode(it) }) },
    )
}

/** The status line under the version in Settings > About. */
@Composable
fun updateStatus(u: UpdateState): String {
    val checked = u.checkedAt?.let { DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(it)) }
    return when {
        u.checking -> stringResource(R.string.update_checking)
        u.offered != null -> stringResource(R.string.update_available, u.offered.version)
        u.confirmed -> stringResource(R.string.update_latest, BuildConfigInfo.VERSION)
        u.error != null -> stringResource(R.string.update_failed, u.error.text())
        checked != null -> stringResource(R.string.update_current, checked)
        else -> stringResource(R.string.update_never)
    }
}
