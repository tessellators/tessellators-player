package io.github.tessellators.player.ui

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.R
import io.github.tessellators.player.ui.components.AppIcon

val BAR_HEIGHT = 64.dp

/**
 * The top of every screen. What the screen needs goes in [content]; Settings always sits in the
 * same corner, so it is one tap away wherever you are, also on a page several steps deep.
 */
@Composable
fun ScreenBar(app: AppState, modifier: Modifier = Modifier, start: Dp = 4.dp, content: @Composable RowScope.() -> Unit) =
    Row(modifier.fillMaxWidth().statusBarsPadding().heightIn(min = BAR_HEIGHT).padding(start = start, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        content()
        IconButton(onClick = { app.settings = true }) {
            BadgedBox(badge = { if (app.updateDot) Badge() }) {
                AppIcon(R.drawable.ic_settings, stringResource(if (app.updateDot) R.string.settings_update else R.string.settings))
            }
        }
    }
