package io.github.tessellators.player.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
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
    when (mediaType) {
        "podcast_episode" -> podcast?.name.orEmpty()
        "audiobook" -> authors.joinToString(", ")
        else -> artists.joinToString(", ") { it.name }
    }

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
    "audiobook" -> R.drawable.ic_book_audio
    else -> R.drawable.ic_music_2
}

/** Cover art; a tonal tile with the item's icon while it loads or when there is none. */
@Composable
fun Artwork(url: String?, modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(12.dp), kind: String? = null) {
    // no subcomposition here: lists scroll through many of these
    var loaded by remember(url) { mutableStateOf(false) }
    Box(modifier.clip(shape).background(MaterialTheme.colorScheme.surfaceContainerHighest), contentAlignment = Alignment.Center) {
        if (!loaded) AppIcon(kindIcon(kind), null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(24.dp))
        if (url != null) AsyncImage(url, contentDescription = null, contentScale = ContentScale.Crop, onSuccess = { loaded = true }, modifier = Modifier.fillMaxSize())
    }
}

/** The blurred cover behind the player, fading into the surface colour. */
@Composable
fun Backdrop(url: String?, modifier: Modifier = Modifier) {
    val surface = MaterialTheme.colorScheme.surface
    Box(modifier.fillMaxSize().background(surface)) {
        Crossfade(url, animationSpec = tween(1200), label = "backdrop") { u ->
            if (u != null) AsyncImage(
                model = u, contentDescription = null, contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().blur(100.dp), alpha = 0.45f,
            )
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to surface.copy(alpha = 0.45f), 0.55f to surface.copy(alpha = 0.75f), 1f to surface)))
    }
}

/**
 * One track or episode: the cover (or the track number on an album), the title with the full width
 * it needs, artist and duration on one line below, and an explicit "more" button, so the actions
 * are not hidden behind a long press. Tap plays. A chapter has no other actions, so no button.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun TrackListItem(
    title: String,
    supporting: String,
    trailing: String?,
    artUrl: String?,
    onClick: () -> Unit,
    onMore: (() -> Unit)?,
    current: Boolean = false,
    played: Boolean = false,
    dimmed: Boolean = false,
    number: Int? = null,
    kind: String? = null,
    progress: Float? = null,
) {
    val c = MaterialTheme.colorScheme
    val more = stringResource(R.string.more_actions)
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
            .background(if (current) c.surfaceContainerHigh else Color.Transparent)
            .combinedClickable(onClick = onClick, onLongClick = onMore, onLongClickLabel = if (onMore != null) more else null)
            .semantics { if (current) selected = true }
            .heightIn(min = 64.dp).padding(start = 8.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (number == null) Artwork(artUrl, Modifier.size(52.dp), RoundedCornerShape(8.dp), kind)
        else Box(Modifier.width(32.dp), contentAlignment = Alignment.Center) {
            if (current) AppIcon(R.drawable.ic_audio_lines, null, Modifier.size(20.dp), tint = c.primary)
            else Text("$number", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge,
                color = when { current -> c.primary; played || dimmed -> c.onSurfaceVariant; else -> c.onSurface },
                fontWeight = if (current) FontWeight.SemiBold else FontWeight.Medium,
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (played) {
                    AppIcon(R.drawable.ic_check, stringResource(R.string.played), Modifier.size(14.dp), tint = c.primary)
                    Spacer(Modifier.width(4.dp))
                }
                val line = listOfNotNull(supporting.ifBlank { null }, trailing).joinToString(" · ")
                if (line.isNotEmpty()) Text(line, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (progress != null) LinearProgressIndicator(progress = { progress }, modifier = Modifier.padding(top = 6.dp).width(120.dp), drawStopIndicator = {})
        }
        if (onMore != null) IconButton(onClick = onMore) { AppIcon(R.drawable.ic_ellipsis_vertical, more, tint = c.onSurfaceVariant) }
    }
}

/**
 * Cover with title and one supporting line. A cover that opens a page has its actions on that page
 * (and behind a long press); only one that [plays] on a tap needs a "more" button of its own.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun MediaCard(title: String, supporting: String, artUrl: String?, kind: String, width: Dp? = null, plays: Boolean = false, onClick: () -> Unit, onMore: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Column(
        (if (width != null) Modifier.width(width) else Modifier.fillMaxWidth())
            .clip(RoundedCornerShape(24.dp))
            .combinedClickable(onClick = onClick, onLongClick = onMore, onLongClickLabel = stringResource(R.string.more_for, title))
            .padding(8.dp),
        horizontalAlignment = if (kind == "artist") Alignment.CenterHorizontally else Alignment.Start,
    ) {
        Artwork(artUrl, Modifier.fillMaxWidth().aspectRatio(1f), if (kind == "artist") CircleShape else RoundedCornerShape(16.dp), kind)
        Spacer(Modifier.height(8.dp))
        Box(Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = if (kind == "artist") Alignment.CenterHorizontally else Alignment.Start) {
                Text(title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(end = if (plays) 20.dp else 0.dp))
                if (supporting.isNotBlank()) Text(supporting, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            // a 48dp target around an icon level with the title; it reaches over the edge of the cover
            if (plays) IconButton(onClick = onMore, modifier = Modifier.align(Alignment.TopEnd).layout { m, _ ->
                val p = m.measure(Constraints.fixed(48.dp.roundToPx(), 48.dp.roundToPx()))
                layout(p.width, 20.dp.roundToPx()) { p.place(14.dp.roundToPx(), -14.dp.roundToPx()) }
            }) { AppIcon(R.drawable.ic_ellipsis_vertical, stringResource(R.string.more_for, title), Modifier.size(20.dp)) }
        }
    }
}

/** A label where the room is fixed: with very large text it gets a little smaller before it would be cut off. */
@Composable
fun FitLabel(text: String) = Text(text, maxLines = 1, softWrap = false, autoSize = TextAutoSize.StepBased(minFontSize = 9.sp, maxFontSize = 14.sp, stepSize = 0.5.sp))

/** Lets a row that scrolls sideways reach the edges of the screen inside a grid with side padding. */
fun Modifier.bleed(side: Dp) = layout { m, constraints ->
    val px = side.roundToPx()
    val p = m.measure(constraints.copy(minWidth = constraints.maxWidth + 2 * px, maxWidth = constraints.maxWidth + 2 * px))
    layout(constraints.maxWidth, p.height) { p.place(-px, 0) }
}

/** Settings that belong together: a title over one block with rounded ends. */
@Composable
fun Group(title: String, content: @Composable ColumnScope.() -> Unit) {
    Text(
        title, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary,
        modifier = Modifier.padding(start = 32.dp, end = 16.dp, top = 24.dp, bottom = 8.dp).semantics { heading() },
    )
    Column(Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(24.dp)), verticalArrangement = Arrangement.spacedBy(2.dp), content = content)
}

@Composable
fun GroupRow(
    title: String,
    text: String? = null,
    @DrawableRes icon: Int? = null,
    danger: Boolean = false,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    trailing: @Composable (() -> Unit)? = null,
    below: @Composable (() -> Unit)? = null,
) {
    val c = MaterialTheme.colorScheme
    val tint = when { !enabled -> c.outline; danger -> c.error; else -> c.onSurface }
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.surfaceContainer)
            .then(if (onClick != null) Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick) else Modifier)
            .heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                AppIcon(icon, null, tint = if (danger) tint else c.onSurfaceVariant)
                Spacer(Modifier.width(16.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, color = tint)
                if (text != null) Text(text, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
            }
            if (trailing != null) {
                Spacer(Modifier.width(12.dp))
                trailing()
            }
        }
        if (below != null) {
            Spacer(Modifier.height(12.dp))
            below()
        }
    }
}

@Composable
fun EmptyState(title: String, body: String? = null, action: @Composable (() -> Unit)? = null) {
    Column(Modifier.fillMaxWidth().padding(vertical = 64.dp, horizontal = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        if (body != null) {
            Spacer(Modifier.height(8.dp))
            Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        }
        if (action != null) {
            Spacer(Modifier.height(16.dp))
            action()
        }
    }
}
