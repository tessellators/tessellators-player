package io.github.tessellators.player.ma

import java.text.Normalizer

/**
 * Search ranking, same rules and weights as the desktop app (`ma/rank.ts`). Music Assistant
 * merges library and providers round robin and only lifts exact full-name matches, so this
 * re-ranks each list: every typed word should start a word of the name, artist or album, in any
 * order. MA's own order stays the tie breaker, so a provider's popularity still counts.
 */
object SearchRank {
    private val demote = Regex("\\b(karaoke|tribute|made famous|in the style of|originally performed|cover version|backing track)\\b")
    private val marks = Regex("\\p{M}+")
    private val split = Regex("[^\\p{L}\\p{N}]+")

    fun fold(s: String): String = marks.replace(Normalizer.normalize(s, Normalizer.Form.NFD), "").lowercase()

    fun words(s: String): List<String> = fold(s).split(split).filter { it.isNotEmpty() }

    fun score(item: MediaItem, query: String): Double {
        val q = fold(query).trim()
        val qw = words(query)
        if (qw.isEmpty()) return 0.0
        val name = fold(item.name)
        val nameWords = words(item.name)
        val artists = item.artists.joinToString(" ") { it.name }
        val other = words("$artists ${(item.authors + item.narrators).joinToString(" ")} ${item.album?.name ?: ""} ${item.publisher ?: ""}")
        val all = nameWords + other
        val hits = qw.count { w -> all.any { it.startsWith(w) } }
        var s = hits * 100.0 / qw.size
        if (qw.all { w -> nameWords.any { it.startsWith(w) } }) s += 30
        if (name == q) s += 60 else if (name.startsWith(q)) s += 35
        if (item.provider == "library") s += 8
        if (item.favorite) s += 6
        val text = "$name ${fold(item.album?.name ?: "")} ${fold(artists)}"
        if (demote.containsMatchIn(text) && !demote.containsMatchIn(q)) s -= 60
        return s
    }

    /** Best first; equal scores keep MA's order. */
    fun rank(list: List<MediaItem>, query: String): List<MediaItem> =
        list.withIndex().sortedWith(compareByDescending<IndexedValue<MediaItem>> { score(it.value, query) }.thenBy { it.index }).map { it.value }

    fun rankResults(r: SearchResults, query: String) = r.copy(
        artists = rank(r.artists, query),
        albums = rank(r.albums, query),
        tracks = rank(r.tracks, query),
        playlists = rank(r.playlists, query),
        podcasts = rank(r.podcasts, query),
        audiobooks = rank(r.audiobooks, query),
    )

    /** The best few across types, with a slight lean to artist, then track, album, playlist.
     *  Each type offers its two best, the second a little lower, so one type rarely fills all places. */
    fun top(r: SearchResults?, query: String, n: Int = 3): List<MediaItem> {
        if (r == null) return emptyList()
        return listOf(r.artists to 4, r.tracks to 3, r.albums to 2, r.playlists to 1, r.podcasts to 0, r.audiobooks to 0)
            .flatMap { (list, bonus) -> list.take(2).mapIndexed { i, it -> it to score(it, query) + bonus - i * 12 } }
            .sortedByDescending { it.second }
            .take(n)
            .map { it.first }
    }
}
