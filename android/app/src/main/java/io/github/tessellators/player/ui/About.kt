package io.github.tessellators.player.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.BuildConfigInfo
import io.github.tessellators.player.R
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.BrandMark
import io.github.tessellators.player.ui.components.Group
import io.github.tessellators.player.ui.components.GroupRow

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
fun AboutSection() {
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    Group(stringResource(R.string.settings_about)) {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.surfaceContainer).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            BrandMark(48.dp)
            Spacer(Modifier.width(16.dp))
            Column {
                Text(stringResource(R.string.app_name_full), style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.about_maker) + "\n" + stringResource(R.string.about_version, BuildConfigInfo.VERSION), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
                Text(stringResource(R.string.about_open_source), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
            }
        }
        AboutInfo.LINKS.forEach { (label, url) ->
            GroupRow(
                stringResource(label), onClick = { runCatching { uri.openUri(url) } },
                trailing = { AppIcon(R.drawable.ic_external_link, null, Modifier.size(20.dp), tint = c.onSurfaceVariant) },
            )
        }
    }
    Text(stringResource(R.string.about_ai), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 32.dp, vertical = 16.dp))
}
