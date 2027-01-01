package io.github.tessellators.player.playback

import android.content.res.Resources
import android.net.Uri
import android.os.Looper
import androidx.media3.common.DeviceInfo
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.SimpleBasePlayer
import androidx.media3.common.util.UnstableApi
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.NowPlaying
import io.github.tessellators.player.ma.SKIP_SECONDS

/**
 * A Media3 player that plays nothing itself: it mirrors the selected Music Assistant player.
 * Android's media notification, lock screen, Quick Settings player, Bluetooth and headset
 * buttons drive it, and every command is forwarded to Music Assistant. Volume is reported
 * as remote, so the phone's volume buttons change the MA player's volume when it has one.
 *
 * The playlist is a three-item window (previous, current, next) so that "next" and
 * "previous" are always offered; jumping to either one is sent to MA as next/previous.
 */
@UnstableApi
class MaRemotePlayer(looper: Looper, private val repo: MaRepository, private val res: Resources) : SimpleBasePlayer(looper) {

    private var snapshot: MaState = repo.state.value

    fun update(s: MaState) {
        snapshot = s
        invalidateState()
    }

    override fun getState(): State {
        val np = repo.nowPlaying(snapshot)
        val player = np.player
        val hasMedia = np.title != null
        val canVolume = player?.canSetVolume == true

        val commands = Player.Commands.Builder()
            .addAll(
                COMMAND_GET_CURRENT_MEDIA_ITEM, COMMAND_GET_METADATA, COMMAND_GET_TIMELINE,
                COMMAND_GET_DEVICE_VOLUME, COMMAND_RELEASE,
            )
        if (player?.available == true) {
            commands.addAll(
                COMMAND_PLAY_PAUSE, COMMAND_SEEK_TO_NEXT, COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
                COMMAND_SEEK_TO_PREVIOUS, COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM, COMMAND_SEEK_TO_MEDIA_ITEM,
            )
            if (np.canSeek) commands.add(COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
            if (np.canSkip) commands.addAll(COMMAND_SEEK_BACK, COMMAND_SEEK_FORWARD)
            if (canVolume) commands.addAll(COMMAND_SET_DEVICE_VOLUME_WITH_FLAGS, COMMAND_ADJUST_DEVICE_VOLUME_WITH_FLAGS)
            if (np.queue != null) commands.addAll(COMMAND_SET_SHUFFLE_MODE, COMMAND_SET_REPEAT_MODE)
        }

        val builder = State.Builder()
            .setAvailableCommands(commands.build())
            .setSeekBackIncrementMs(SKIP_SECONDS * 1000L)
            .setSeekForwardIncrementMs(SKIP_SECONDS * 1000L)
            .setDeviceInfo(
                DeviceInfo.Builder(DeviceInfo.PLAYBACK_TYPE_REMOTE)
                    .setMinVolume(0)
                    .setMaxVolume(if (canVolume) 100 else 0) // 0 = fixed volume (bit-perfect players)
                    .build()
            )
            .setDeviceVolume(((if (player?.isGroup == true) player.groupVolume else player?.volumeLevel) ?: 0).coerceIn(0, 100))
            .setIsDeviceMuted(player?.volumeMuted == true)
            .setShuffleModeEnabled(np.queue?.shuffleEnabled == true)
            .setRepeatMode(
                when (np.queue?.repeatMode) {
                    "one" -> REPEAT_MODE_ONE
                    "all" -> REPEAT_MODE_ALL
                    else -> REPEAT_MODE_OFF
                }
            )

        if (!hasMedia) {
            return builder.setPlaybackState(STATE_IDLE).setPlayWhenReady(false, PLAY_WHEN_READY_CHANGE_REASON_REMOTE).build()
        }

        val current = MediaItemData.Builder("current:${np.item?.queueItemId ?: np.title}")
            .setMediaItem(MediaItem.Builder().setMediaId(np.track?.uri ?: np.title ?: "current").setMediaMetadata(metadata(np)).build())
            .setDurationUs(if (np.durationSec > 0) (np.durationSec * 1_000_000).toLong() else androidx.media3.common.C.TIME_UNSET)
            .setIsSeekable(np.canSeek)
            .build()
        val next = np.queue?.nextItem
        val window = listOf(
            placeholder("previous", res.getString(R.string.action_previous)),
            current,
            placeholder("next:${next?.queueItemId ?: ""}", next?.mediaItem?.name ?: next?.name ?: res.getString(R.string.action_next)),
        )
        return builder
            .setPlaylist(window)
            .setCurrentMediaItemIndex(1)
            .setContentPositionMs(PositionSupplier.getExtrapolating((np.elapsedSec * 1000).toLong(), if (np.playing) 1f else 0f))
            .setPlaybackState(STATE_READY)
            .setPlayWhenReady(np.playing, PLAY_WHEN_READY_CHANGE_REASON_REMOTE)
            .build()
    }

    private fun placeholder(uid: String, title: String) = MediaItemData.Builder(uid)
        .setMediaItem(MediaItem.Builder().setMediaId(uid).setMediaMetadata(MediaMetadata.Builder().setTitle(title).build()).build())
        .build()

    private fun metadata(np: NowPlaying): MediaMetadata = MediaMetadata.Builder()
        .setTitle(np.title)
        .setArtist(np.subtitle)
        .setAlbumTitle(np.album?.name)
        // the quality line shows in the expanded notification and on Android Auto
        .setSubtitle(np.subtitle)
        .setDescription(np.qualityParts.joinToString(" · ").ifBlank { null })
        .setArtworkUri(np.imageUrl?.let(Uri::parse))
        .setIsPlayable(true)
        .setIsBrowsable(false)
        .setMediaType(if (np.isEpisode) MediaMetadata.MEDIA_TYPE_PODCAST_EPISODE else if (np.isBook) MediaMetadata.MEDIA_TYPE_AUDIO_BOOK else MediaMetadata.MEDIA_TYPE_MUSIC)
        .build()

    private val done: ListenableFuture<*> get() = Futures.immediateVoidFuture()

    override fun handleSetPlayWhenReady(playWhenReady: Boolean): ListenableFuture<*> {
        if (playWhenReady) repo.play() else repo.pause()
        return done
    }

    override fun handleSeek(mediaItemIndex: Int, positionMs: Long, seekCommand: Int): ListenableFuture<*> {
        when {
            seekCommand == COMMAND_SEEK_BACK -> repo.seekBy(-SKIP_SECONDS)
            seekCommand == COMMAND_SEEK_FORWARD -> repo.seekBy(SKIP_SECONDS)
            mediaItemIndex > 1 || seekCommand == COMMAND_SEEK_TO_NEXT || seekCommand == COMMAND_SEEK_TO_NEXT_MEDIA_ITEM -> repo.next()
            mediaItemIndex < 1 || seekCommand == COMMAND_SEEK_TO_PREVIOUS || seekCommand == COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> repo.previous()
            else -> repo.seek(positionMs / 1000.0)
        }
        return done
    }

    override fun handleSetDeviceVolume(deviceVolume: Int, flags: Int): ListenableFuture<*> {
        repo.setVolume(deviceVolume)
        return done
    }

    override fun handleIncreaseDeviceVolume(flags: Int): ListenableFuture<*> {
        repo.setVolume(state.deviceVolume + 2)
        return done
    }

    override fun handleDecreaseDeviceVolume(flags: Int): ListenableFuture<*> {
        repo.setVolume(state.deviceVolume - 2)
        return done
    }

    override fun handleSetDeviceMuted(muted: Boolean, flags: Int): ListenableFuture<*> {
        repo.setMuted(muted)
        return done
    }

    override fun handleSetShuffleModeEnabled(shuffleModeEnabled: Boolean): ListenableFuture<*> {
        if (shuffleModeEnabled != (snapshot.selectedQueue?.shuffleEnabled == true)) repo.toggleShuffle()
        return done
    }

    override fun handleSetRepeatMode(repeatMode: Int): ListenableFuture<*> {
        repo.setRepeat(maRepeatMode(repeatMode))
        return done
    }

    override fun handleRelease(): ListenableFuture<*> = done
}

/** Media3's repeat mode in Music Assistant's words. */
internal fun maRepeatMode(mode: Int): String = when (mode) {
    Player.REPEAT_MODE_ONE -> "one"
    Player.REPEAT_MODE_ALL -> "all"
    else -> "off"
}
