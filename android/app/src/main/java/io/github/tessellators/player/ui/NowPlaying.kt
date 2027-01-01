package io.github.tessellators.player.ui

import androidx.annotation.DrawableRes
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.SliderState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.NowPlaying
import io.github.tessellators.player.ma.Player
import io.github.tessellators.player.ma.SKIP_SECONDS
import io.github.tessellators.player.ma.chapterAt
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.Artwork
import io.github.tessellators.player.ui.components.Backdrop
import io.github.tessellators.player.ui.components.EmptyState
import io.github.tessellators.player.ui.components.TrackListItem
import io.github.tessellators.player.ui.components.artistLine
import io.github.tessellators.player.ui.components.bestImage
import io.github.tessellators.player.ui.components.fmtTime
import io.github.tessellators.player.ui.components.img
import io.github.tessellators.player.ui.theme.HiResGold

/**
 * The player, top to bottom: where the music comes from (tap to open it), the cover, what plays
 * and in which format, the position, the transport, and at the bottom, within thumb reach, the
 * player it plays on and the queue. The cover takes the room that is left, so everything fits on
 * every phone; on its side the phone shows it next to the controls. Volume belongs to the player,
 * so it lives in the player sheet (and on the phone's volume buttons), not here.
 */
@Composable
fun NowPlayingScreen(repo: MaRepository, np: NowPlaying, app: AppState) {
    val c = MaterialTheme.colorScheme
    val window = LocalWindowInfo.current.containerSize
    Box(Modifier.fillMaxSize()) {
        Backdrop(np.imageUrl)
        if (np.player != null && window.width > window.height) {
            Row(Modifier.fillMaxSize().statusBarsPadding().padding(start = 24.dp, end = 56.dp), horizontalArrangement = Arrangement.spacedBy(32.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(0.8f)) {
                    Cover(np, Modifier.weight(1f).fillMaxWidth())
                    PlayerAndQueue(np, app)
                }
                Column(Modifier.weight(1.2f).verticalScroll(rememberScrollState())) { Controls(repo, np, app, low = true) }
            }
            ScreenBar(app) { Spacer(Modifier.weight(1f)) }
            return@Box
        }
        Column(Modifier.fillMaxSize()) {
            ScreenBar(app) {
                Spacer(Modifier.width(48.dp)) // as wide as the settings button, so the text is centred
                // context: the album or show this comes from, or the chapter of a book
                val book = if (np.isBook) np.track else null
                val st by repo.state.collectAsStateWithLifecycle()
                val chapters = rememberChapters(repo, st.status, book)
                val chapter = chapterAt(chapters, np.elapsedSec)
                val context = book ?: np.album
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(16.dp))
                        .clickable(enabled = context?.uri?.isNotBlank() == true) {
                            context?.let { app.open(DetailRef(if (np.isBook) "audiobook" else if (np.isEpisode) "podcast" else "album", it), Tab.Library) }
                        }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (context != null) {
                        Text(stringResource(if (np.isBook) R.string.now_from_audiobook else if (np.isEpisode) R.string.now_from_podcast else R.string.now_from_album), style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
                        Text(chapters.getOrNull(chapter)?.let { chapterName(it, chapter) } ?: context.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                    }
                }
            }
            if (np.player == null) {
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    EmptyState(stringResource(R.string.now_no_player), stringResource(R.string.now_no_player_text))
                }
                PlayerAndQueue(np, app, Modifier.padding(horizontal = 24.dp))
            } else Column(Modifier.weight(1f).padding(horizontal = 24.dp)) {
                Cover(np, Modifier.weight(1f).fillMaxWidth().padding(top = 8.dp, bottom = 20.dp))
                Controls(repo, np, app)
                PlayerAndQueue(np, app)
            }
        }
    }
}

/** The largest square that fits; a little smaller while paused. */
@Composable
private fun Cover(np: NowPlaying, modifier: Modifier) = Box(modifier, contentAlignment = Alignment.Center) {
    val scale by animateFloatAsState(if (np.playing) 1f else 0.92f, tween(350), label = "cover")
    Crossfade(np.imageUrl, animationSpec = tween(350), label = "art", modifier = Modifier.aspectRatio(1f).graphicsLayer { scaleX = scale; scaleY = scale }) {
        Artwork(it, Modifier.fillMaxSize(), RoundedCornerShape(28.dp))
    }
}

/** Everything between the cover and the player; [low] saves height for a phone on its side. */
@Composable
private fun Controls(repo: MaRepository, np: NowPlaying, app: AppState, low: Boolean = false) {
    val high = if (low) 64.dp else 72.dp
    val c = MaterialTheme.colorScheme
    val haptic = LocalHapticFeedback.current
    val st by repo.state.collectAsStateWithLifecycle()
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            // one line, so the cover keeps its size from track to track; a long title runs through once
            Text(np.title ?: stringResource(R.string.now_nothing), style = MaterialTheme.typography.headlineSmall, maxLines = 1, modifier = Modifier.basicMarquee(iterations = 1, initialDelayMillis = 2000))
            val artistRef = if (np.spoken) null else np.track?.artists?.firstOrNull()?.takeIf { it.uri.isNotBlank() }
            Text(
                np.subtitle.orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(enabled = artistRef != null) { artistRef?.let { app.open(DetailRef("artist", it), Tab.Library) } }.padding(vertical = 2.dp),
            )
        }
        // like the current track; podcast episodes are starred in Pocket Casts instead
        val track = np.track
        if (track != null && track.uri.isNotBlank() && !np.isEpisode) {
            val liked = st.isFav(track)
            IconToggleButton(checked = liked, onCheckedChange = { haptic.performHapticFeedback(HapticFeedbackType.Confirm); repo.toggleFavorite(track) }) {
                AppIcon(if (liked) R.drawable.ic_heart_filled else R.drawable.ic_heart, if (liked) stringResource(R.string.action_unlike) else stringResource(R.string.action_like))
            }
        }
    }
    Row(Modifier.padding(top = 6.dp).heightIn(min = 20.dp), verticalAlignment = Alignment.CenterVertically) {
        if (np.hiRes) {
            AppIcon(R.drawable.ic_audio_lines, stringResource(R.string.now_hires), Modifier.size(18.dp), tint = HiResGold)
            Spacer(Modifier.width(6.dp))
        }
        Text(np.qualityParts.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = if (np.hiRes) HiResGold else c.onSurfaceVariant)
    }

    Spacer(Modifier.height(8.dp))
    var preview by remember { mutableStateOf<Float?>(null) }
    LineSlider(
        preview ?: np.elapsedSec.toFloat(), np.durationSec.toFloat().coerceAtLeast(1f), enabled = np.canSeek,
        onChange = { preview = it }, onDone = { preview?.let { repo.seek(it.toDouble()) }; preview = null },
    )
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(fmtTime((preview ?: np.elapsedSec.toFloat()).toDouble()), style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
        Spacer(Modifier.weight(1f))
        // podcasts and audiobooks: between the times, so the transport below stays the same for everything that plays
        if (np.spoken) {
            IconButton(onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.seekBy(-SKIP_SECONDS) }, enabled = np.canSkip) {
                AppIcon(R.drawable.ic_back_15, stringResource(R.string.action_back_15), Modifier.size(32.dp))
            }
            Spacer(Modifier.width(24.dp))
            IconButton(onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.seekBy(SKIP_SECONDS) }, enabled = np.canSkip) {
                AppIcon(R.drawable.ic_forward_15, stringResource(R.string.action_forward_15), Modifier.size(32.dp))
            }
            Spacer(Modifier.weight(1f))
        }
        Text(if (np.durationSec > 0) fmtTime(np.durationSec) else "--:--", style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
    }

    Spacer(Modifier.height(if (low) 0.dp else 12.dp))
    val enabled = np.player?.available == true
    val queue = np.queue
    // the three playing controls share the width, so they fit a narrow phone too
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        IconToggleButton(checked = queue?.shuffleEnabled == true, onCheckedChange = { repo.toggleShuffle() }, enabled = enabled && queue != null) {
            AppIcon(R.drawable.ic_shuffle, stringResource(R.string.action_shuffle))
        }
        FilledTonalIconButton(
            onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.previous() },
            enabled = enabled, shape = RoundedCornerShape(24.dp), modifier = Modifier.weight(1f).height(high),
        ) { AppIcon(R.drawable.ic_skip_back_filled, stringResource(R.string.action_previous), Modifier.size(28.dp)) }
        // expressive: the play button is round while paused and squarer while playing
        val corner by animateDpAsState(if (np.playing) 24.dp else high / 2, tween(180), label = "play")
        FilledIconButton(
            onClick = { haptic.performHapticFeedback(HapticFeedbackType.Confirm); repo.playPause() },
            enabled = enabled, shape = RoundedCornerShape(corner), modifier = Modifier.weight(1.5f).height(high),
        ) { AppIcon(if (np.playing) R.drawable.ic_pause_filled else R.drawable.ic_play_filled, if (np.playing) stringResource(R.string.action_pause) else stringResource(R.string.action_play), Modifier.size(32.dp)) }
        FilledTonalIconButton(
            onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.next() },
            enabled = enabled, shape = RoundedCornerShape(24.dp), modifier = Modifier.weight(1f).height(high),
        ) { AppIcon(R.drawable.ic_skip_forward_filled, stringResource(R.string.action_next), Modifier.size(28.dp)) }
        val repeat = queue?.repeatMode ?: "off"
        IconToggleButton(checked = repeat == "one" || repeat == "all", onCheckedChange = { repo.cycleRepeat() }, enabled = enabled && queue != null) {
            AppIcon(if (repeat == "one") R.drawable.ic_repeat_1 else R.drawable.ic_repeat, stringResource(when (repeat) { "one" -> R.string.repeat_one; "all" -> R.string.repeat_all; else -> R.string.repeat_off }))
        }
    }
}

/** The one slider of the app, from 0 to [end]: a slim line, so it does not compete with the buttons. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LineSlider(value: Float, end: Float, modifier: Modifier = Modifier, enabled: Boolean = true, onChange: (Float) -> Unit, onDone: () -> Unit) {
    val touch = remember { MutableInteractionSource() }
    val state = remember(end) { SliderState(0f, trackRange = 0f..end) }
    state.value = value.coerceIn(0f, end)
    Slider(
        state = state, modifier = modifier, enabled = enabled, interactionSource = touch, onValueChange = onChange, onValueChangeFinished = onDone,
        thumb = { SliderDefaults.Thumb(touch, enabled = enabled, thumbSize = DpSize(4.dp, 28.dp)) },
        track = { SliderDefaults.Track(it, Modifier.height(8.dp), enabled = enabled, drawStopIndicator = null, thumbTrackGapSize = 4.dp) },
    )
}

/** The player and the queue: the two things one reaches for with the thumb. */
@Composable
private fun PlayerAndQueue(np: NowPlaying, app: AppState, modifier: Modifier = Modifier) {
    val c = MaterialTheme.colorScheme
    Row(modifier.fillMaxWidth().padding(vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(onClick = { app.playOn = true }, shape = CircleShape, color = c.surfaceContainerHigh, modifier = Modifier.weight(1f).height(56.dp)) {
            Row(Modifier.padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                AppIcon(R.drawable.ic_speaker, null, tint = c.primary)
                Spacer(Modifier.width(12.dp))
                Text(np.player?.name ?: stringResource(R.string.now_choose_player), style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                AppIcon(R.drawable.ic_chevron_down, null, tint = c.onSurfaceVariant)
            }
        }
        Spacer(Modifier.width(8.dp))
        Surface(onClick = { app.queue = true }, shape = CircleShape, color = c.surfaceContainerHigh, enabled = np.queue != null, modifier = Modifier.size(56.dp)) {
            Box(contentAlignment = Alignment.Center) { AppIcon(R.drawable.ic_list_music, stringResource(R.string.queue)) }
        }
    }
}

// ---------- sheets ----------

/** Where to play, and the volume of the chosen player (or why it has none). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayOnSheet(repo: MaRepository, s: MaState, dismiss: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val current = s.selectedPlayer
    val source = s.selectedQueue
    val canMoveFrom = source != null && source.items > 0 && source.currentItem != null
    var confirm by remember { mutableStateOf<String?>(null) }
    // only players MA says can sync with this one, and that are reachable (same rule as MA's own UI)
    fun canJoin(p: Player) = p.playerId != s.selectedPlayerId && p.available && current?.canGroupWith?.contains(p.playerId) == true
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Text(stringResource(R.string.play_on), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp))
        LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(s.visiblePlayers, key = { it.playerId }) { p ->
                val selected = p.playerId == s.selectedPlayerId
                val q = p.activeSource?.let { s.queues[it] } ?: s.queues[p.playerId]
                val what = q?.currentItem?.mediaItem?.name ?: p.currentMedia?.title
                val state = when {
                    !p.available -> stringResource(R.string.player_unavailable)
                    p.powered == false -> stringResource(R.string.player_off)
                    p.playbackState == "playing" -> stringResource(R.string.player_playing) + (what?.let { " · $it" } ?: "")
                    p.playbackState == "paused" -> stringResource(R.string.player_paused) + (what?.let { " · $it" } ?: "")
                    else -> stringResource(R.string.player_idle)
                }
                // the volume belongs to the chosen player, so both share one block
                Column(Modifier.clip(RoundedCornerShape(24.dp)).background(if (selected) c.surfaceContainerHighest else c.surfaceContainer)) {
                    ListItem(
                        modifier = Modifier.clickable(enabled = p.available) { repo.selectPlayer(p.playerId); dismiss() }.semantics { this.selected = selected },
                        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                        leadingContent = { AppIcon(R.drawable.ic_speaker, null, tint = if (!p.available) c.outline else if (selected) c.primary else c.onSurfaceVariant) },
                        headlineContent = { Text(p.name, fontWeight = FontWeight.Medium, color = if (!p.available) c.outline else if (selected) c.primary else c.onSurface) },
                        supportingContent = { Text(state, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        trailingContent = if (selected) { { AppIcon(R.drawable.ic_check, null, tint = c.primary) } } else { {
                            val joined = current?.groupMembers?.contains(p.playerId) == true
                            // Group on the left, Move here / Replace always at the right edge, one button style
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (canJoin(p)) PlayOnButton(
                                    label = if (joined) stringResource(R.string.player_grouped) else stringResource(R.string.player_group), icon = if (joined) R.drawable.ic_check else R.drawable.ic_plus, on = joined,
                                    onClick = { repo.setMember(p.playerId, !joined) },
                                )
                                if (canMoveFrom && p.available && !joined) {
                                    // a player with its own music asks once before it is replaced
                                    val busy = p.playbackState == "playing" || p.playbackState == "paused"
                                    PlayOnButton(
                                        label = if (confirm == p.playerId) stringResource(R.string.player_replace_ask) else if (busy) stringResource(R.string.player_replace) else stringResource(R.string.player_move_here),
                                        icon = R.drawable.ic_arrow_right, on = confirm == p.playerId,
                                        onClick = {
                                            if (busy && confirm != p.playerId) confirm = p.playerId
                                            else { repo.transfer(p.playerId); dismiss() }
                                        },
                                    )
                                }
                            }
                        } },
                    )
                    if (selected) VolumeRow(repo, p)
                }
            }
        }
    }
}

/** Group and Move here share one compact outlined style; "on" (grouped, or asking to replace) is tonal. */
@Composable
private fun PlayOnButton(label: String, @DrawableRes icon: Int, on: Boolean, onClick: () -> Unit) {
    val pad = PaddingValues(start = 10.dp, end = 12.dp)
    val content: @Composable RowScope.() -> Unit = {
        AppIcon(icon, null, Modifier.size(16.dp))
        Spacer(Modifier.width(4.dp))
        Text(label, style = MaterialTheme.typography.labelLarge, maxLines = 1)
    }
    if (on) FilledTonalButton(onClick = onClick, contentPadding = pad, modifier = Modifier.heightIn(min = 36.dp), content = content)
    else OutlinedButton(onClick = onClick, contentPadding = pad, modifier = Modifier.heightIn(min = 36.dp), content = content)
}

@Composable
private fun VolumeRow(repo: MaRepository, player: Player) {
    val c = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (!player.canSetVolume) {
            Text(stringResource(R.string.volume_fixed, player.name), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(start = 12.dp, bottom = 8.dp))
            return@Row
        }
        val level = (if (player.isGroup) player.groupVolume else player.volumeLevel) ?: 0
        var pending by remember(level) { mutableStateOf<Float?>(null) }
        IconButton(onClick = { repo.setMuted(player.volumeMuted != true) }, enabled = player.has("volume_mute")) {
            AppIcon(if (player.volumeMuted == true) R.drawable.ic_volume_x else R.drawable.ic_volume_2, if (player.volumeMuted == true) stringResource(R.string.action_unmute) else stringResource(R.string.action_mute))
        }
        LineSlider(
            pending ?: level.toFloat(), 100f, Modifier.weight(1f),
            onChange = { pending = it; repo.setVolume(it.toInt()) }, onDone = { pending?.let { repo.setVolume(it.toInt()) } },
        )
        Text("${(pending ?: level.toFloat()).toInt()}", style = MaterialTheme.typography.labelLarge, modifier = Modifier.width(40.dp), textAlign = TextAlign.End)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QueueSheet(repo: MaRepository, s: MaState, app: AppState, dismiss: () -> Unit) {
    val queue = s.selectedQueue
    val curId = queue?.currentItem?.queueItemId
    val items = s.queueItems
    val curPos = items.indexOfFirst { it.queueItemId == curId }
    var confirmClear by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Row(Modifier.padding(start = 24.dp, end = 12.dp, top = 4.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.queue), style = MaterialTheme.typography.titleLarge)
                val left = if (curPos >= 0) items.drop(curPos + 1).sumOf { it.duration ?: 0 } else 0
                Text(pluralStringResource(R.plurals.queue_tracks, queue?.items ?: 0, queue?.items ?: 0) + (if (left > 0) " · " + stringResource(R.string.queue_left, fmtTime(left.toDouble())) else ""), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (confirmClear) {
                TextButton(onClick = { confirmClear = false }) { Text(stringResource(R.string.action_cancel)) }
                TextButton(onClick = { repo.clearQueue(); confirmClear = false }, colors = androidx.compose.material3.ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) { Text(stringResource(R.string.action_clear_all)) }
            } else IconButton(onClick = { confirmClear = true }, enabled = (queue?.items ?: 0) > 0) { AppIcon(R.drawable.ic_trash_2, stringResource(R.string.queue_clear)) }
        }
        if (queue != null) {
            // MA refuses autoplay while repeat is on
            val blocked = !queue.keepGoing && queue.repeatMode != "off"
            ListItem(
                headlineContent = { Text(stringResource(R.string.queue_keep_going)) },
                supportingContent = { Text(if (blocked) stringResource(R.string.queue_repeat_first) else stringResource(R.string.queue_keep_going_text)) },
                leadingContent = { AppIcon(R.drawable.ic_infinity, null) },
                trailingContent = { Switch(checked = queue.keepGoing, onCheckedChange = { repo.toggleKeepGoing() }, enabled = !blocked) },
                colors = ListItemDefaults.colors(containerColor = Color.Transparent),
            )
        }
        // opens at what plays, with the track before it as the way back up
        val list = rememberLazyListState((curPos - 1).coerceAtLeast(0))
        LazyColumn(Modifier.fillMaxWidth(), state = list, contentPadding = PaddingValues(start = 8.dp, end = 8.dp, bottom = 16.dp)) {
            itemsIndexed(items, key = { _, it -> it.queueItemId }) { pos, qi ->
                val isCur = qi.queueItemId == curId
                val upcoming = pos > curPos
                val t = qi.mediaItem
                val art = img(repo.ma, qi.image ?: t?.bestImage(), 160)
                val actions = {
                    app.sheet = ActionSheet(
                        t?.name ?: qi.name, t?.artistLine(), art,
                        buildList {
                            add(Action(R.string.action_play_now, R.drawable.ic_play_filled) { repo.playIndex(qi.queueItemId) })
                            if (upcoming) {
                                add(Action(R.string.action_play_next, R.drawable.ic_list_plus) { repo.moveInQueue(qi.queueItemId, 0) })
                                if (pos > curPos + 1) add(Action(R.string.action_move_up, R.drawable.ic_arrow_up) { repo.moveInQueue(qi.queueItemId, -1) })
                                if (pos < items.lastIndex) add(Action(R.string.action_move_down, R.drawable.ic_arrow_down) { repo.moveInQueue(qi.queueItemId, 1) })
                            }
                            if (!isCur) add(Action(R.string.action_remove_from_queue, R.drawable.ic_x) { repo.removeFromQueue(qi.queueItemId) })
                        },
                    )
                }
                TrackListItem(
                    title = t?.name ?: qi.name, supporting = t?.artistLine().orEmpty(), trailing = fmtTime(qi.duration?.toDouble()),
                    artUrl = art, current = isCur, dimmed = pos < curPos,
                    onClick = { repo.playIndex(qi.queueItemId) }, onMore = actions,
                )
            }
        }
    }
}
