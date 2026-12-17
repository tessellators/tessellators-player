package io.github.tessellators.player.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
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
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.BuildConfigInfo
import io.github.tessellators.player.data.UpdateState
import io.github.tessellators.player.data.Updates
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
                Text("Check for new versions?", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Once a day the app asks GitHub whether a newer release exists. GitHub sees your IP address and the app version. Nothing about your server or music is sent.",
                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp),
                )
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { runCatching { uri.openUri(UPDATE_PRIVACY_URL) } }) { Text("Details") }
                    TextButton(onClick = { updates.setMode(false) }) { Text("No thanks") }
                    Button(onClick = { updates.setMode(true) }) { Text("Check daily") }
                }
            } else if (offered != null) {
                Text("Version ${offered.version} is available", style = MaterialTheme.typography.titleMedium)
                offered.summary.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp)) }
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { updates.skip(offered.version) }) { Text("Skip this version") }
                    TextButton(onClick = { updates.later() }) { Text("Later") }
                    Button(onClick = { runCatching { uri.openUri(offered.url) } }) { Text("Download") }
                }
            }
        }
    }
}

/** Settings > Updates: the switch, the status line and Check now. */
@Composable
fun UpdateSettings(updates: Updates, u: UpdateState) {
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    val tc = ListItemDefaults.colors(containerColor = Color.Transparent)
    ListItem(
        colors = tc,
        leadingContent = { Icon(Icons.Rounded.SystemUpdate, null) },
        headlineContent = { Text("Check for updates automatically") },
        supportingContent = { Text("Once a day, asks GitHub only. Nothing about your server or music is sent.") },
        trailingContent = { Switch(checked = u.mode == "on", onCheckedChange = { updates.setMode(it) }) },
    )
    val when_ = u.checkedAt?.let { DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(it)) }
    val status = when {
        u.checking -> "Checking…"
        u.offered != null -> "Version ${u.offered.version} available"
        u.confirmed -> "You have the latest version (${BuildConfigInfo.VERSION})"
        u.error != null -> "Couldn't check (${u.error})"
        when_ != null -> "Up to date · checked $when_"
        else -> "Not checked yet"
    }
    ListItem(
        colors = tc,
        headlineContent = { Text("Version ${BuildConfigInfo.VERSION}") },
        supportingContent = { Text(status) },
        trailingContent = {
            Row {
                if (u.offered != null) TextButton(onClick = { runCatching { uri.openUri(u.offered.url) } }) { Text("Download") }
                else TextButton(onClick = { runCatching { uri.openUri(Updates.RELEASES + "latest") } }) { Text("Release notes") }
                TextButton(onClick = { updates.checkNow() }, enabled = !u.checking) { Text("Check now", color = if (u.checking) c.outline else c.primary) }
            }
        },
    )
}
