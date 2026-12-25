package io.github.tessellators.player.ma

import kotlinx.coroutines.TimeoutCancellationException

/**
 * An error in plain words: what happened and what to do. Never a code or the server's raw text.
 * Codes: `music_assistant_models/errors.py`. Desktop has the same texts in `ma/errors.ts`.
 */
fun errorText(e: Throwable): String = when (e) {
    is NotConnected -> "Not connected to Music Assistant. The app reconnects by itself. Try again in a moment."
    is TimeoutCancellationException -> "Music Assistant took too long to answer. Try again."
    else -> when ((e as? MaClient.MaException)?.code) {
        1 -> "This music service isn't available right now. Try again later."
        2 -> "Music Assistant can't find this any more. Search for it again."
        6, 18 -> "The music service refused access. Check its sign-in in Music Assistant."
        7, 13 -> "This can't be played. Try another version of it."
        8 -> "The queue is empty. Add some music first."
        9, 19 -> "That isn't possible here. Try another player or music service."
        10 -> "This player isn't available. Turn it on or pick another one."
        11 -> "The player didn't follow. Check that it is on, then try again."
        20, 21, 23 -> "Music Assistant no longer accepts the token. Enter a new one in Settings."
        22 -> "Your Music Assistant user isn't allowed to do this. Ask whoever runs the server."
        16, 17, 24, 25 -> "Busy right now. Try again in a moment."
        else -> "That didn't work. Try again. If it keeps happening, Music Assistant's log says why."
    }
}

/** A command that could not be sent, or whose connection went away before the answer. */
class NotConnected(message: String) : IllegalStateException(message)
