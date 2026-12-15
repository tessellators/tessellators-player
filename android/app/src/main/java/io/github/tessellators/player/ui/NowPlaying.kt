package io.github.tessellators.player.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.HighQuality
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlaylistPlay
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Speaker
import androidx.compose.material.icons.rounded.VolumeOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.NowPlaying
import io.github.tessellators.player.ma.Player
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
 * speaker it plays on and the queue. Volume belongs to the speaker, so it lives in the speaker
 * sheet (and on the phone's volume buttons), not here.
 */
@Composable
fun NowPlayingScreen(repo: MaRepository, np: NowPlaying, app: AppState) {
    val c = MaterialTheme.colorScheme
    val haptic = LocalHapticFeedback.current
    Box(Modifier.fillMaxSize()) {
        Backdrop(np.imageUrl)
        Column(Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = 24.dp)) {
            // context: the album, playlist or show this comes from
            val context = np.album
            Column(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(16.dp))
                    .clickable(enabled = context?.uri?.isNotBlank() == true) {
                        context?.let { app.open(DetailRef(if (np.isEpisode) "podcast" else "album", it), Tab.Library) }
                    }
                    .padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                if (context != null) {
                    Text(if (np.isEpisode) "PLAYING FROM SHOW" else "PLAYING FROM ALBUM", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
                    Text(context.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                }
            }

            if (np.player == null) {
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    EmptyState("No speaker chosen", "Pick where to play below.")
                }
            } else {
                Spacer(Modifier.weight(0.4f))
                val scale by animateFloatAsState(if (np.playing) 1f else 0.92f, label = "cover")
                Artwork(np.imageUrl, Modifier.fillMaxWidth().aspectRatio(1f).scale(scale), RoundedCornerShape(28.dp))
                Spacer(Modifier.weight(0.5f))

                Text(np.title ?: "Nothing playing", style = MaterialTheme.typography.headlineSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                val artistRef = if (np.isEpisode) null else np.track?.artists?.firstOrNull()?.takeIf { it.uri.isNotBlank() }
                Text(
                    np.subtitle.orEmpty(), style = MaterialTheme.typography.titleMedium, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 2.dp).clickable(enabled = artistRef != null) { artistRef?.let { app.open(DetailRef("artist", it), Tab.Library) } },
                )
                if (np.qualityParts.isNotEmpty()) {
                    Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (np.hiRes) {
                            Icon(Icons.Rounded.HighQuality, "Hi-Res", Modifier.size(18.dp), tint = HiResGold)
                            Spacer(Modifier.width(6.dp))
                        }
                        Text(np.qualityParts.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = if (np.hiRes) HiResGold else c.onSurfaceVariant)
                    }
                }

                Spacer(Modifier.height(16.dp))
                var preview by remember { mutableStateOf<Float?>(null) }
                Slider(
                    value = preview ?: np.elapsedSec.toFloat().coerceIn(0f, np.durationSec.toFloat().coerceAtLeast(0f)),
                    onValueChange = { preview = it },
                    onValueChangeFinished = { preview?.let { repo.seek(it.toDouble()) }; preview = null },
                    valueRange = 0f..np.durationSec.toFloat().coerceAtLeast(1f),
                    enabled = np.canSeek,
                )
                Row(Modifier.fillMaxWidth()) {
                    Text(fmtTime((preview ?: np.elapsedSec.toFloat()).toDouble()), style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
                    Spacer(Modifier.weight(1f))
                    Text(if (np.durationSec > 0) fmtTime(np.durationSec) else "--:--", style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
                }

                Spacer(Modifier.height(12.dp))
                val enabled = np.player.available
                val queue = np.queue
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    IconToggleButton(checked = queue?.shuffleEnabled == true, onCheckedChange = { repo.toggleShuffle() }, enabled = enabled && queue != null) {
                        Icon(Icons.Rounded.Shuffle, "Shuffle")
                    }
                    FilledTonalIconButton(
                        onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.previous() },
                        enabled = enabled, modifier = Modifier.size(width = 64.dp, height = 56.dp),
                    ) { Icon(Icons.Rounded.SkipPrevious, "Previous", Modifier.size(28.dp)) }
                    // expressive: the play button is round while paused and squarer while playing
                    val corner by animateIntAsState(if (np.playing) 30 else 50, label = "playShape")
                    val width by animateDpAsState(if (np.playing) 104.dp else 88.dp, label = "playWidth")
                    FilledIconButton(
                        onClick = { haptic.performHapticFeedback(HapticFeedbackType.Confirm); repo.playPause() },
                        enabled = enabled, shape = RoundedCornerShape(corner),
                        modifier = Modifier.size(width = width, height = 80.dp),
                    ) { Icon(if (np.playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, if (np.playing) "Pause" else "Play", Modifier.size(36.dp)) }
                    FilledTonalIconButton(
                        onClick = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick); repo.next() },
                        enabled = enabled, modifier = Modifier.size(width = 64.dp, height = 56.dp),
                    ) { Icon(Icons.Rounded.SkipNext, "Next", Modifier.size(28.dp)) }
                    val repeat = queue?.repeatMode ?: "off"
                    IconToggleButton(checked = repeat == "one" || repeat == "all", onCheckedChange = { repo.cycleRepeat() }, enabled = enabled && queue != null) {
                        Icon(if (repeat == "one") Icons.Rounded.RepeatOne else Icons.Rounded.Repeat, "Repeat $repeat")
                    }
                }
                Spacer(Modifier.weight(0.3f))
            }

            // the speaker and the queue: the two things one reaches for with the thumb
            Row(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    onClick = { app.playOn = true }, shape = RoundedCornerShape(50), color = c.surfaceContainerHigh,
                    modifier = Modifier.weight(1f).height(56.dp),
                ) {
                    Row(Modifier.padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Speaker, null, tint = c.primary)
                        Spacer(Modifier.width(12.dp))
                        Text(np.player?.name ?: "Choose a speaker", style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        Icon(Icons.Rounded.ExpandMore, null, tint = c.onSurfaceVariant)
                    }
                }
                Spacer(Modifier.width(12.dp))
                FilledTonalIconButton(onClick = { app.queue = true }, modifier = Modifier.size(56.dp), enabled = np.queue != null) {
                    Icon(Icons.AutoMirrored.Rounded.QueueMusic, "Queue")
                }
            }
        }
    }
}

// ---------- sheets ----------

/** Where to play, and the volume of the chosen speaker (or why it has none). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayOnSheet(repo: MaRepository, s: MaState, dismiss: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val current = s.selectedPlayer
    val source = s.selectedQueue
    val canMoveFrom = source != null && source.items > 0 && source.currentItem != null
    var confirm by remember { mutableStateOf<String?>(null) }
    // only players MA says can sync with this one, and that are reachable
    val groupable = s.visiblePlayers.filter { it.playerId != s.selectedPlayerId && it.available && current?.canGroupWith?.contains(it.playerId) == true }
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Text("Play on", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp))
        LazyColumn(Modifier.padding(bottom = 16.dp)) {
            items(s.visiblePlayers, key = { it.playerId }) { p ->
                val selected = p.playerId == s.selectedPlayerId
                val q = p.activeSource?.let { s.queues[it] } ?: s.queues[p.playerId]
                val what = q?.currentItem?.mediaItem?.name ?: p.currentMedia?.title
                val state = when {
                    !p.available -> "Unavailable"
                    p.powered == false -> "Off"
                    p.playbackState == "playing" -> "Playing" + (what?.let { " · $it" } ?: "")
                    p.playbackState == "paused" -> "Paused" + (what?.let { " · $it" } ?: "")
                    else -> "Idle"
                }
                ListItem(
                    modifier = Modifier.clickable(enabled = p.available) { repo.selectPlayer(p.playerId); dismiss() },
                    colors = ListItemDefaults.colors(containerColor = if (selected) c.secondaryContainer else Color.Transparent),
                    leadingContent = { Icon(Icons.Rounded.Speaker, null, tint = if (p.available) (if (selected) c.onSecondaryContainer else c.onSurfaceVariant) else c.outline) },
                    headlineContent = { Text(p.name, color = if (p.available) Color.Unspecified else c.outline) },
                    supportingContent = { Text(state, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    trailingContent = when {
                        selected -> { { Icon(Icons.Rounded.Check, "Selected") } }
                        canMoveFrom && p.available && current?.groupMembers?.contains(p.playerId) != true -> { {
                            // a player with its own music asks once before it is replaced
                            val busy = p.playbackState == "playing" || p.playbackState == "paused"
                            TextButton(onClick = {
                                if (busy && confirm != p.playerId) confirm = p.playerId
                                else { repo.transfer(p.playerId); dismiss() }
                            }) { Text(if (confirm == p.playerId) "Replace?" else if (busy) "Replace" else "Move here") }
                        } }
                        else -> null
                    },
                )
                // the volume belongs to the chosen speaker, so it sits right under it
                if (selected) VolumeRow(repo, p)
            }
            if (groupable.isNotEmpty()) item(key = "also") {
                Text("Also play on", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(start = 24.dp, end = 24.dp, top = 16.dp, bottom = 4.dp))
                groupable.forEach { p ->
                    val on = current?.groupMembers?.contains(p.playerId) == true
                    ListItem(
                        modifier = Modifier.clickable { repo.setMember(p.playerId, !on) },
                        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                        leadingContent = { Checkbox(checked = on, onCheckedChange = null) },
                        headlineContent = { Text(p.name) },
                    )
                }
                Text("Sync between different speaker types can drift; that's down to the speakers.", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 24.dp, vertical = 4.dp))
            }
        }
    }
}

@Composable
private fun VolumeRow(repo: MaRepository, player: Player) {
    val c = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        if (!player.canSetVolume) {
            Text("${player.name} has a fixed volume (bit-perfect output).", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(horizontal = 8.dp, vertical = 12.dp))
            return@Row
        }
        val level = (if (player.isGroup) player.groupVolume else player.volumeLevel) ?: 0
        var pending by remember(level) { mutableStateOf<Float?>(null) }
        IconButton(onClick = { repo.setMuted(player.volumeMuted != true) }, enabled = player.has("volume_mute")) {
            Icon(if (player.volumeMuted == true) Icons.Rounded.VolumeOff else Icons.Rounded.VolumeUp, if (player.volumeMuted == true) "Unmute" else "Mute")
        }
        Slider(
            value = pending ?: level.toFloat(), valueRange = 0f..100f, modifier = Modifier.weight(1f),
            onValueChange = { pending = it; repo.setVolume(it.toInt()) },
            onValueChangeFinished = { pending?.let { repo.setVolume(it.toInt()) } },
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
                Text("Queue", style = MaterialTheme.typography.titleLarge)
                val left = if (curPos >= 0) items.drop(curPos + 1).sumOf { it.duration ?: 0 } else 0
                Text("${queue?.items ?: 0} tracks" + (if (left > 0) " · ${fmtTime(left.toDouble())} left" else ""), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (confirmClear) {
                TextButton(onClick = { confirmClear = false }) { Text("Cancel") }
                TextButton(onClick = { repo.clearQueue(); confirmClear = false }, colors = androidx.compose.material3.ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) { Text("Clear all") }
            } else IconButton(onClick = { confirmClear = true }, enabled = (queue?.items ?: 0) > 0) { Icon(Icons.Rounded.DeleteSweep, "Clear queue") }
        }
        LazyColumn(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
            items(items, key = { it.queueItemId }) { qi ->
                val pos = items.indexOf(qi)
                val isCur = qi.queueItemId == curId
                val upcoming = pos > curPos
                val t = qi.mediaItem
                val art = img(repo.ma, qi.image ?: t?.bestImage(), 160)
                val actions = {
                    app.sheet = ActionSheet(
                        t?.name ?: qi.name, t?.artistLine(), art,
                        buildList {
                            add(Action("Play now", Icons.Rounded.PlayArrow) { repo.playIndex(qi.queueItemId) })
                            if (upcoming) {
                                add(Action("Play next", Icons.Rounded.PlaylistPlay) { repo.moveInQueue(qi.queueItemId, 0) })
                                if (pos > curPos + 1) add(Action("Move up", Icons.Rounded.ArrowUpward) { repo.moveInQueue(qi.queueItemId, -1) })
                                if (pos < items.lastIndex) add(Action("Move down", Icons.Rounded.ArrowDownward) { repo.moveInQueue(qi.queueItemId, 1) })
                            }
                            if (!isCur) add(Action("Remove from queue", Icons.Rounded.Close) { repo.removeFromQueue(qi.queueItemId) })
                        },
                    )
                }
                TrackListItem(
                    title = t?.name ?: qi.name, supporting = t?.artistLine().orEmpty(), trailing = fmtTime(qi.duration?.toDouble()),
                    artUrl = art, current = isCur,
                    onClick = { repo.playIndex(qi.queueItemId) }, onMore = actions,
                )
            }
        }
    }
}
