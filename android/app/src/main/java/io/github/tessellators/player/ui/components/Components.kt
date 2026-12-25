package io.github.tessellators.player.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.SubcomposeAsyncImage
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MediaItem
import io.github.tessellators.player.ma.MediaItemImage
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

fun fmtTime(sec: Double?): String {
    if (sec == null || sec.isNaN() || sec < 0) return "0:00"
    val s = sec.toLong()
    val h = s / 3600
    val m = (s % 3600) / 60
    val r = s % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, r) else "%d:%02d".format(m, r)
}

fun MediaItem.bestImage(): MediaItemImage? =
    image ?: metadata?.images?.let { imgs -> imgs.firstOrNull { it.type == "thumb" } ?: imgs.firstOrNull() } ?: album?.bestImage() ?: podcast?.bestImage()

fun MediaItem.artistLine(): String =
    if (mediaType == "podcast_episode") podcast?.name.orEmpty() else artists.joinToString(", ") { it.name }

fun MediaItem.releaseDate(): String? = metadata?.releaseDate?.let {
    runCatching { OffsetDateTime.parse(it).toLocalDate().format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)) }.getOrNull()
}

/** One of the app's own icons (`res/drawable/ic_*`, written by `android/scripts/icons.mjs`). */
@Composable
fun AppIcon(@DrawableRes id: Int, contentDescription: String?, modifier: Modifier = Modifier, tint: Color = LocalContentColor.current) =
    Icon(painterResource(id), contentDescription, modifier, tint)

fun img(ma: MaClient?, i: MediaItemImage?, size: Int) = ma?.imageUrl(i, size)

@DrawableRes
private fun kindIcon(kind: String?): Int = when (kind) {
    "artist" -> R.drawable.ic_mic_vocal
    "album" -> R.drawable.ic_disc_3
    "playlist" -> R.drawable.ic_list_music
    "podcast", "podcast_episode" -> R.drawable.ic_podcast
    else -> R.drawable.ic_music_2
}

/** Cover art; a tonal tile with the item's icon while it loads or when there is none. */
@Composable
fun Artwork(url: String?, modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(12.dp), kind: String? = null) {
    val tile = MaterialTheme.colorScheme.surfaceContainerHighest
    Box(modifier.clip(shape).background(tile)) {
        val placeholder = @Composable {
            AppIcon(kindIcon(kind), null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.align(Alignment.Center).size(24.dp))
        }
        if (url == null) placeholder()
        else SubcomposeAsyncImage(
            model = url, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize(),
            loading = { Box(Modifier.fillMaxSize()) { placeholder() } },
            error = { Box(Modifier.fillMaxSize()) { placeholder() } },
        )
    }
}

/** The blurred cover behind the player, fading into the surface colour. */
@Composable
fun Backdrop(url: String?, modifier: Modifier = Modifier) {
    val surface = MaterialTheme.colorScheme.surface
    Box(modifier.fillMaxSize().background(surface)) {
        Crossfade(url, animationSpec = tween(1200), label = "backdrop") { u ->
            if (u != null) SubcomposeAsyncImage(
                model = u, contentDescription = null, contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().blur(100.dp), alpha = 0.45f,
            )
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to surface.copy(alpha = 0.45f), 0.55f to surface.copy(alpha = 0.75f), 1f to surface)))
    }
}

/**
 * One track or episode as a Material list item: 56dp cover (or the track number on an album),
 * the title with the full width it needs, artist and duration on one line below, and an
 * explicit "more" button, so the actions are not hidden behind a long press. Tap plays.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun TrackListItem(
    title: String,
    supporting: String,
    trailing: String?,
    artUrl: String?,
    onClick: () -> Unit,
    onMore: () -> Unit,
    current: Boolean = false,
    played: Boolean = false,
    number: Int? = null,
    kind: String? = null,
    progress: Float? = null,
) {
    val c = MaterialTheme.colorScheme
    ListItem(
        modifier = Modifier.combinedClickable(onClick = onClick, onLongClick = onMore),
        colors = ListItemDefaults.colors(containerColor = if (current) c.secondaryContainer else Color.Transparent),
        leadingContent = {
            if (number != null) {
                Text("$number", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.width(32.dp))
            } else {
                Artwork(artUrl, Modifier.size(56.dp), RoundedCornerShape(8.dp), kind)
            }
        },
        headlineContent = {
            Text(
                title, maxLines = 1, overflow = TextOverflow.Ellipsis,
                color = when { current -> c.onSecondaryContainer; played -> c.onSurfaceVariant; else -> c.onSurface },
                fontWeight = if (current) FontWeight.SemiBold else null,
            )
        },
        supportingContent = if (supporting.isBlank() && trailing == null && progress == null) null else {
            {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (played) {
                            AppIcon(R.drawable.ic_check, stringResource(R.string.played), Modifier.size(14.dp), tint = c.primary)
                            Spacer(Modifier.width(4.dp))
                        }
                        Text(listOfNotNull(supporting.ifBlank { null }, trailing).joinToString(" · "), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    if (progress != null) {
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(progress = { progress }, modifier = Modifier.width(120.dp), drawStopIndicator = {})
                    }
                }
            }
        },
        trailingContent = { IconButton(onClick = onMore) { AppIcon(R.drawable.ic_ellipsis_vertical, stringResource(R.string.more_actions)) } },
    )
}

/** Cover with title and one supporting line, for albums, playlists, artists and shows. "More" opens the actions; a long press does too. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun MediaCard(title: String, supporting: String, artUrl: String?, kind: String, badge: String?, width: Dp? = null, onClick: () -> Unit, onMore: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Column(
        (if (width != null) Modifier.width(width) else Modifier.fillMaxWidth())
            .clip(RoundedCornerShape(16.dp))
            .combinedClickable(onClick = onClick, onLongClick = onMore)
            .padding(6.dp),
    ) {
        Box {
            Artwork(artUrl, Modifier.fillMaxWidth().aspectRatio(1f), if (kind == "artist") CircleShape else RoundedCornerShape(16.dp), kind)
            if (badge != null) {
                Text(
                    badge, style = MaterialTheme.typography.labelSmall, color = c.onSecondaryContainer,
                    modifier = Modifier.padding(8.dp).clip(RoundedCornerShape(8.dp)).background(c.secondaryContainer).padding(horizontal = 6.dp, vertical = 2.dp),
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        Box {
            Column(Modifier.fillMaxWidth().padding(horizontal = 2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(end = 20.dp))
                if (supporting.isNotBlank()) Text(supporting, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            // a 48dp target around an icon level with the title; it reaches over the edge of the cover
            IconButton(onClick = onMore, modifier = Modifier.align(Alignment.TopEnd).layout { m, _ ->
                val p = m.measure(Constraints.fixed(48.dp.roundToPx(), 48.dp.roundToPx()))
                layout(p.width, 20.dp.roundToPx()) { p.place(12.dp.roundToPx(), -14.dp.roundToPx()) }
            }) { AppIcon(R.drawable.ic_ellipsis_vertical, stringResource(R.string.more_for, title), Modifier.size(20.dp)) }
        }
    }
}

@Composable
fun EmptyState(title: String, body: String? = null, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().padding(vertical = 64.dp, horizontal = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        if (body != null) {
            Spacer(Modifier.height(8.dp))
            Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        }
    }
}
