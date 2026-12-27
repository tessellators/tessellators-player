package io.github.tessellators.player.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.BuildConfigInfo
import io.github.tessellators.player.R
import io.github.tessellators.player.data.UpdateState
import io.github.tessellators.player.data.Updates
import io.github.tessellators.player.ui.components.AppIcon

/**
 * Settings > About. The same sentence, links and order as on the desktop (shared/about.ts). The
 * addresses are fixed here and never come from a server; each opens in the browser, only on a tap.
 */
object AboutInfo {
    private const val REPO = "https://github.com/tessellators/tessellators-player"
    val LINKS = listOf(
        R.string.about_source to REPO,
        R.string.about_notes to "$REPO/releases",
        R.string.about_privacy to "$REPO/blob/main/PRIVACY.md",
        R.string.about_licence to "$REPO/blob/main/LICENSE",
        R.string.about_report to "$REPO/issues",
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
            leadingContent = { AppIcon(R.drawable.ic_info, null) },
            headlineContent = { Text(stringResource(R.string.app_name_full)) },
            supportingContent = { Text(stringResource(R.string.about_maker) + "\n" + stringResource(R.string.about_version, BuildConfigInfo.VERSION) + "\n" + updateStatus(u)) },
            trailingContent = {
                Row {
                    if (u.offered != null) TextButton(onClick = { runCatching { uri.openUri(u.offered.url) } }) { Text(stringResource(R.string.update_download)) }
                    TextButton(onClick = { updates.checkNow() }, enabled = !u.checking) { Text(stringResource(R.string.update_check_now), color = if (u.checking) c.outline else c.primary) }
                }
            },
        )
        Text(stringResource(R.string.about_open_source), style = MaterialTheme.typography.bodyLarge, color = c.onSurface, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
        AboutInfo.LINKS.forEach { (label, url) ->
            ListItem(
                colors = tc,
                modifier = Modifier.clickable(role = Role.Button) { runCatching { uri.openUri(url) } },
                headlineContent = { Text(stringResource(label)) },
                trailingContent = { AppIcon(R.drawable.ic_external_link, null) },
            )
        }
        Text(stringResource(R.string.about_ai), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp, vertical = 16.dp))
    }
}
