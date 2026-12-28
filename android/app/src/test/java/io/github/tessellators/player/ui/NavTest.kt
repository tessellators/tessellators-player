package io.github.tessellators.player.ui

import io.github.tessellators.player.ma.MediaItem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class NavTest {
    private fun page(id: String) = DetailRef("podcast", MediaItem(itemId = id, provider = "library", name = "Name $id", uri = "library://podcast/$id", mediaType = "podcast", publisher = "x"))

    @Test
    fun backUndoesEveryStepInTurn() {
        val app = AppState()
        val seen = mutableListOf(app.place)
        listOf<() -> Unit>(
            { app.select(Tab.Library) }, { app.openSection("podcasts") }, { app.open(page("a")) },
            { app.select(Tab.Search) }, { app.open(page("b")) }, { app.select(Tab.Now) },
        ).forEach { it(); seen += app.place }
        seen.dropLast(1).reversed().forEach { before ->
            assertTrue(app.canGoBack)
            app.back()
            assertEquals(before, app.place)
        }
        assertFalse(app.canGoBack)
    }

    @Test
    fun fromNowPlayingBackReturnsThere() {
        val app = AppState()
        app.open(page("a"), Tab.Library)
        assertEquals(Tab.Library, app.tab)
        app.back()
        assertEquals(Place(), app.place)
    }

    @Test
    fun aPageKeepsItsSearchWhileBackCanReachIt() {
        val app = AppState()
        val ref = page("a")
        app.open(ref, Tab.Library)
        app.select(Tab.Search)
        app.back()
        assertSame(ref.query, app.place.library.single().query)
    }

    @Test
    fun libraryStartsOnForYouAndTheOpenTabGoesToItsTop() {
        val app = AppState()
        app.select(Tab.Library)
        assertEquals("foryou", app.place.section)
        app.openSection("albums")
        app.open(page("a"))
        app.select(Tab.Library)
        assertEquals("albums" to 0, app.place.section to app.place.library.size)
        app.select(Tab.Library)
        assertEquals("foryou", app.place.section)
    }

    @Test
    fun theNextStartOpensTheLastPlace() {
        var saved: String? = null
        val app = AppState { saved = it.encode() }
        app.select(Tab.Library)
        app.openSection("podcasts")
        app.open(page("a"))
        app.show(app.prefs.copy(order = "play_count_desc", oldestFirst = true))

        val next = AppState().apply { restore(SavedNav.decode(saved)) }
        assertEquals(Tab.Library, next.tab)
        assertEquals(app.prefs, next.prefs)
        assertEquals("library://podcast/a", next.place.library.single().item.uri)
        next.back()
        assertEquals(Place(Tab.Library, section = "podcasts"), next.place)
        next.back()
        assertEquals(Tab.Now, next.tab)
        assertFalse(next.canGoBack)
    }

    @Test
    fun nonsenseCountsAsNothingStored() {
        listOf(null, "", "{", "[]", "null", """{"place":{"tab":"Gone","section":"x"},"prefs":{"order":"drop"}}""").forEach { assertEquals(it, SavedNav(), SavedNav.decode(it)) }
    }

    @Test
    fun anotherServerClosesThePages() {
        val app = AppState()
        app.open(page("a"), Tab.Library)
        app.forgetPlaces()
        assertEquals(Place(Tab.Library), app.place)
    }
}
