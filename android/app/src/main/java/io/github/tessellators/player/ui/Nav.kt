package io.github.tessellators.player.ui

import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.tessellators.player.ma.MaJson
import io.github.tessellators.player.ma.MediaItem
import io.github.tessellators.player.ma.RecommendationRow
import io.github.tessellators.player.ui.components.bestImage
import kotlinx.serialization.Serializable
import kotlinx.serialization.Transient

/*
 * Where you are in the app, the way back, and what the next start remembers. Every change of
 * place puts the old one on the history, so Back undoes exactly one step. The desktop app
 * (`nav.ts`) follows the same rules.
 */

enum class Tab { Now, Search, Library }

/** A page opened from Search or Library: an album, playlist, artist, show or audiobook. */
@Serializable
data class DetailRef(val kind: String, val item: MediaItem) {
    /** the search inside a show; it stays with the page while Back can still reach it */
    @Transient val query = TextFieldState()
    /** what the page has loaded and how far it is scrolled, so Back shows it again at once */
    @Transient val page = PageState()
}

class PageState {
    var full by mutableStateOf<MediaItem?>(null)
    var tracks by mutableStateOf<List<MediaItem>?>(null)
    var albums by mutableStateOf(emptyList<MediaItem>())
    val grid by lazy { LazyGridState() }
}

/** The same for the library: [key] says which list [items] belongs to. */
class LibraryState {
    var key by mutableStateOf<String?>(null)
    /** the server's library had this state when [items] were loaded */
    var version = 0
    var items by mutableStateOf(emptyList<MediaItem>())
    var done by mutableStateOf(false)
    var rows by mutableStateOf<List<Pair<RecommendationRow, List<MediaItem>>>?>(null)
    var recent by mutableStateOf(emptyList<MediaItem>())
    val grid by lazy { LazyGridState() }
}

@Serializable
data class Place(
    val tab: Tab = Tab.Now,
    val search: List<DetailRef> = emptyList(),
    val library: List<DetailRef> = emptyList(),
    val section: String = LIBRARY_START,
) {
    fun pages(t: Tab): List<DetailRef> = when (t) { Tab.Now -> emptyList(); Tab.Search -> search; Tab.Library -> library }
    fun with(t: Tab, pages: List<DetailRef>): Place = when (t) { Tab.Now -> this; Tab.Search -> copy(search = pages); Tab.Library -> copy(library = pages) }
}

/** How lists are shown: remembered, but not a step for Back. */
@Serializable
data class ListPrefs(
    val scope: String = "all",
    val podList: String = "shows",
    val order: String = "sort_name",
    val fav: Boolean = false,
    val oldestFirst: Boolean = false,
)

@Serializable
data class SavedNav(val place: Place = Place(), val prefs: ListPrefs = ListPrefs()) {
    fun encode(): String = MaJson.encodeToString(serializer(), copy(place = place.copy(search = place.search.map(::slim), library = place.library.map(::slim))))

    companion object {
        /** Anything unreadable counts as nothing stored. */
        fun decode(raw: String?): SavedNav {
            val nav = raw?.let { runCatching { MaJson.decodeFromString(serializer(), it) }.getOrNull() } ?: return SavedNav()
            return SavedNav(
                nav.place.copy(section = known(LIB_TABS, nav.place.section)),
                nav.prefs.copy(scope = known(SCOPES, nav.prefs.scope), podList = known(POD_LISTS, nav.prefs.podList), order = known(ORDERS, nav.prefs.order)),
            )
        }

        private fun known(list: List<Pair<String, Int>>, key: String) = if (list.any { it.first == key }) key else list.first().first

        /** Only what a page needs to open again; it loads the rest from the server. */
        private fun slim(r: DetailRef) = r.item.let { DetailRef(r.kind, MediaItem(itemId = it.itemId, provider = it.provider, name = it.name, uri = it.uri, mediaType = it.mediaType, image = it.bestImage())) }
    }
}

/** The library's main view. */
const val LIBRARY_START = "foryou"
private const val MAX_STEPS = 50

/** Lives as long as the app's process, so turning the phone loses nothing. [save] keeps the place for the next start. */
class AppState(private val save: (SavedNav) -> Unit = {}) {
    var place by mutableStateOf(Place())
        private set
    var prefs by mutableStateOf(ListPrefs())
        private set
    private var history by mutableStateOf(emptyList<Place>())

    var library by mutableStateOf(LibraryState())
        private set
    var sheet by mutableStateOf<ActionSheet?>(null)
    var updateDot by mutableStateOf(false)
    var playOn by mutableStateOf(false)
    var queue by mutableStateOf(false)
    var settings by mutableStateOf(false)

    val tab get() = place.tab
    /** False only on Now playing with nothing before it: Back then leaves the app. */
    val canGoBack get() = history.isNotEmpty() || tab != Tab.Now

    fun restore(nav: SavedNav) {
        place = nav.place
        prefs = nav.prefs
    }

    private fun move(to: Place) {
        if (to == place) return
        history = (history + place).takeLast(MAX_STEPS)
        place = to
        save(SavedNav(place, prefs))
    }

    /** Switch tab; the open tab again goes to its top level, in Library then on to For you. */
    fun select(t: Tab) = move(
        when {
            t != tab -> place.copy(tab = t)
            place.pages(t).isNotEmpty() -> place.with(t, emptyList())
            t == Tab.Library -> place.copy(section = LIBRARY_START)
            else -> place
        }
    )

    /** Show a section of the library. */
    fun openSection(section: String) = move(place.copy(section = section))

    fun open(ref: DetailRef, on: Tab? = null) {
        val t = on ?: if (tab == Tab.Search) Tab.Search else Tab.Library
        val pages = place.pages(t)
        val top = pages.lastOrNull()
        val isOpen = top != null && top.kind == ref.kind && top.item.uri == ref.item.uri
        move(place.copy(tab = t).with(t, if (isOpen) pages else pages + ref))
    }

    /** One step back. A page kept from the last start goes back to its list, a list to Now playing. */
    fun back() {
        val pages = place.pages(tab)
        val last = history.lastOrNull()
        when {
            last != null -> { history = history.dropLast(1); place = last }
            pages.isNotEmpty() -> place = place.with(tab, pages.dropLast(1))
            else -> place = place.copy(tab = Tab.Now)
        }
        save(SavedNav(place, prefs))
    }

    fun show(p: ListPrefs) {
        prefs = p
        save(SavedNav(place, prefs))
    }

    /** Close every open page and forget the way back: another server, or no token any more. */
    fun forgetPlaces() {
        history = emptyList()
        library = LibraryState()
        place = place.copy(search = emptyList(), library = emptyList())
        save(SavedNav(place, prefs))
    }
}
