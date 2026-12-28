package io.github.tessellators.player.ma

import org.junit.Assert.assertEquals
import org.junit.Test

class EpisodesTest {
    private fun ep(name: String, date: String? = null) = MediaItem(name = name, metadata = Metadata(releaseDate = date))
    private fun names(l: List<MediaItem>) = l.joinToString("|") { it.name }

    @Test
    fun byDateBothWaysWithUndatedLast() {
        val list = listOf(ep("x"), ep("b", "2026-02-01T10:00:00+02:00"), ep("c", "2026-03-01"), ep("y"), ep("a", "2026-01-01T00:00:00"))
        assertEquals("c|b|a|x|y", names(sortEpisodes(list, oldestFirst = false)))
        assertEquals("a|b|c|x|y", names(sortEpisodes(list, oldestFirst = true)))
        assertEquals("x|y", names(sortEpisodes(listOf(ep("x"), ep("y")), oldestFirst = true)))
    }

    @Test
    fun searchTakesEveryWordInAnyOrder() {
        val list = listOf(ep("Folge 12: Über Züge"), ep("Late trains"), ep("Trains"))
        assertEquals("Folge 12: Über Züge", names(filterByName(list, "zuge 12")))
        assertEquals("Late trains|Trains", names(filterByName(list, "TRAIN")))
        assertEquals(3, filterByName(list, "  ").size)
        assertEquals(0, filterByName(list, "plane").size)
    }
}
