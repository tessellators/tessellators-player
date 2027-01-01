package io.github.tessellators.player.ma

import android.app.ActivityManager
import android.content.Context
import io.github.tessellators.player.R
import io.github.tessellators.player.data.AppThemeMode
import io.github.tessellators.player.data.SecureTokenStore
import io.github.tessellators.player.data.SettingsStore
import kotlin.math.ceil
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** Everything the UI and the media session need about Music Assistant, as observable state. */
data class MaState(
    val status: MaClient.Status = MaClient.Status.Stopped,
    val statusDetail: Msg? = null,
    val hasToken: Boolean = false,
    val serverUrl: String = SettingsStore.DEFAULT_SERVER,
    val serverVersion: String? = null,
    /** ID of a server that answers in place of the known one, until the user confirms it */
    val otherServer: String? = null,
    val players: Map<String, Player> = emptyMap(),
    val queues: Map<String, PlayerQueue> = emptyMap(),
    val providers: Map<String, ProviderInstance> = emptyMap(),
    /** the first full load is done, so a missing provider really is missing */
    val loaded: Boolean = false,
    val selectedPlayerId: String? = null,
    val queueItems: List<QueueItem> = emptyList(),
    val accent: Int = DEFAULT_ACCENT,
    val libraryVersion: Int = 0,
    val syncing: Boolean = false,
    /** a new server/token was just entered: stay on the setup screen until it works or fails */
    val verifying: Boolean = false,
    val theme: AppThemeMode = AppThemeMode.System,
    /** the search stays until the app closes */
    val search: SearchState = SearchState(),
    /** last searches, newest first, stored on this phone only */
    val recentSearches: List<String> = emptyList(),
    /** favourite changes seen in this session, by uri: lists loaded earlier still carry the old flag */
    val favs: Map<String, Boolean> = emptyMap(),
) {
    fun isFav(item: MediaItem?) = item != null && (favs[item.uri] ?: item.favorite)

    val selectedPlayer get() = selectedPlayerId?.let { players[it] }
    val selectedQueue: PlayerQueue?
        get() {
            val p = selectedPlayer ?: return null
            return p.activeSource?.let { queues[it] } ?: queues[p.playerId]
        }
    val visiblePlayers
        get() = players.values.filter { it.isUserPlayer }.sortedWith(compareBy({ !it.available }, { it.name.lowercase() }))
    val localProviderIds get() = providers.values.filter { it.isLocal }.map { it.instanceId }
    val onlineProviderIds get() = providers.values.filter { it.isOnlineMusic }.map { it.instanceId }
    val pocketCasts get() = providers.values.firstOrNull { it.domain == "pocketcasts" && it.available }

    companion object {
        const val DEFAULT_ACCENT = 0xFF8B6CFF.toInt()
    }
}

/** Search text, filter and last results, kept while the process lives; never saved to disk. */
data class SearchState(
    val query: String = "",
    val type: String = "all",
    val results: SearchResults? = null,
    /** query and type the results belong to */
    val key: String = "",
)

/** What is playing on the selected player, with the position extrapolated to "now". */
data class NowPlaying(
    val player: Player?,
    val queue: PlayerQueue?,
    val item: QueueItem?,
    val track: MediaItem?,
    val title: String?,
    val subtitle: String?,
    val album: MediaItem?,
    val imageUrl: String?,
    val durationSec: Double,
    val elapsedSec: Double,
    val playing: Boolean,
    val qualityParts: List<String>,
    val hiRes: Boolean,
    val isEpisode: Boolean,
    val isBook: Boolean,
    val canSeek: Boolean,
) {
    /** A podcast episode or an audiobook: something to jump back and forward in. */
    val spoken: Boolean get() = isEpisode || isBook
    val canSkip: Boolean get() = spoken && canSeek && player?.available == true
}

/** How far the buttons for podcasts and audiobooks jump, in the app and in Android's media controls. */
const val SKIP_SECONDS = 15

/** Where a jump lands: at the start at the earliest, a second before the end at the latest. */
internal fun jumpTarget(elapsed: Double, by: Int, duration: Double): Double =
    (elapsed + by).coerceIn(0.0, maxOf(0.0, duration - 1))

class MaRepository(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val tokens = SecureTokenStore(context)
    private val settings = SettingsStore(context)
    private var client: MaClient? = null

    private val _state = MutableStateFlow(MaState())
    val state: StateFlow<MaState> = _state.asStateFlow()

    private val _messages = MutableSharedFlow<Msg>(extraBufferCapacity = 8)
    /** short notices for the UI ("Playing now on …", errors) */
    val messages: SharedFlow<Msg> = _messages.asSharedFlow()

    val ma: MaClient? get() = client

    private val place = MutableStateFlow<String?>(null)
    /** Keeps the last screen for the next start. */
    fun savePlace(json: String) { place.value = json }
    /** Open pages belong to one server: called when it changes or the token goes. */
    var onServerGone: () -> Unit = {}

    /** [restore] gets the last screen before the interface shows. */
    fun boot(restore: (String?) -> Unit) = scope.launch {
        restore(settings.lastPlace())
        launch { place.filterNotNull().collect { settings.setLastPlace(it) } }
        _state.update { it.copy(hasToken = tokens.has(), serverUrl = settings.serverUrl(), selectedPlayerId = settings.selectedPlayer(), theme = settings.theme(), recentSearches = settings.recentSearches()) }
        if (_state.value.hasToken) connect()
    }

    fun setTheme(mode: AppThemeMode) {
        _state.update { it.copy(theme = mode) }
        scope.launch { settings.setTheme(mode) }
    }

    /** Save a new server and/or token (blank token keeps the stored one), then connect. */
    suspend fun saveConnection(serverUrl: String, token: String) {
        val url = serverUrl.trim().trimEnd('/')
        when (val v = NetworkPolicy.check(url)) {
            is NetworkPolicy.Verdict.Rejected -> throw NetworkPolicy.AddressRejected(v.reason)
            NetworkPolicy.Verdict.Ok -> Unit
        }
        if (url != _state.value.serverUrl) onServerGone()
        // a new address with a new token is a new server; anything else keeps the known one
        if (url != _state.value.serverUrl && token.isNotBlank()) settings.setServerId(null)
        settings.setServerUrl(url)
        if (token.isNotBlank()) tokens.save(token.trim())
        _state.update { it.copy(serverUrl = url, hasToken = tokens.has(), verifying = true) }
        connect()
    }

    /** The user says that the other server at this address is theirs: it may have the token. */
    suspend fun confirmServer(id: String) {
        settings.setServerId(id)
        _state.update { it.copy(verifying = true) }
        connect()
    }

    suspend fun forgetToken() {
        client?.stop()
        client = null
        tokens.clear()
        onServerGone()
        _state.update { MaState(serverUrl = it.serverUrl) }
    }

    /**
     * "Delete all app data": the keystore key first, then everything Android holds for this app
     * (token, server address, searches, settings, cache). Android closes the app when it is done.
     */
    suspend fun deleteAllData(context: Context) {
        client?.stop()
        client = null
        tokens.clear()
        context.getSystemService(ActivityManager::class.java).clearApplicationUserData()
    }

    private suspend fun connect() {
        client?.stop()
        _state.update { it.copy(otherServer = null) }
        val token = tokens.load()
        if (token == null) {
            _state.update { it.copy(hasToken = false, status = MaClient.Status.AuthFailed, statusDetail = Msg(R.string.connect_no_token)) }
            return
        }
        val c = MaClient(_state.value.serverUrl, token, settings.serverId(), scope, object : MaClient.Listener {
            override fun onStatus(status: MaClient.Status, detail: Msg?) {
                val settled = status == MaClient.Status.Connected || status == MaClient.Status.AuthFailed
                _state.update { it.copy(status = status, statusDetail = detail, verifying = it.verifying && !settled) }
            }
            override fun onAuthenticated(serverId: String) {
                scope.launch {
                    if (serverId.isNotEmpty()) settings.setServerId(serverId)
                    loadInitial()
                }
            }
            override fun onOtherServer(serverId: String) = _state.update { it.copy(otherServer = serverId) }
            override fun onEvent(event: String, objectId: String?, data: JsonElement?) = handleEvent(event, objectId, data)
        })
        client = c
        c.start()
    }

    fun reconnectNow() = client?.reconnectNow()

    /** Providers by id, without the music providers MA hides from this user. */
    private fun allowed(list: List<ProviderInstance>): Map<String, ProviderInstance> {
        val ok = client?.providerFilter
        return list.filter { ok == null || it.type != "music" || it.instanceId in ok }.associateBy { it.instanceId }
    }

    private suspend fun loadInitial() {
        val c = client ?: return
        try {
            val players = MaJson.decodeFromJsonElement<List<Player>>(c.call("players/all"))
            val queues = MaJson.decodeFromJsonElement<List<PlayerQueue>>(c.call("player_queues/all"))
            val providers = runCatching { MaJson.decodeFromJsonElement<List<ProviderInstance>>(c.call("providers")) }.getOrDefault(emptyList())
            _state.update { s ->
                s.copy(
                    players = players.associateBy { it.playerId },
                    queues = queues.associateBy { it.queueId },
                    providers = allowed(providers),
                    loaded = true,
                )
            }
            ensureSelection()
            refreshQueueItems()
            refreshAccent()
        } catch (e: Exception) {
            notify(e)
        }
    }

    private fun ensureSelection() {
        val s = _state.value
        if (s.selectedPlayerId != null && s.players.containsKey(s.selectedPlayerId)) return
        val list = s.visiblePlayers
        val pick = list.firstOrNull { it.playbackState == "playing" }
            ?: list.firstOrNull { it.available } ?: list.firstOrNull()
        pick?.let { selectPlayer(it.playerId, persist = false) }
    }

    fun selectPlayer(id: String, persist: Boolean = true) {
        _state.update { it.copy(selectedPlayerId = id, queueItems = emptyList()) }
        if (persist) scope.launch { settings.setSelectedPlayer(id) }
        scope.launch {
            refreshQueueItems()
            refreshAccent()
        }
    }

    // ---------- events ----------

    private var itemsJob: Job? = null
    private fun refreshQueueItemsSoon() {
        itemsJob?.cancel()
        itemsJob = scope.launch {
            delay(250)
            refreshQueueItems()
        }
    }

    private var libJob: Job? = null
    private fun bumpLibrarySoon(ms: Long = 2000) {
        libJob?.cancel()
        libJob = scope.launch {
            delay(ms)
            _state.update { it.copy(libraryVersion = it.libraryVersion + 1) }
        }
    }

    private fun handleEvent(event: String, objectId: String?, data: JsonElement?) {
        when (event) {
            "player_added", "player_updated" -> {
                val p = data?.let { runCatching { MaJson.decodeFromJsonElement<Player>(it) }.getOrNull() }?.let { withPending(it) } ?: return
                val before = _state.value.selectedQueue?.queueId
                _state.update { it.copy(players = it.players + (p.playerId to p)) }
                if (p.playerId == _state.value.selectedPlayerId) {
                    if (_state.value.selectedQueue?.queueId != before) refreshQueueItemsSoon()
                    scope.launch { refreshAccent() }
                }
                if (_state.value.selectedPlayerId == null) ensureSelection()
            }
            "player_removed" -> {
                val id = objectId ?: return
                _state.update { it.copy(players = it.players - id) }
                if (id == _state.value.selectedPlayerId) {
                    _state.update { it.copy(selectedPlayerId = null) }
                    ensureSelection()
                }
            }
            "queue_added", "queue_updated" -> {
                val raw = data?.let { runCatching { MaJson.decodeFromJsonElement<PlayerQueue>(it) }.getOrNull() } ?: return
                val prev = _state.value.queues[raw.queueId]
                val q = holdSkip(withPending(raw), prev)
                _state.update { it.copy(queues = it.queues + (q.queueId to q)) }
                if (q.queueId == _state.value.selectedQueue?.queueId) {
                    if (prev?.currentItem?.queueItemId != q.currentItem?.queueItemId) scope.launch { refreshAccent() }
                    if (prev?.items != q.items) refreshQueueItemsSoon()
                }
            }
            "queue_items_updated" -> if (objectId != null && objectId == _state.value.selectedQueue?.queueId) refreshQueueItemsSoon()
            "queue_time_updated" -> {
                val id = objectId ?: return
                val secs = (data as? JsonPrimitive)?.doubleOrNull ?: return
                val now = client?.serverNow() ?: return
                _state.update { s ->
                    val q = s.queues[id] ?: return@update s
                    s.copy(queues = s.queues + (id to q.copy(elapsedTime = secs, elapsedTimeLastUpdated = now)))
                }
            }
            "media_item_updated" -> {
                // a favourite set here or in another Music Assistant app
                val item = data?.let { d -> runCatching { MaJson.decodeFromJsonElement<MediaItem>(d) }.getOrNull() } ?: return
                // null from MA 2.11 on, where favourites have their own event
                val fav = (data as? JsonObject)?.get("favorite")
                if (item.uri.isNotBlank() && !fav.isNullish()) _state.update { s -> s.copy(favs = s.favs + (item.uri to item.favorite)) }
            }
            "favorite_updated" -> {
                val fav = data as? JsonObject ?: return
                val uri = (fav["uri"] as? JsonPrimitive)?.contentOrNull ?: return
                val on = (fav["favorite"] as? JsonPrimitive)?.contentOrNull == "true"
                _state.update { s -> s.copy(favs = s.favs + (uri to on)) }
            }
            "media_item_added", "media_item_deleted" -> bumpLibrarySoon()
            "music_sync_completed" -> {
                if (_state.value.syncing) _messages.tryEmit(Msg(R.string.notice_rescanned))
                _state.update { it.copy(syncing = false) }
                bumpLibrarySoon(200)
            }
            "providers_updated" -> scope.launch {
                runCatching { MaJson.decodeFromJsonElement<List<ProviderInstance>>(client!!.call("providers")) }
                    .onSuccess { list -> _state.update { it.copy(providers = allowed(list)) } }
            }
        }
    }

    // ---------- instant controls and steady track changes ----------
    // Same rules as the desktop app (store.ts): a toggled value shows at once and wins over older
    // server values until MA reports it or 3 s pass; a refused command rolls back.

    private class Pend(val value: Any?, val until: Long)
    private val pending = java.util.concurrent.ConcurrentHashMap<String, Pend>()

    private fun now() = System.currentTimeMillis()

    private fun pend(id: String, field: String, value: Any?) {
        pending["$id:$field"] = Pend(value, now() + 3000)
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T> held(id: String, field: String, server: T): T {
        val key = "$id:$field"
        val p = pending[key] ?: return server
        val same = if (server is List<*> && p.value is List<*>) server.sortedBy { it.toString() } == p.value.sortedBy { it.toString() } else server == p.value
        if (now() > p.until || same) {
            pending.remove(key)
            return server
        }
        return p.value as T
    }

    private fun withPending(p: Player): Player = if (pending.isEmpty()) p else p.copy(
        playbackState = held(p.playerId, "playbackState", p.playbackState),
        volumeMuted = held(p.playerId, "volumeMuted", p.volumeMuted),
        volumeLevel = held(p.playerId, "volumeLevel", p.volumeLevel),
        groupVolume = held(p.playerId, "groupVolume", p.groupVolume),
        groupMembers = held(p.playerId, "groupMembers", p.groupMembers),
    )

    private fun withPending(q: PlayerQueue): PlayerQueue = if (pending.isEmpty()) q else q.copy(
        state = held(q.queueId, "state", q.state),
        shuffleEnabled = held(q.queueId, "shuffleEnabled", q.shuffleEnabled),
        repeatMode = held(q.queueId, "repeatMode", q.repeatMode),
        autoplayEnabled = held(q.queueId, "keepGoing", q.keepGoing),
    )

    /** Apply a local change, send the command, roll back when MA refuses. */
    private fun optimistic(
        playerPatch: Map<String, Any?> = emptyMap(),
        queuePatch: Map<String, Any?> = emptyMap(),
        command: String,
        args: JsonObject,
    ) {
        val s0 = _state.value
        val p0 = s0.selectedPlayer
        val q0 = s0.selectedQueue
        @Suppress("UNCHECKED_CAST")
        fun applyPlayer(p: Player, m: Map<String, Any?>) = p.copy(
            playbackState = (m["playbackState"] as String?) ?: p.playbackState,
            volumeMuted = if ("volumeMuted" in m) m["volumeMuted"] as Boolean? else p.volumeMuted,
            volumeLevel = if ("volumeLevel" in m) m["volumeLevel"] as Int? else p.volumeLevel,
            groupVolume = if ("groupVolume" in m) m["groupVolume"] as Int? else p.groupVolume,
            groupMembers = (m["groupMembers"] as List<String>?) ?: p.groupMembers,
        )
        fun applyQueue(q: PlayerQueue, m: Map<String, Any?>) = q.copy(
            state = (m["state"] as String?) ?: q.state,
            shuffleEnabled = (m["shuffleEnabled"] as Boolean?) ?: q.shuffleEnabled,
            repeatMode = (m["repeatMode"] as String?) ?: q.repeatMode,
            autoplayEnabled = (m["keepGoing"] as Boolean?) ?: q.autoplayEnabled,
        )
        if (p0 != null) playerPatch.forEach { (k, v) -> pend(p0.playerId, k, v) }
        if (q0 != null) queuePatch.forEach { (k, v) -> pend(q0.queueId, k, v) }
        _state.update { s ->
            var players = s.players
            var queues = s.queues
            if (p0 != null && playerPatch.isNotEmpty()) s.players[p0.playerId]?.let { players = players + (it.playerId to applyPlayer(it, playerPatch)) }
            if (q0 != null && queuePatch.isNotEmpty()) s.queues[q0.queueId]?.let { queues = queues + (it.queueId to applyQueue(it, queuePatch)) }
            s.copy(players = players, queues = queues)
        }
        scope.launch {
            try {
                client?.call(command, args)
            } catch (e: Exception) {
                if (p0 != null) playerPatch.keys.forEach { pending.remove("${p0.playerId}:$it") }
                if (q0 != null) queuePatch.keys.forEach { pending.remove("${q0.queueId}:$it") }
                _state.update { s ->
                    var players = s.players
                    var queues = s.queues
                    if (p0 != null) s.players[p0.playerId]?.let {
                        players = players + (it.playerId to it.copy(playbackState = p0.playbackState, volumeMuted = p0.volumeMuted, volumeLevel = p0.volumeLevel, groupVolume = p0.groupVolume, groupMembers = p0.groupMembers))
                    }
                    if (q0 != null) s.queues[q0.queueId]?.let {
                        queues = queues + (it.queueId to it.copy(state = q0.state, shuffleEnabled = q0.shuffleEnabled, repeatMode = q0.repeatMode, autoplayEnabled = q0.autoplayEnabled))
                    }
                    s.copy(players = players, queues = queues)
                }
                notify(e)
            }
        }
    }

    /**
     * While a player buffers the next track, MA can report the old track once more before the new
     * one settles. After a track change, an update that points back to the track just replaced is
     * ignored for 5 s. A skip or jump by the user starts fresh.
     */
    private class SkipGuard(val queueId: String, val replaced: String, val until: Long)
    @Volatile private var skipGuard: SkipGuard? = null

    private fun holdSkip(q: PlayerQueue, prev: PlayerQueue?): PlayerQueue {
        if (prev == null) return q
        val was = prev.currentItem?.queueItemId ?: return q
        val nowId = q.currentItem?.queueItemId ?: return q
        if (was == nowId) return q
        val g = skipGuard
        if (g != null && g.queueId == q.queueId && g.replaced == nowId && now() < g.until) {
            return q.copy(
                currentItem = prev.currentItem, currentIndex = prev.currentIndex, nextItem = prev.nextItem,
                elapsedTime = prev.elapsedTime, elapsedTimeLastUpdated = prev.elapsedTimeLastUpdated,
            )
        }
        skipGuard = SkipGuard(q.queueId, was, now() + 5000)
        return q
    }

    // ---------- search ----------

    fun setSearch(query: String? = null, type: String? = null) =
        _state.update { it.copy(search = it.search.copy(query = query ?: it.search.query, type = type ?: it.search.type)) }

    fun setSearchResults(results: SearchResults?, key: String) =
        _state.update { it.copy(search = it.search.copy(results = results, key = key)) }

    /** True while the search screen is shown: playing a result from there keeps the query. */
    @Volatile var searchShown = false

    /** Keep the query once the user acts on a result or presses search; never while typing. */
    fun rememberSearch() {
        val q = _state.value.search.query.trim()
        if (q.isEmpty()) return
        saveRecent(listOf(q) + _state.value.recentSearches.filter { !it.equals(q, ignoreCase = true) })
    }

    fun saveRecent(list: List<String>) {
        val l = list.take(8)
        _state.update { it.copy(recentSearches = l) }
        scope.launch { settings.setRecentSearches(l) }
    }

    // ---------- reading ----------

    suspend fun refreshQueueItems() {
        val c = client ?: return
        val q = _state.value.selectedQueue ?: return
        runCatching {
            val offset = maxOf(0, (q.currentIndex ?: 0) - 50)
            val items = MaJson.decodeFromJsonElement<List<QueueItem>>(
                c.call("player_queues/items", buildJsonObject { put("queue_id", q.queueId); put("limit", 500); put("offset", offset) })
            )
            if (_state.value.selectedQueue?.queueId == q.queueId) _state.update { it.copy(queueItems = items) }
        }
    }

    private val paletteCache = HashMap<String, Int>()
    private suspend fun refreshAccent() {
        val img = _state.value.selectedQueue?.currentItem?.let { it.image ?: it.mediaItem?.image } ?: return
        val id = img.proxyId ?: return
        paletteCache[id]?.let { c -> _state.update { it.copy(accent = c) }; return }
        val c = client ?: return
        runCatching {
            val pal = MaJson.decodeFromJsonElement<Palette>(c.call("metadata/get_image_palette", buildJsonObject { put("image_id", id) }))
            val rgb = (pal.accent ?: pal.primary)?.takeIf { it.size >= 3 } ?: return
            val color = vivid(rgb[0], rgb[1], rgb[2])
            paletteCache[id] = color
            _state.update { it.copy(accent = color) }
        }
    }

    /** Lift dark or grey colours so the accent stays visible on the dark UI. */
    private fun vivid(r: Int, g: Int, b: Int): Int {
        val max = maxOf(r, g, b)
        val min = minOf(r, g, b)
        if (max - min < 24) return MaState.DEFAULT_ACCENT
        val l = (max + min) / 2.0
        val k = if (l < 110) 110 / maxOf(l, 1.0) else 1.0
        fun c(v: Int) = minOf(255, (v * k).toInt())
        return (0xFF shl 24) or (c(r) shl 16) or (c(g) shl 8) or c(b)
    }

    fun nowPlaying(s: MaState = _state.value): NowPlaying {
        val player = s.selectedPlayer
        val queue = s.selectedQueue
        val playing = (if (queue?.active == true) queue.state else player?.playbackState) == "playing"
        val useQueue = queue != null && (queue.active || player?.currentMedia == null)
        val item = if (useQueue) queue?.currentItem else null
        val track = item?.mediaItem
        val media = player?.currentMedia
        val isEpisode = track?.mediaType == "podcast_episode"
        val isBook = track?.mediaType == "audiobook"
        val title = track?.name ?: item?.name ?: media?.title
        val subtitle = (if (isEpisode) track?.podcast?.name else if (isBook) track?.authors?.joinToString(", ") else track?.artists?.joinToString(", ") { it.name })
            ?.takeIf { it.isNotBlank() } ?: media?.artist
        val image = item?.let { it.image ?: it.mediaItem?.image ?: it.mediaItem?.album?.image ?: it.mediaItem?.metadata?.images?.firstOrNull() }
        val c = client
        val imageUrl = c?.imageUrl(image, 1024) ?: c?.absolute(media?.imageUrl)
        val duration = (item?.duration ?: track?.duration ?: media?.duration ?: 0).toDouble()
        val now = c?.serverNow() ?: (System.currentTimeMillis() / 1000.0)
        var elapsed = when {
            useQueue && queue != null -> queue.elapsedTime + if (playing) maxOf(0.0, now - queue.elapsedTimeLastUpdated) else 0.0
            player?.elapsedTime != null -> player.elapsedTime + if (playing) maxOf(0.0, now - (player.elapsedTimeLastUpdated ?: now)) else 0.0
            else -> 0.0
        }
        if (duration > 0) elapsed = minOf(elapsed, duration)
        val fmt = item?.streamdetails?.audioFormat ?: track?.providerMappings?.firstOrNull { it.available }?.audioFormat
        return NowPlaying(
            player = player, queue = queue, item = item, track = track, title = title, subtitle = subtitle,
            album = if (isEpisode) track?.podcast else track?.album,
            imageUrl = imageUrl, durationSec = duration, elapsedSec = elapsed, playing = playing,
            qualityParts = Quality.parts(fmt), hiRes = Quality.isHiRes(fmt), isEpisode = isEpisode, isBook = isBook,
            canSeek = duration > 0 && (useQueue || player?.has("seek") == true),
        )
    }

    suspend fun search(query: String, types: List<String>, sourceArgs: JsonObject? = null): SearchResults {
        val c = client ?: return SearchResults()
        val args = buildJsonObject {
            put("search_query", query)
            put("media_types", buildJsonArray { types.forEach { add(JsonPrimitive(it)) } })
            put("limit", if (types.size > 1) 25 else 50)
            sourceArgs?.forEach { (k, v) -> put(k, v) }
        }
        return SearchRank.rankResults(MaJson.decodeFromJsonElement(c.call("music/search", args, 45_000)), query)
    }

    /** What the user started lately (an album, not each of its tracks), newest first. */
    suspend fun recentlyPlayed(): List<MediaItem> = runCatching {
        list("music/recently_played_items", buildJsonObject {
            put("limit", 16)
            put("media_types", buildJsonArray { listOf("album", "playlist", "artist", "track", "radio", "podcast", "audiobook").forEach { add(JsonPrimitive(it)) } })
            put("user_initiated_only", true)
            put("fully_played_only", false)
        }).filter { it.uri.isNotBlank() }.distinctBy { it.uri }.take(12)
    }.getOrDefault(emptyList())

    /**
     * For you: the rows streaming providers offer through Music Assistant (Deezer's Flow and
     * mood and genre Flows, Tidal's and YouTube Music's mixes). MA lists only the user's providers;
     * from 2.10 on each row's items come on request, older servers send them with the list. MA's own
     * library rows and the providers' recently played rows are left out (Library already has them).
     */
    suspend fun forYou(): List<Pair<RecommendationRow, List<MediaItem>>> = runCatching {
        val c = client ?: return emptyList()
        val providers = _state.value.providers
        val rows = MaJson.decodeFromJsonElement<List<RecommendationRow>>(c.call("music/recommendations", null, 60_000))
            .filter { providers[it.provider]?.type == "music" && it.enabledByDefault && it.itemId != "recently_played" }
        kotlinx.coroutines.coroutineScope {
            rows.map { row ->
                async {
                    val items = row.items.ifEmpty {
                        runCatching { list("music/recommendations/items", buildJsonObject { put("provider", row.provider); put("item_id", row.itemId) }) }.getOrDefault(emptyList())
                    }
                    row to items.filter { it.uri.isNotBlank() && it.mediaType != "folder" }.distinctBy { it.uri }.take(24)
                }
            }.map { it.await() }.filter { it.second.isNotEmpty() }
        }
    }.getOrDefault(emptyList())

    suspend fun list(command: String, args: JsonObject): List<MediaItem> {
        val c = client ?: return emptyList()
        val res = c.call(command, args, 120_000)
        return if (res is JsonArray) MaJson.decodeFromJsonElement(res) else emptyList()
    }

    /** All details of a book, its chapters among them. */
    suspend fun book(ref: MediaItem): MediaItem =
        MaJson.decodeFromJsonElement((client ?: throw IllegalStateException("Not connected")).call("music/audiobooks/get", ref.refArgs()))

    suspend fun item(command: String, ref: MediaItem): MediaItem? = runCatching {
        MaJson.decodeFromJsonElement<MediaItem>(client!!.call(command, ref.refArgs()))
    }.getOrNull()

    // ---------- commands ----------

    private fun exec(command: String, args: JsonObject, onDone: (() -> Unit)? = null) = scope.launch {
        try {
            client?.call(command, args) ?: return@launch
            onDone?.invoke()
        } catch (e: Exception) {
            notify(e)
        }
    }

    private fun notify(e: Exception) {
        android.util.Log.w("MaRepository", "command failed: ${e.javaClass.simpleName}: ${e.message}")
        _messages.tryEmit(Msg(errorText(e)))
    }

    private fun pid() = _state.value.selectedPlayerId

    fun playPause() {
        val s = _state.value
        val p = s.selectedPlayer ?: return
        val q = s.selectedQueue
        val playing = (if (q?.active == true) q.state else p.playbackState) == "playing"
        val next = if (playing) "paused" else "playing"
        optimistic(
            playerPatch = mapOf("playbackState" to next),
            queuePatch = if (q?.active == true) mapOf("state" to next) else emptyMap(),
            command = "players/cmd/play_pause", args = buildJsonObject { put("player_id", p.playerId) },
        )
    }
    fun play() = pid()?.let { exec("players/cmd/play", buildJsonObject { put("player_id", it) }) }
    fun pause() = pid()?.let { exec("players/cmd/pause", buildJsonObject { put("player_id", it) }) }
    fun next() = pid()?.let { skipGuard = null; exec("players/cmd/next", buildJsonObject { put("player_id", it) }) }
    fun previous() = pid()?.let { skipGuard = null; exec("players/cmd/previous", buildJsonObject { put("player_id", it) }) }

    fun seek(seconds: Double) {
        val pos = maxOf(0, seconds.toInt())
        val q = _state.value.selectedQueue
        if (q != null) {
            val now = client?.serverNow() ?: return
            _state.update { it.copy(queues = it.queues + (q.queueId to q.copy(elapsedTime = pos.toDouble(), elapsedTimeLastUpdated = now))) }
            exec("player_queues/seek", buildJsonObject { put("queue_id", q.queueId); put("position", pos) })
        } else pid()?.let { exec("players/cmd/seek", buildJsonObject { put("player_id", it); put("position", pos) }) }
    }

    /** Jump forward or back within what plays; never past its end. */
    fun seekBy(seconds: Int) {
        val np = nowPlaying()
        if (np.canSeek) seek(jumpTarget(np.elapsedSec, seconds, np.durationSec))
    }

    /** Start a book at one of its chapters: a jump when it is already on, else a new start. */
    fun playChapter(book: MediaItem, chapter: Chapter) {
        val q = _state.value.selectedQueue
        val on = q?.active == true && q.state != "idle" && q.currentItem?.mediaItem?.uri == book.uri
        // MA seeks in whole seconds: rounded up, so the chapter before is not heard again
        if (on) seek(ceil(chapter.start)) else playMedia(book.uri, "replace", startItem = chapter.position.toString())
    }

    fun setVolume(level: Int) {
        val p = _state.value.selectedPlayer ?: return
        val v = level.coerceIn(0, 100)
        if (p.isGroup) optimistic(playerPatch = mapOf("groupVolume" to v), command = "players/cmd/group_volume", args = buildJsonObject { put("player_id", p.playerId); put("volume_level", v) })
        else optimistic(playerPatch = mapOf("volumeLevel" to v), command = "players/cmd/volume_set", args = buildJsonObject { put("player_id", p.playerId); put("volume_level", v) })
    }

    fun setMuted(muted: Boolean) = pid()?.let {
        optimistic(playerPatch = mapOf("volumeMuted" to muted), command = "players/cmd/volume_mute", args = buildJsonObject { put("player_id", it); put("muted", muted) })
    }

    fun toggleShuffle() {
        val q = _state.value.selectedQueue ?: return
        optimistic(queuePatch = mapOf("shuffleEnabled" to !q.shuffleEnabled), command = "player_queues/shuffle", args = buildJsonObject { put("queue_id", q.queueId); put("shuffle_enabled", !q.shuffleEnabled) })
    }

    fun cycleRepeat() {
        val q = _state.value.selectedQueue ?: return
        val order = listOf("off", "all", "one")
        setRepeat(order[(order.indexOf(q.repeatMode).coerceAtLeast(0) + 1) % order.size])
    }

    /** [mode] is one of MA's repeat modes: off, one or all. */
    fun setRepeat(mode: String) {
        val q = _state.value.selectedQueue ?: return
        optimistic(queuePatch = mapOf("repeatMode" to mode), command = "player_queues/repeat", args = buildJsonObject { put("queue_id", q.queueId); put("repeat_mode", mode) })
    }

    /** MA's autoplay ("don't stop the music"): adds similar tracks when the queue runs out. */
    fun toggleKeepGoing() {
        val q = _state.value.selectedQueue ?: return
        val on = !q.keepGoing
        optimistic(queuePatch = mapOf("keepGoing" to on), command = "player_queues/autoplay", args = buildJsonObject { put("queue_id", q.queueId); put("autoplay_enabled", on) })
    }

    /** Heart on or off. MA removes favourites by library id, so a provider item is looked up first. */
    fun toggleFavorite(item: MediaItem) {
        val on = !_state.value.isFav(item)
        fun mark(v: Boolean) = _state.update { it.copy(favs = it.favs + (item.uri to v)) }
        mark(on)
        scope.launch {
            try {
                val c = client ?: throw IllegalStateException("Not connected")
                if (on) c.call("music/favorites/add_item", buildJsonObject { put("item", item.uri) })
                else {
                    val libId = if (item.provider == "library") item.itemId else {
                        val r = c.call("music/get_library_item", buildJsonObject {
                            put("media_type", item.mediaType); put("item_id", item.itemId); put("provider_instance_id_or_domain", item.provider)
                        })
                        if (r.isNullish()) null else MaJson.decodeFromJsonElement<MediaItem>(r).itemId
                    } ?: throw IllegalStateException("Not in your library")
                    c.call("music/favorites/remove_item", buildJsonObject { put("media_type", item.mediaType); put("library_item_id", libId) })
                }
                _messages.tryEmit(Msg(if (on) R.string.notice_liked else R.string.notice_unliked))
            } catch (e: Exception) {
                mark(!on)
                notify(e)
            }
        }
    }

    /** option: play | replace | next | add */
    fun playMedia(uri: String, option: String = "play", startItem: String? = null, shuffle: Boolean = false, radio: Boolean = false) {
        val s = _state.value
        val p = s.selectedPlayer ?: run { _messages.tryEmit(Msg(R.string.notice_pick_player)); return }
        val queueId = s.selectedQueue?.queueId ?: p.playerId
        if (searchShown) rememberSearch()
        val args = buildJsonObject {
            put("queue_id", queueId)
            put("media", uri)
            put("option", option)
            if (startItem != null) put("start_item", startItem)
            if (shuffle) put("shuffle", true)
            if (radio) put("radio_mode", true)
        }
        val text = when (option) { "next" -> R.string.notice_plays_next; "add" -> R.string.notice_added; else -> R.string.notice_playing }
        exec("player_queues/play_media", args) { _messages.tryEmit(Msg(text, p.name)) }
    }

    fun playIndex(queueItemId: String) {
        val q = _state.value.selectedQueue ?: return
        skipGuard = null
        exec("player_queues/play_index", buildJsonObject { put("queue_id", q.queueId); put("index", queueItemId) })
    }

    fun removeFromQueue(queueItemId: String) {
        val q = _state.value.selectedQueue ?: return
        _state.update { it.copy(queueItems = it.queueItems.filter { i -> i.queueItemId != queueItemId }) }
        exec("player_queues/delete_item", buildJsonObject { put("queue_id", q.queueId); put("item_id_or_index", queueItemId) })
    }

    /** MA moves only upcoming items; pos_shift 0 means "right after the current one". */
    fun moveInQueue(queueItemId: String, shift: Int) {
        val q = _state.value.selectedQueue ?: return
        exec("player_queues/move_item", buildJsonObject { put("queue_id", q.queueId); put("queue_item_id", queueItemId); put("pos_shift", shift) }) {
            scope.launch { delay(400); refreshQueueItems() }
        }
    }

    fun clearQueue() {
        val q = _state.value.selectedQueue ?: return
        exec("player_queues/clear", buildJsonObject { put("queue_id", q.queueId) })
    }

    /** Move what is playing (queue, position, shuffle, repeat) to another player, then select it. */
    fun transfer(targetId: String) {
        val s = _state.value
        val q = s.selectedQueue ?: return
        val name = s.players[targetId]?.name ?: return
        exec("player_queues/transfer", buildJsonObject { put("source_queue_id", q.queueId); put("target_queue_id", targetId) }) {
            selectPlayer(targetId)
            _messages.tryEmit(Msg(R.string.notice_moved, name))
        }
    }

    /** Let another player join the selected one (sync group), or leave it. */
    fun setMember(playerId: String, join: Boolean) {
        val p = _state.value.selectedPlayer ?: return
        val id = p.playerId
        val ids = buildJsonArray { add(JsonPrimitive(playerId)) }
        val members = (p.groupMembers.ifEmpty { listOf(id) }).filter { it != playerId } + if (join) listOf(playerId) else emptyList()
        optimistic(playerPatch = mapOf("groupMembers" to if (members.size > 1) members else emptyList()), command = "players/cmd/set_members", args = buildJsonObject {
            put("target_player", id)
            put("player_ids_to_add", if (join) ids else buildJsonArray {})
            put("player_ids_to_remove", if (join) buildJsonArray {} else ids)
        })
    }

    fun rescanLocal() {
        val ids = _state.value.localProviderIds
        if (ids.isEmpty() || _state.value.syncing) return
        _state.update { it.copy(syncing = true) }
        scope.launch {
            try {
                client?.call("music/sync", buildJsonObject { put("providers", buildJsonArray { ids.forEach { add(JsonPrimitive(it)) } }) })
                _messages.tryEmit(Msg(R.string.notice_rescanning))
                delay(15 * 60 * 1000L)
                _state.update { it.copy(syncing = false) }
            } catch (e: Exception) {
                _state.update { it.copy(syncing = false) }
                notify(e)
            }
        }
    }
}

fun MediaItem.refArgs(): JsonObject = buildJsonObject {
    put("item_id", itemId)
    put("provider_instance_id_or_domain", provider)
}

/** For a whole list: MA 2.11 sends 500 entries unless asked, older servers ignore the limit. */
fun MediaItem.wholeListArgs(): JsonObject = JsonObject(refArgs() + ("limit" to JsonPrimitive(0)))

fun JsonElement?.isNullish() = this == null || this is JsonNull

/** Format, bit depth and sample rate in plain words, e.g. "FLAC · 24-bit · 96 kHz". */
object Quality {
    private val lossy = setOf("MP3", "AAC", "OGG", "OPUS", "M4A", "MP4", "VORBIS")
    fun parts(f: AudioFormat?): List<String> {
        val ct = f?.contentType?.uppercase() ?: return emptyList()
        val out = mutableListOf(ct)
        val isLossy = ct in lossy
        if (!isLossy && f.bitDepth != null) out += "${f.bitDepth}-bit"
        f.sampleRate?.let { out += "${trim(it / 1000.0)} kHz" }
        if (isLossy && f.bitRate != null) out += "${f.bitRate} kbps"
        return out
    }
    fun isHiRes(f: AudioFormat?) = f != null && ((f.bitDepth ?: 0) > 16 || (f.sampleRate ?: 0) > 48000)
    private fun trim(v: Double) = if (v % 1.0 == 0.0) v.toInt().toString() else "%.1f".format(v)
}
