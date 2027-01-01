package io.github.tessellators.player.ui

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MediaItem
import io.github.tessellators.player.ma.SearchRank
import io.github.tessellators.player.ma.errorText
import io.github.tessellators.player.ma.filterByName
import io.github.tessellators.player.ma.refArgs
import io.github.tessellators.player.ma.wholeListArgs
import io.github.tessellators.player.ma.releaseTime
import io.github.tessellators.player.ma.sortEpisodes
import io.github.tessellators.player.ma.chapterAt
import io.github.tessellators.player.ma.chapterEnd
import io.github.tessellators.player.ma.chapters
import io.github.tessellators.player.ui.Tab as AppTab
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.Artwork
import io.github.tessellators.player.ui.components.Backdrop
import io.github.tessellators.player.ui.components.EmptyState
import io.github.tessellators.player.ui.components.FitLabel
import io.github.tessellators.player.ui.components.MediaCard
import io.github.tessellators.player.ui.components.TrackListItem
import io.github.tessellators.player.ui.components.artistLine
import io.github.tessellators.player.ui.components.bestImage
import io.github.tessellators.player.ui.components.bleed
import io.github.tessellators.player.ui.components.fmtTime
import io.github.tessellators.player.ui.components.img
import io.github.tessellators.player.ui.components.releaseDate
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

// ---------- shared helpers ----------

/** Names of music services, the same in every language. */
private val DOMAIN_LABELS = mapOf(
    "deezer" to "Deezer", "pocketcasts" to "Pocket Casts", "spotify" to "Spotify", "tidal" to "Tidal", "qobuz" to "Qobuz",
)

@Composable
private fun sourceLabel(item: MediaItem): String? {
    val d = item.providerMappings.firstOrNull()?.providerDomain ?: return null
    return DOMAIN_LABELS[d] ?: when {
        d.startsWith("filesystem") -> stringResource(R.string.scope_local)
        d == "library" -> stringResource(R.string.tab_library)
        else -> d.replaceFirstChar { it.uppercase() }
    }
}

fun episodeProgress(e: MediaItem): Float? {
    val pos = (e.resumePositionMs ?: 0) / 1000.0
    val d = e.duration ?: return null
    return if (pos > 0 && e.fullyPlayed != true && d > 0) (pos / d).toFloat().coerceIn(0f, 1f) else null
}

fun favAction(repo: MaRepository, item: MediaItem): Action {
    val on = repo.state.value.isFav(item)
    return Action(if (on) R.string.action_unlike else R.string.action_like, if (on) R.drawable.ic_heart_filled else R.drawable.ic_heart) { repo.toggleFavorite(item) }
}

fun trackActions(repo: MaRepository, app: AppState, t: MediaItem): ActionSheet {
    val actions = mutableListOf(
        Action(R.string.action_play_now, R.drawable.ic_play_filled) { repo.playMedia(t.uri, "play") },
        Action(R.string.action_play_next, R.drawable.ic_list_plus) { repo.playMedia(t.uri, "next") },
        Action(R.string.action_add_to_queue, R.drawable.ic_list_end) { repo.playMedia(t.uri, "add") },
    )
    if (t.mediaType == "track") {
        actions += Action(R.string.action_start_radio, R.drawable.ic_radio) { repo.playMedia(t.uri, "replace", radio = true) }
        actions += favAction(repo, t)
        t.album?.takeIf { it.uri.isNotBlank() }?.let { a -> actions += Action(R.string.action_go_to_album, R.drawable.ic_disc_3) { app.open(DetailRef("album", a)) } }
        t.artists.firstOrNull()?.takeIf { it.uri.isNotBlank() }?.let { a -> actions += Action(R.string.action_go_to_artist, R.drawable.ic_mic_vocal) { app.open(DetailRef("artist", a)) } }
    }
    return ActionSheet(t.name, t.artistLine().ifBlank { null }, img(repo.ma, t.bestImage(), 160), actions)
}

fun containerActions(repo: MaRepository, app: AppState, item: MediaItem): ActionSheet {
    val actions = if (item.mediaType == "podcast") listOf(
        Action(R.string.action_continue_listening, R.drawable.ic_play_filled) { repo.playMedia(item.uri, "play") },
        Action(R.string.action_open_episodes, R.drawable.ic_list_music) { app.open(DetailRef("podcast", item)) },
        favAction(repo, item),
    ) else if (item.mediaType == "audiobook") listOf(
        Action(R.string.action_continue_listening, R.drawable.ic_play_filled) { repo.playMedia(item.uri, "replace") },
        Action(R.string.action_open_chapters, R.drawable.ic_book_audio) { app.open(DetailRef("audiobook", item)) },
        Action(R.string.action_play_next, R.drawable.ic_list_plus) { repo.playMedia(item.uri, "next") },
        Action(R.string.action_add_to_queue, R.drawable.ic_list_end) { repo.playMedia(item.uri, "add") },
        favAction(repo, item),
    ) else listOf(
        Action(R.string.action_play_now, R.drawable.ic_play_filled) { repo.playMedia(item.uri, "replace") },
        Action(R.string.action_shuffle, R.drawable.ic_shuffle) { repo.playMedia(item.uri, "replace", shuffle = true) },
        Action(R.string.action_play_next, R.drawable.ic_list_plus) { repo.playMedia(item.uri, "next") },
        Action(R.string.action_add_to_queue, R.drawable.ic_list_end) { repo.playMedia(item.uri, "add") },
        Action(R.string.action_start_radio, R.drawable.ic_radio) { repo.playMedia(item.uri, "replace", radio = true) },
        favAction(repo, item),
    )
    return ActionSheet(item.name, ownLine(item)?.ifBlank { null }, img(repo.ma, item.bestImage(), 160), actions, typeName(item))
}

/** The line under a cover from the item itself; null when only its type can be named. */
private fun ownLine(item: MediaItem): String? = when (item.mediaType) {
    "album" -> listOfNotNull(item.artistLine().ifBlank { null }, item.year?.toString()).joinToString(" · ")
    "playlist" -> item.owner
    "podcast" -> item.publisher
    "audiobook" -> item.artistLine().ifBlank { null }
    else -> null
}

@StringRes
private fun typeName(item: MediaItem): Int? = when (item.mediaType) {
    "playlist" -> R.string.playlist
    "podcast" -> R.string.podcast
    "audiobook" -> R.string.audiobook
    "artist" -> R.string.artist
    else -> null
}

@Composable
private fun cardSupporting(item: MediaItem): String = ownLine(item) ?: typeName(item)?.let { stringResource(it) }.orEmpty()

@Composable
private fun TrackItem(repo: MaRepository, app: AppState, t: MediaItem, number: Int? = null, current: Boolean = false, inShow: Boolean = false, albumArtist: String? = null, onPlay: (() -> Unit)? = null) {
    val episode = t.mediaType == "podcast_episode"
    TrackListItem(
        // MA sends an empty version for most tracks: no "()" then
        title = t.name + (t.version?.trim()?.takeIf { it.isNotEmpty() }?.let { " ($it)" } ?: ""),
        supporting = if (episode) listOfNotNull(t.podcast?.name.takeUnless { inShow }, t.releaseDate()).joinToString(" · ") else t.artistLine().takeUnless { it == albumArtist }.orEmpty(),
        trailing = t.duration?.let { d ->
            val left = if (episode) episodeProgress(t)?.let { p -> d * (1 - p) } else null
            if (left != null) stringResource(R.string.queue_left, fmtTime(left.toDouble())) else fmtTime(d.toDouble())
        },
        artUrl = if (number == null) img(repo.ma, t.bestImage(), 160) else null,
        number = number, current = current, kind = if (episode) "podcast" else null,
        played = episode && t.fullyPlayed == true, progress = if (episode) episodeProgress(t) else null,
        onClick = { onPlay?.invoke() ?: repo.playMedia(t.uri, "play") },
        onMore = { app.sheet = trackActions(repo, app, t) },
    )
}

@Composable
private fun CardItem(repo: MaRepository, app: AppState, m: MediaItem, width: Int? = null, source: Boolean = false) {
    // where it comes from is worth more in a mixed list than the year, which is on the page
    val from = if (source) sourceLabel(m) else null
    MediaCard(
        title = m.name, supporting = if (from == null) cardSupporting(m) else listOf(m.artistLine().ifBlank { cardSupporting(m) }, from).filter { it.isNotBlank() }.joinToString(" · "),
        artUrl = img(repo.ma, m.bestImage(), 512), kind = m.mediaType, width = width?.dp,
        onClick = { app.open(DetailRef(m.mediaType, m)) },
        onMore = { app.sheet = containerActions(repo, app, m) },
    )
}

/** A cover in a horizontal row: a track plays, anything else opens. */
@Composable
private fun ShelfCard(repo: MaRepository, app: AppState, m: MediaItem, width: Int, supporting: String = "", tab: AppTab? = null) {
    val opens = m.mediaType in OPENS
    MediaCard(
        title = m.name, supporting = supporting, artUrl = img(repo.ma, m.bestImage(), 512), kind = m.mediaType, width = width.dp, plays = !opens,
        onClick = { if (opens) (if (tab != null) app.open(DetailRef(m.mediaType, m), tab) else app.open(DetailRef(m.mediaType, m))) else repo.playMedia(m.uri, "play") },
        onMore = { app.sheet = if (m.mediaType == "track") trackActions(repo, app, m) else containerActions(repo, app, m) },
    )
}

/** The side padding of every list; rows and covers have 8 dp of their own, so all content starts at 16 dp. */
private val SIDE = 8.dp

/** Covers in one row that scrolls sideways, up to the edges of the screen. */
@Composable
private fun <T> Shelf(list: List<T>, key: ((T) -> Any)? = null, card: @Composable (T) -> Unit) =
    LazyRow(Modifier.bleed(SIDE), contentPadding = PaddingValues(horizontal = SIDE)) { items(list, key = key) { card(it) } }

private fun LazyGridScope.full(key: String? = null, content: @Composable () -> Unit) = item(key, span = { GridItemSpan(maxLineSpan) }) { content() }

@Composable
private fun SectionTitle(t: String) =
    Text(t, style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(start = 8.dp, end = 8.dp, top = 24.dp, bottom = 4.dp).semantics { heading() })

@Composable
private fun Loading() = Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
    LinearWavyProgressIndicator(Modifier.width(120.dp))
}

// ---------- search ----------

private val SEARCH_TYPES = listOf("all" to R.string.type_all, "track" to R.string.type_track, "album" to R.string.type_album, "artist" to R.string.type_artist, "playlist" to R.string.type_playlist, "podcast" to R.string.type_podcast, "audiobook" to R.string.type_audiobook)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchScreen(repo: MaRepository, app: AppState) {
    // text, filter and results live in the repository, so they survive tab changes until the app closes
    val st by repo.state.collectAsStateWithLifecycle()
    val search = st.search
    val field = rememberTextFieldState(initialText = search.query)
    val kind = search.type
    var query by remember { mutableStateOf(search.query.trim()) }
    val res = search.results
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(field) {
        snapshotFlow { field.text.toString() }.distinctUntilChanged().collect { repo.setSearch(query = it) }
    }
    // playing a result keeps the query; so does opening one, which swaps this screen for its page
    DisposableEffect(Unit) {
        repo.searchShown = true
        onDispose {
            repo.searchShown = false
            if (app.tab == AppTab.Search && app.place.search.isNotEmpty()) repo.rememberSearch()
        }
    }
    @OptIn(kotlinx.coroutines.FlowPreview::class)
    LaunchedEffect(field) {
        snapshotFlow { field.text.toString().trim() }.distinctUntilChanged().debounce(250).collect { query = it }
    }
    LaunchedEffect(query, kind) {
        val key = "$kind|$query"
        if (query.isEmpty()) { repo.setSearchResults(null, ""); error = null; return@LaunchedEffect }
        if (key == repo.state.value.search.key) return@LaunchedEffect
        loading = true
        error = null
        try {
            // the last results stay on screen until these replace them
            repo.setSearchResults(repo.search(query, if (kind == "all") listOf("artist", "album", "track", "playlist", "podcast", "audiobook") else listOf(kind)), key)
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive() // replaced by a newer request: not an error
            error = errorText(e)
        } finally {
            loading = false
        }
    }

    Column(Modifier.fillMaxSize()) {
        ScreenBar(app, start = 16.dp) {
            // a docked Material search field
            Surface(shape = RoundedCornerShape(28.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, modifier = Modifier.weight(1f)) {
                SearchBarDefaults.InputField(
                state = field, onSearch = { repo.rememberSearch() }, expanded = false, onExpandedChange = {},
                placeholder = { Text(stringResource(R.string.search_hint)) },
                leadingIcon = { AppIcon(R.drawable.ic_search, null) },
                trailingIcon = if (field.text.isNotEmpty()) { { IconButton(onClick = { field.clearText() }) { AppIcon(R.drawable.ic_x, stringResource(R.string.action_clear)) } } } else null,
              )
            }
        }
        Row(Modifier.padding(top = 4.dp).horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SEARCH_TYPES.forEach { (k, label) ->
                Choice(kind == k, stringResource(label)) { repo.setSearch(type = k) }
            }
        }
        if (loading) LinearWavyProgressIndicator(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) else Spacer(Modifier.height(12.dp))

        val r = res
        LazyVerticalGrid(GridCells.Adaptive(160.dp), contentPadding = PaddingValues(horizontal = SIDE), modifier = Modifier.fillMaxSize()) {
            when {
                error != null -> full { EmptyState(stringResource(R.string.search_failed), error?.let { stringResource(it) }) }
                query.isBlank() && field.text.isBlank() && st.recentSearches.isNotEmpty() -> {
                    full {
                        Row(Modifier.padding(start = 8.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(stringResource(R.string.search_recent), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                            TextButton(onClick = { repo.saveRecent(emptyList()) }) { Text(stringResource(R.string.action_clear_all)) }
                        }
                    }
                    items(st.recentSearches, span = { GridItemSpan(maxLineSpan) }) { q ->
                        ListItem(
                            headlineContent = { Text(q, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            leadingContent = { AppIcon(R.drawable.ic_history, null) },
                            trailingContent = {
                                IconButton(onClick = { repo.saveRecent(st.recentSearches - q) }) { AppIcon(R.drawable.ic_x, stringResource(R.string.search_remove, q)) }
                            },
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                            modifier = Modifier.clip(RoundedCornerShape(16.dp)).clickable { field.setTextAndPlaceCursorAtEnd(q) },
                        )
                    }
                }
                query.isBlank() -> full { EmptyState(stringResource(R.string.search_empty), stringResource(R.string.search_empty_text)) }
                r == null -> {}
                listOf(r.tracks, r.albums, r.artists, r.playlists, r.podcasts, r.audiobooks).all { it.isEmpty() } && !loading -> full { EmptyState(stringResource(R.string.search_none), stringResource(R.string.search_none_text)) }
                kind == "track" -> items(r.tracks, span = { GridItemSpan(maxLineSpan) }) { t -> TrackItem(repo, app, t) }
                kind != "all" -> items(r.artists + r.albums + r.playlists + r.podcasts + r.audiobooks) { m -> CardItem(repo, app, m, source = m.mediaType != "podcast") }
                else -> {
                    val top = SearchRank.top(r, query)
                    if (top.isNotEmpty()) {
                        // the best three across types; a track plays, anything else opens
                        full { SectionTitle(stringResource(R.string.search_top)) }
                        full { Shelf(top, key = { it.uri }) { m -> ShelfCard(repo, app, m, width = 160, supporting = cardSupporting(m).ifBlank { m.artistLine() }) } }
                    }
                    if (r.tracks.isNotEmpty()) {
                        full { SectionTitle(stringResource(R.string.type_track)) }
                        items(r.tracks.take(4), span = { GridItemSpan(maxLineSpan) }) { t -> TrackItem(repo, app, t) }
                    }
                    listOf(R.string.type_artist to r.artists, R.string.type_album to r.albums, R.string.type_playlist to r.playlists, R.string.type_podcast to r.podcasts, R.string.type_audiobook to r.audiobooks).forEach { (title, list) ->
                        if (list.isNotEmpty()) {
                            full { SectionTitle(stringResource(title)) }
                            full { Shelf(list.take(12)) { m -> CardItem(repo, app, m, width = 160, source = m.mediaType != "podcast") } }
                        }
                    }
                }
            }
            full { Spacer(Modifier.height(16.dp)) }
        }
    }
}

// ---------- library ----------

internal val LIB_TABS = listOf("foryou" to R.string.library_foryou, "albums" to R.string.library_albums, "playlists" to R.string.library_playlists, "artists" to R.string.library_artists, "tracks" to R.string.library_tracks, "podcasts" to R.string.library_podcasts, "audiobooks" to R.string.library_audiobooks)
internal val SCOPES = listOf("all" to R.string.scope_all, "local" to R.string.scope_local, "online" to R.string.scope_online)
/** The same orders as on desktop. */
internal val ORDERS = listOf("sort_name" to R.string.order_sort_name, "sort_name_desc" to R.string.order_sort_name_desc, "timestamp_added_desc" to R.string.order_timestamp_added_desc, "last_played_desc" to R.string.order_last_played_desc, "play_count_desc" to R.string.order_play_count_desc)
internal val POD_LISTS = listOf("shows" to R.string.podcasts_shows, "up_next" to R.string.podcasts_up_next, "new_releases" to R.string.podcasts_new_releases, "in_progress" to R.string.podcasts_in_progress, "starred" to R.string.podcasts_starred, "history" to R.string.podcasts_history)
private const val PAGE = 60
/** A longer list is not renewed while you are in it. */
private const val REFRESH_MAX = 300
private val OPENS = setOf("album", "playlist", "artist", "podcast", "audiobook")

@Composable
fun LibraryScreen(repo: MaRepository, app: AppState) {
    val s by repo.state.collectAsStateWithLifecycle()
    val (scope, podList, order, fav) = app.prefs
    // lives in the app's state: coming back from a page finds the list as it was
    val lib = app.library
    var loadingMore by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Int?>(null) }

    // For you only when a streaming provider offers rows (Deezer Flow, Tidal mixes, …)
    val hasForYou = s.providers.values.any { it.type == "music" && it.domain != "builtin" && it.supportedFeatures?.contains("recommendations") == true }
    val tab = if (app.place.section == "foryou" && s.loaded && !hasForYou) "albums" else app.place.section
    val tabs = LIB_TABS.filter { it.first != "foryou" || hasForYou || tab == "foryou" }
    val forYou = tab == "foryou"
    LaunchedEffect(forYou, s.status, s.loaded) {
        if (forYou && s.loaded && s.status == MaClient.Status.Connected) repo.forYou().let { if (it.isNotEmpty() || lib.rows == null) lib.rows = it }
    }
    // a self-hosted audiobook server is neither local files nor a streaming service
    val showScope = tab != "podcasts" && tab != "audiobooks" && !forYou && s.localProviderIds.isNotEmpty() && s.onlineProviderIds.isNotEmpty()
    val smart = tab == "podcasts" && podList != "shows"
    // the fast way back to what you just had on, where the library starts; read each time it opens
    val start = tab == if (hasForYou) "foryou" else "albums"
    LaunchedEffect(s.status) { if (s.status == MaClient.Status.Connected) lib.recent = repo.recentlyPlayed() }

    val key = listOf(tab, if (tab == "podcasts") podList else if (showScope) scope else "all", order, fav).joinToString("|")
    val current = lib.key == key

    suspend fun page(offset: Int, limit: Int): List<MediaItem> = if (smart) {
        val pc = s.pocketCasts ?: throw IllegalStateException("The Pocket Casts provider is not set up in Music Assistant.")
        repo.list("music/browse", buildJsonObject { put("path", "${pc.instanceId}://$podList"); put("limit", 0) })
    } else repo.list("music/$tab/library_items", buildJsonObject {
        put("limit", limit); put("offset", offset); put("order_by", order)
        if (fav) put("favorite", true)
        if (showScope && scope != "all") {
            val ids = if (scope == "local") s.localProviderIds else s.onlineProviderIds
            put("provider", JsonArray(ids.map { JsonPrimitive(it) }))
        }
    })

    LaunchedEffect(key, s.status, s.libraryVersion) {
        if (s.status != MaClient.Status.Connected || forYou) return@LaunchedEffect
        error = null
        try {
            // the same list again: renew what is shown without moving it
            val same = lib.key == key && lib.version == s.libraryVersion
            if (same && lib.items.size > REFRESH_MAX) return@LaunchedEffect
            val limit = if (same) lib.items.size.coerceAtLeast(PAGE) else PAGE
            val items = page(0, limit)
            if (!same) lib.grid.requestScrollToItem(0)
            lib.version = s.libraryVersion
            lib.items = items
            lib.done = smart || items.size < limit
            lib.key = key
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive() // replaced by a newer request: not an error
            error = errorText(e)
        }
    }
    val nearEnd by remember(lib) { derivedStateOf { (lib.grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) > lib.items.size - 10 } }
    LaunchedEffect(nearEnd, lib.items.size, current) {
        if (!nearEnd || !current || forYou || lib.done || lib.items.isEmpty() || s.status != MaClient.Status.Connected) return@LaunchedEffect
        loadingMore = true
        try {
            val more = page(lib.items.size, PAGE)
            lib.items += more
            lib.done = more.size < PAGE
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive()
            error = errorText(e)
        } finally {
            loadingMore = false
        }
    }

    Column(Modifier.fillMaxSize()) {
        ScreenBar(app, start = 16.dp) {
            Text(stringResource(R.string.tab_library), style = MaterialTheme.typography.headlineMedium, modifier = Modifier.weight(1f).semantics { heading() })
        }
        val chips = rememberLazyListState()
        val chosen = tabs.indexOfFirst { it.first == tab }
        LaunchedEffect(chosen) { chips.animateScrollToItem((chosen - 1).coerceAtLeast(0)) }
        LazyRow(state = chips, contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 4.dp, bottom = 8.dp)) {
            items(tabs, key = { it.first }) { (k, label) -> Choice(tab == k, stringResource(label)) { app.openSection(k) } }
        }

        LazyVerticalGrid(GridCells.Adaptive(160.dp), state = lib.grid, contentPadding = PaddingValues(horizontal = SIDE), modifier = Modifier.fillMaxSize()) {
            // the filters belong to the list and scroll away with it
            if (tab == "podcasts" && s.pocketCasts != null) full("filters") {
                Row(Modifier.bleed(SIDE).horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    POD_LISTS.forEach { (k, label) -> Filter(podList == k, stringResource(label)) { app.show(app.prefs.copy(podList = k)) } }
                }
            }
            if (tab != "podcasts" && !forYou) full("filters") {
                Row(Modifier.fillMaxWidth().padding(start = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Filter(fav, stringResource(R.string.library_favourites), if (fav) R.drawable.ic_heart_filled else R.drawable.ic_heart) { app.show(app.prefs.copy(fav = !fav)) }
                        // neither chosen means both
                        if (showScope) SCOPES.drop(1).forEach { (k, label) -> Filter(scope == k, stringResource(label)) { app.show(app.prefs.copy(scope = if (scope == k) "all" else k)) } }
                    }
                    SortButton(ORDERS, order) { app.show(app.prefs.copy(order = it)) }
                }
            }
            if (start && lib.recent.isNotEmpty()) {
                full { SectionTitle(stringResource(R.string.order_last_played_desc)) }
                full { Shelf(lib.recent, key = { it.uri }) { m -> ShelfCard(repo, app, m, width = 144, tab = AppTab.Library) } }
                if (!forYou) full { SectionTitle(stringResource(R.string.library_albums)) }
            }
            if (forYou) {
                val r = lib.rows
                if (r == null) full { Loading() }
                else if (r.isEmpty()) full { EmptyState(stringResource(R.string.for_you_empty), stringResource(R.string.for_you_empty_text)) }
                else r.forEach { (row, list) ->
                    full { SectionTitle(row.name) }
                    full { Shelf(list, key = { it.uri }) { m -> ShelfCard(repo, app, m, width = 144, tab = AppTab.Library) } }
                }
            } else if (!current) full { if (error == null) Loading() else EmptyState(stringResource(R.string.load_failed), error?.let { stringResource(it) }) }
            else {
                if (lib.items.isEmpty()) full {
                    val local = scope == "local" && showScope
                    EmptyState(
                        if (smart) stringResource(R.string.podcasts_empty) else stringResource(R.string.library_empty),
                        when {
                            tab == "podcasts" && s.pocketCasts == null -> stringResource(R.string.podcasts_setup)
                            fav && tab != "podcasts" -> stringResource(R.string.library_no_favourites)
                            local -> stringResource(R.string.library_empty_local)
                            tab == "audiobooks" -> stringResource(R.string.audiobooks_setup)
                            else -> null
                        },
                        action = if (local && !fav) { { FilledTonalButton(onClick = { repo.rescanLocal() }, enabled = !s.syncing) { Text(stringResource(if (s.syncing) R.string.library_rescanning else R.string.library_rescan)) } } } else null,
                    )
                }
                if (smart || tab == "tracks") items(lib.items, span = { GridItemSpan(maxLineSpan) }) { t -> TrackItem(repo, app, t) }
                // the source only says something while both are shown
                else items(lib.items) { m -> CardItem(repo, app, m, source = (showScope && scope == "all") || tab == "audiobooks") }
                if (loadingMore) full { Loading() }
            }
            full { Spacer(Modifier.height(16.dp)) }
        }
    }
}

/** One of several views, of which exactly one is open. */
@Composable
private fun Choice(selected: Boolean, label: String, onClick: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Surface(
        selected = selected, onClick = onClick, shape = CircleShape, modifier = Modifier.heightIn(min = 40.dp).semantics { role = Role.Tab },
        color = if (selected) c.primary else c.surfaceContainerHigh, contentColor = if (selected) c.onPrimary else c.onSurface,
    ) {
        Box(Modifier.padding(horizontal = 16.dp), contentAlignment = Alignment.Center) { Text(label, style = MaterialTheme.typography.labelLarge) }
    }
}

/** Narrows the list below; quieter than a [Choice]. */
@Composable
private fun Filter(selected: Boolean, label: String, @DrawableRes icon: Int? = null, onClick: () -> Unit) =
    FilterChip(
        selected = selected, onClick = onClick, label = { Text(label) }, shape = CircleShape,
        leadingIcon = icon?.let { { AppIcon(it, null, Modifier.size(18.dp)) } },
    )

// ---------- detail pages ----------

/** Search inside a show and sort it by date. Without release dates there is nothing to sort by. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EpisodeTools(app: AppState, ref: DetailRef, dated: Boolean) {
    val field = ref.query
    val focus = LocalFocusManager.current
    Row(Modifier.fillMaxWidth().padding(start = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(shape = RoundedCornerShape(28.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, modifier = Modifier.weight(1f)) {
            SearchBarDefaults.InputField(
                state = field, onSearch = { focus.clearFocus() }, expanded = false, onExpandedChange = {},
                placeholder = { Text(stringResource(R.string.episodes_search)) },
                leadingIcon = { AppIcon(R.drawable.ic_search, null) },
                trailingIcon = if (field.text.isNotEmpty()) { { IconButton(onClick = { field.clearText() }) { AppIcon(R.drawable.ic_x, stringResource(R.string.action_clear)) } } } else null,
            )
        }
        if (dated) SortButton(EPISODE_ORDERS, if (app.prefs.oldestFirst) "oldest" else "newest") { app.show(app.prefs.copy(oldestFirst = it == "oldest")) }
    }
}

private val EPISODE_ORDERS = listOf("newest" to R.string.order_newest, "oldest" to R.string.order_oldest)

/** An icon, so the row fits a phone; tinted while another order than the first is on. */
@Composable
private fun SortButton(orders: List<Pair<String, Int>>, order: String, choose: (String) -> Unit) = Box {
    var choosing by remember { mutableStateOf(false) }
    IconToggleButton(checked = order != orders.first().first, onCheckedChange = { choosing = true }) {
        AppIcon(R.drawable.ic_arrow_down_up, stringResource(R.string.library_sort, stringResource(orders.first { it.first == order }.second)))
    }
    DropdownMenu(expanded = choosing, onDismissRequest = { choosing = false }) {
        orders.forEach { (k, label) ->
            DropdownMenuItem(
                text = { Text(stringResource(label)) }, onClick = { choosing = false; choose(k) },
                trailingIcon = if (order == k) { { AppIcon(R.drawable.ic_check, stringResource(R.string.selected)) } } else null,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DetailScreen(repo: MaRepository, app: AppState, ref: DetailRef, back: () -> Unit) {
    val s by repo.state.collectAsStateWithLifecycle()
    val page = ref.page
    val item = ref.item
    val full = page.full ?: item
    val tracks = page.tracks
    var error by remember(ref) { mutableStateOf<Int?>(null) }
    val currentUri = s.selectedQueue?.currentItem?.mediaItem?.uri

    LaunchedEffect(ref, s.status) {
        if (s.status != MaClient.Status.Connected) return@LaunchedEffect
        error = null
        try {
            when (ref.kind) {
                "album" -> {
                    repo.item("music/albums/get", item)?.let { page.full = it }
                    page.tracks = repo.list("music/albums/album_tracks", item.wholeListArgs())
                }
                "playlist" -> {
                    repo.item("music/playlists/get", item)?.let { page.full = it }
                    page.tracks = repo.list("music/playlists/playlist_tracks", item.wholeListArgs())
                }
                "podcast" -> {
                    repo.item("music/podcasts/get", item)?.let { page.full = it }
                    page.tracks = sortEpisodes(repo.list("music/podcasts/podcast_episodes", item.wholeListArgs()), oldestFirst = false)
                }
                "audiobook" -> {
                    page.full = repo.book(item)
                    page.tracks = emptyList()
                }
                else -> {
                    repo.item("music/artists/get", item)?.let { page.full = it }
                    page.tracks = attempt { repo.list("music/artists/top_tracks", item.refArgs()).take(10) } ?: page.tracks.orEmpty()
                    attempt { repo.list("music/artists/artist_albums", item.wholeListArgs()) }?.let { page.albums = it }
                }
            }
        } catch (e: Exception) {
            currentCoroutineContext().ensureActive() // replaced by a newer request: not an error
            // what is already on the page stays there
            if (page.tracks == null) error = errorText(e)
        }
    }

    val all = tracks.orEmpty()
    val query = ref.query.text.toString()
    // while you search a show, its header makes room, so the results stay above the keyboard
    val searching = ref.kind == "podcast" && (query.isNotEmpty() || WindowInsets.isImeVisible)
    val at = if (ref.kind == "audiobook") bookPosition(repo, s, full) else null
    val list = remember(all, query, app.prefs.oldestFirst) { if (ref.kind == "podcast") filterByName(sortEpisodes(all, app.prefs.oldestFirst), query) else all }
    val barSpace = WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + BAR_HEIGHT
    val past = with(LocalDensity.current) { 260.dp.roundToPx() }
    val scrolled by remember(page) { derivedStateOf { page.grid.firstVisibleItemIndex > 0 || page.grid.firstVisibleItemScrollOffset > past } }
    val solid by animateFloatAsState(if (scrolled || searching) 1f else 0f, tween(180), label = "bar")
    val surface = MaterialTheme.colorScheme.surface
    Box(Modifier.fillMaxSize()) {
        LazyVerticalGrid(GridCells.Adaptive(160.dp), state = page.grid, contentPadding = PaddingValues(horizontal = SIDE), modifier = Modifier.fillMaxSize()) {
            full("header") { if (searching) Spacer(Modifier.height(barSpace)) else DetailHeader(repo, app, ref, full, tracks, barSpace, at) }
            if (error != null) full { EmptyState(stringResource(R.string.load_failed), error?.let { stringResource(it) }) }
            else if (tracks == null) full { Loading() }
            if (ref.kind == "podcast" && all.size > 1) full("tools") { EpisodeTools(app, ref, dated = all.first().releaseTime() != null) }
            if (all.isNotEmpty() && list.isEmpty()) full { EmptyState(stringResource(R.string.episodes_none), stringResource(R.string.search_none_text)) }
            if (ref.kind == "artist" && list.isNotEmpty()) full { SectionTitle(stringResource(R.string.artist_popular)) }
            itemsIndexed(list, span = { _, _ -> GridItemSpan(maxLineSpan) }) { i, t ->
                TrackItem(
                    repo, app, t,
                    number = if (ref.kind == "album") (t.trackNumber ?: (i + 1)) else null,
                    current = t.uri == currentUri,
                    inShow = ref.kind == "podcast",
                    // on an album only a guest needs naming
                    albumArtist = if (ref.kind == "album") full.artistLine() else null,
                    onPlay = when (ref.kind) {
                        // inside an album or playlist: start here and keep the rest queued
                        "album", "playlist" -> { { repo.playMedia(full.uri, "replace", startItem = t.uri) } }
                        else -> null
                    },
                )
            }
            if (ref.kind == "audiobook" && tracks != null) {
                val chapters = full.chapters()
                val length = full.duration?.toDouble() ?: 0.0
                val current = if (at != null) chapterAt(chapters, at) else -1
                val heard = at ?: if (full.fullyPlayed == true) Double.MAX_VALUE else (full.resumePositionMs ?: 0) / 1000.0
                if (chapters.isEmpty()) full { EmptyState(stringResource(R.string.audiobook_no_chapters)) }
                itemsIndexed(chapters, span = { _, _ -> GridItemSpan(maxLineSpan) }) { i, ch ->
                    val end = chapterEnd(chapters, i, length)
                    TrackListItem(
                        title = chapterName(ch, i), supporting = "", trailing = if (end > ch.start) fmtTime(end - ch.start) else null, artUrl = null,
                        number = i + 1, current = i == current, dimmed = i != current && end > 0 && end <= heard,
                        onClick = { repo.playChapter(full, ch) }, onMore = null,
                    )
                }
            }
            if (page.albums.isNotEmpty()) {
                full { SectionTitle(stringResource(R.string.library_albums)) }
                items(page.albums) { a -> CardItem(repo, app, a) }
            }
            full { Spacer(Modifier.height(16.dp)) }
        }
        // over the header's colours; it turns solid, with the name, once the header has gone
        ScreenBar(app, Modifier.drawBehind { drawRect(surface, alpha = solid) }) {
            IconButton(onClick = back) { AppIcon(R.drawable.ic_arrow_left, stringResource(R.string.action_back)) }
            Text(
                if (scrolled || searching) full.name else "", style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).padding(horizontal = 4.dp).graphicsLayer { alpha = solid },
            )
        }
    }
}

/** Null when it fails, except when the page is left meanwhile. */
private suspend fun <T> attempt(load: suspend () -> T): T? = try { load() } catch (e: Exception) { currentCoroutineContext().ensureActive(); null }

/** Cover, name and what to do with it, in the light of its own cover. */
@Composable
private fun DetailHeader(repo: MaRepository, app: AppState, ref: DetailRef, full: MediaItem, tracks: List<MediaItem>?, barSpace: Dp, at: Double?) = Box(Modifier.bleed(SIDE)) {
    Backdrop(img(repo.ma, full.bestImage(), 160), Modifier.matchParentSize())
    Column(Modifier.fillMaxWidth().padding(top = barSpace, start = 16.dp, end = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Artwork(img(repo.ma, full.bestImage(), 512), Modifier.size(216.dp), if (ref.kind == "artist") CircleShape else RoundedCornerShape(24.dp), ref.kind)
        Spacer(Modifier.height(20.dp))
        Text(full.name, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() })
        // while the book plays its own position counts, else where the server says you stopped
        val stopped = at ?: if (full.fullyPlayed == true) 0.0 else (full.resumePositionMs ?: 0) / 1000.0
        val sub = when (ref.kind) {
            "album" -> listOfNotNull(full.artistLine().ifBlank { null }, full.year?.toString(), tracks?.let { pluralStringResource(R.plurals.queue_tracks, it.size, it.size) })
            "playlist" -> listOfNotNull(full.owner, tracks?.let { pluralStringResource(R.plurals.queue_tracks, it.size, it.size) })
            "podcast" -> listOfNotNull(full.publisher, tracks?.let { pluralStringResource(R.plurals.episodes, it.size, it.size) })
            "audiobook" -> {
                val length = full.duration?.toDouble() ?: 0.0
                listOfNotNull(
                    full.artistLine().ifBlank { null },
                    full.narrators.joinToString(", ").ifBlank { null }?.let { stringResource(R.string.audiobook_read_by, it) },
                    if (length > 0) fmtTime(length) else null,
                    if (stopped > 0 && length > stopped) stringResource(R.string.queue_left, fmtTime(length - stopped)) else if (full.fullyPlayed == true && at == null) stringResource(R.string.played) else null,
                )
            }
            else -> listOf(stringResource(R.string.artist))
        }
        Text(sub.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
        Spacer(Modifier.height(20.dp))
        // one primary action, one secondary, and everything else behind "more"
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val size = Modifier.weight(1f).height(56.dp)
            if (ref.kind == "podcast") {
                Button(onClick = { repo.playMedia(full.uri, "play") }, modifier = size) {
                    AppIcon(R.drawable.ic_play_filled, null); Spacer(Modifier.width(8.dp)); FitLabel(stringResource(R.string.action_continue))
                }
                FilledTonalButton(onClick = { tracks?.firstOrNull()?.let { repo.playMedia(it.uri, "play") } }, enabled = !tracks.isNullOrEmpty(), modifier = size) { FitLabel(stringResource(R.string.podcast_play_latest)) }
            } else if (ref.kind == "audiobook") {
                val np = repo.nowPlaying()
                // stopped or finished, it has to be started again
                val live = at != null && np.queue?.state != "idle"
                val playing = live && np.playing
                Button(onClick = { if (live) repo.playPause() else repo.playMedia(full.uri, "replace") }, modifier = size) {
                    AppIcon(if (playing) R.drawable.ic_pause_filled else R.drawable.ic_play_filled, null); Spacer(Modifier.width(8.dp))
                    FitLabel(stringResource(if (playing) R.string.action_pause else if (stopped > 0) R.string.action_continue else R.string.action_play))
                }
            } else {
                Button(onClick = { repo.playMedia(full.uri, "replace") }, modifier = size) {
                    AppIcon(R.drawable.ic_play_filled, null); Spacer(Modifier.width(8.dp)); FitLabel(stringResource(R.string.action_play))
                }
                FilledTonalButton(onClick = { repo.playMedia(full.uri, "replace", shuffle = true) }, modifier = size) {
                    AppIcon(R.drawable.ic_shuffle, null); Spacer(Modifier.width(8.dp)); FitLabel(stringResource(R.string.action_shuffle))
                }
            }
            FilledTonalIconButton(onClick = { app.sheet = containerActions(repo, app, full) }, modifier = Modifier.size(56.dp)) { AppIcon(R.drawable.ic_ellipsis_vertical, stringResource(R.string.action_more)) }
        }
        Spacer(Modifier.height(16.dp))
    }
}
