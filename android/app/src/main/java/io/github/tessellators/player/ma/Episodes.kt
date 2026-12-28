package io.github.tessellators.player.ma

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneOffset

/** Release date in ms, null when the server knows none. */
fun MediaItem.releaseTime(): Long? {
    val raw = metadata?.releaseDate ?: return null
    return runCatching { OffsetDateTime.parse(raw).toInstant() }
        .recoverCatching { LocalDateTime.parse(raw).toInstant(ZoneOffset.UTC) }
        .recoverCatching { LocalDate.parse(raw).atStartOfDay().toInstant(ZoneOffset.UTC) }
        .getOrNull()?.toEpochMilli()
}

/** By release date; episodes without one come last, in MA's order. */
fun sortEpisodes(list: List<MediaItem>, oldestFirst: Boolean): List<MediaItem> {
    val (dated, rest) = list.map { it to it.releaseTime() }.partition { it.second != null }
    val sorted = if (oldestFirst) dated.sortedBy { it.second } else dated.sortedByDescending { it.second }
    return (sorted + rest).map { it.first }
}

/** Items whose name contains every typed word, in the order they came. */
fun filterByName(list: List<MediaItem>, query: String): List<MediaItem> {
    val words = SearchRank.words(query)
    return if (words.isEmpty()) list else list.filter { item -> SearchRank.fold(item.name).let { name -> words.all { it in name } } }
}
