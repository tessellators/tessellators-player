package io.github.tessellators.player.playback

import android.app.PendingIntent
import android.content.Intent
import android.os.Looper
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.CommandButton
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import io.github.tessellators.player.PlayerApp
import io.github.tessellators.player.R
import io.github.tessellators.player.ui.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/**
 * Hosts the media session. Media3 turns it into the media notification, the lock screen and
 * Quick Settings player, and routes Bluetooth/headset buttons and the volume buttons to it.
 */
@UnstableApi
class PlaybackService : MediaSessionService() {
    private var session: MediaSession? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onCreate() {
        super.onCreate()
        val repo = (application as PlayerApp).repo
        val player = MaRemotePlayer(Looper.getMainLooper(), repo, resources)
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        session = MediaSession.Builder(this, player).setSessionActivity(open).setCallback(TrustedOnly()).build()
        scope.launch { repo.state.collectLatest { player.update(it) } }
        scope.launch {
            repo.state.map { repo.nowPlaying(it).canSkip }.distinctUntilChanged().collectLatest { spoken ->
                session?.setMediaButtonPreferences(if (spoken) spokenButtons() else emptyList())
            }
        }
        // keep the extrapolated position honest while something plays; paused, there is nothing to refresh
        scope.launch {
            repo.state.map { repo.nowPlaying(it).playing }.distinctUntilChanged().collectLatest { playing ->
                while (playing) {
                    delay(5_000)
                    player.update(repo.state.value)
                }
            }
        }
    }

    /** For a podcast or an audiobook, 15 s back and forward sit next to play; previous and next move to the outer places. Music keeps Android's own buttons. */
    private fun spokenButtons() = listOf(
        button(CommandButton.ICON_SKIP_BACK_15, Player.COMMAND_SEEK_BACK, R.string.action_back_15).setSlots(CommandButton.SLOT_BACK).build(),
        button(CommandButton.ICON_SKIP_FORWARD_15, Player.COMMAND_SEEK_FORWARD, R.string.action_forward_15).setSlots(CommandButton.SLOT_FORWARD).build(),
        button(CommandButton.ICON_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS, R.string.action_previous).setSlots(CommandButton.SLOT_BACK_SECONDARY, CommandButton.SLOT_OVERFLOW).build(),
        button(CommandButton.ICON_NEXT, Player.COMMAND_SEEK_TO_NEXT, R.string.action_next).setSlots(CommandButton.SLOT_FORWARD_SECONDARY, CommandButton.SLOT_OVERFLOW).build(),
    )

    private fun button(icon: Int, command: Int, name: Int): CommandButton.Builder =
        CommandButton.Builder(icon).setPlayerCommand(command).setDisplayName(getString(name))

    /**
     * Only this app (its notification and screens), the system (lock screen, Quick Settings, Bluetooth) and apps
     * the user granted notification access may read now playing or control the player.
     * Any other installed app is turned away.
     */
    private inner class TrustedOnly : MediaSession.Callback {
        override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult =
            if (controller.isTrusted) super.onConnect(session, controller)
            else MediaSession.ConnectionResult.reject()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Swiping the app away keeps the controls only while the MA player is playing.
        val p = session?.player
        if (p == null || !p.playWhenReady) stopSelf()
    }

    override fun onDestroy() {
        scope.cancel()
        session?.run {
            player.release()
            release()
        }
        session = null
        super.onDestroy()
    }
}
