package io.github.tessellators.player.ma

import org.junit.Assert.assertEquals
import org.junit.Test

class ChaptersTest {
    private fun book(json: String) = MaJson.decodeFromString<MediaItem>(json)

    @Test
    fun authorsAreNamesOrArtists() {
        val b = book("""{"authors":["Ada",{"name":"Ines","media_type":"artist"},null],"narrators":null}""")
        assertEquals(listOf("Ada", "Ines"), b.authors)
        assertEquals(emptyList<String>(), b.narrators)
        assertEquals(b, MaJson.decodeFromString<MediaItem>(MaJson.encodeToString(MediaItem.serializer(), b)))
    }

    @Test
    fun chaptersInTheOrderOfTheBook() {
        val b = book("""{"metadata":{"chapters":[{"position":2,"name":"b","start":100.5,"end":null},{"position":1,"name":"a","start":5,"end":90},{"position":3,"name":"c","start":200}]}}""")
        val list = b.chapters()
        assertEquals("abc", list.joinToString("") { it.name })
        assertEquals(listOf(90.0, 200.0, 300.0), list.indices.map { chapterEnd(list, it, 300.0) })
        assertEquals(listOf(-1, 0, 0, 1, 2), listOf(0.0, 5.0, 95.0, 101.0, 999.0).map { chapterAt(list, it) })
        assertEquals(-1, chapterAt(emptyList(), 10.0))
    }
}
