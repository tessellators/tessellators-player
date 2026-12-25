package io.github.tessellators.player.ma

import androidx.annotation.StringRes
import io.github.tessellators.player.R
import kotlinx.coroutines.TimeoutCancellationException

/**
 * An error in plain words: what happened and what to do. Never a code or the server's raw text.
 * Codes: `music_assistant_models/errors.py`. Desktop has the same texts in `ma/errors.ts`.
 */
@StringRes
fun errorText(e: Throwable): Int = when (e) {
    is NotConnected -> R.string.error_not_connected
    is TimeoutCancellationException -> R.string.error_timeout
    else -> when ((e as? MaClient.MaException)?.code) {
        1 -> R.string.error_service_unavailable
        2 -> R.string.error_not_found
        6, 18 -> R.string.error_service_refused
        7, 13 -> R.string.error_not_playable
        8 -> R.string.error_queue_empty
        9, 19 -> R.string.error_not_possible
        10 -> R.string.error_player_unavailable
        11 -> R.string.error_player_command
        20, 21, 23 -> R.string.error_token
        22 -> R.string.error_not_allowed
        16, 17, 24, 25 -> R.string.error_busy
        else -> R.string.error_other
    }
}

/** A command that could not be sent, or whose connection went away before the answer. */
class NotConnected(message: String) : IllegalStateException(message)
