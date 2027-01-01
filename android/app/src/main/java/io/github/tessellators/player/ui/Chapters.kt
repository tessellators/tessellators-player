package io.github.tessellators.player.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.Chapter
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.MediaItem
import io.github.tessellators.player.ma.chapters
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive

@Composable
fun chapterName(c: Chapter, index: Int): String = c.name.ifBlank { stringResource(R.string.chapter, index + 1) }

/** The chapters of the book that plays. Older servers leave them out of the queue, so they are looked up once. */
@Composable
fun rememberChapters(repo: MaRepository, status: MaClient.Status, book: MediaItem?): List<Chapter> {
    val sent = book?.chapters().orEmpty()
    var found by remember(book?.uri) { mutableStateOf<List<Chapter>?>(null) }
    LaunchedEffect(book?.uri, status, sent.isEmpty()) {
        if (book == null || sent.isNotEmpty() || found != null || status != MaClient.Status.Connected) return@LaunchedEffect
        try {
            found = repo.book(book).chapters()
        } catch (_: Exception) {
            // the player works without them
            currentCoroutineContext().ensureActive()
        }
    }
    return sent.ifEmpty { found.orEmpty() }
}

/** Where the book is, in seconds, while it is the one that plays; null otherwise. */
@Composable
fun bookPosition(repo: MaRepository, s: MaState, book: MediaItem): Double? {
    val np = repo.nowPlaying(s)
    val on = np.isBook && np.track?.uri == book.uri
    var at by remember(book.uri) { mutableDoubleStateOf(np.elapsedSec) }
    LaunchedEffect(s.queues, s.selectedPlayerId, on, np.playing) {
        if (!on) return@LaunchedEffect
        at = repo.nowPlaying().elapsedSec
        while (np.playing) {
            delay(1000)
            at = repo.nowPlaying().elapsedSec
        }
    }
    return if (on) at else null
}
