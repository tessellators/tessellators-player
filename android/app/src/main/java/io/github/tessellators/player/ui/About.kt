package io.github.tessellators.player.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.BuildConfigInfo
import io.github.tessellators.player.data.UpdateState
import io.github.tessellators.player.data.Updates

/**
 * Settings > About. The same sentence, links and order as on the desktop (shared/about.ts). The
 * addresses are fixed here and never come from a server; each opens in the browser, only on a tap.
 */
object AboutInfo {
    const val OPEN_SOURCE = "Open source. Free for everyone."
    const val AI_NOTICE = "Built with agentic AI. No guarantee."

    private const val REPO = "https://github.com/tessellators/tessellators-player"
    val LINKS = listOf(
        "Source code" to REPO,
        "Release notes" to "$REPO/releases",
        "Privacy policy" to "$REPO/blob/main/PRIVACY.md",
        "Licence" to "$REPO/blob/main/LICENSE",
        "Report a problem" to "$REPO/issues",
    )
}

@Composable
fun AboutSection(updates: Updates, u: UpdateState) {
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    val tc = ListItemDefaults.colors(containerColor = Color.Transparent)
    Column {
        ListItem(
            colors = tc,
            leadingContent = { Icon(Icons.Rounded.Info, null) },
            headlineContent = { Text(BuildConfigInfo.APP_NAME) },
            supportingContent = { Text("Version ${BuildConfigInfo.VERSION}\n${updateStatus(u)}") },
            trailingContent = {
                Row {
                    if (u.offered != null) TextButton(onClick = { runCatching { uri.openUri(u.offered.url) } }) { Text("Download") }
                    TextButton(onClick = { updates.checkNow() }, enabled = !u.checking) { Text("Check now", color = if (u.checking) c.outline else c.primary) }
                }
            },
        )
        Text(AboutInfo.OPEN_SOURCE, style = MaterialTheme.typography.bodyLarge, color = c.onSurface, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
        AboutInfo.LINKS.forEach { (label, url) ->
            ListItem(
                colors = tc,
                modifier = Modifier.clickable(role = Role.Button) { runCatching { uri.openUri(url) } },
                headlineContent = { Text(label) },
                trailingContent = { Icon(Icons.AutoMirrored.Rounded.OpenInNew, null) },
            )
        }
        Text(AboutInfo.AI_NOTICE, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp, vertical = 16.dp))
    }
}
