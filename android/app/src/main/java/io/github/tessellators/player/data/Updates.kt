package io.github.tessellators.player.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import io.github.tessellators.player.BuildConfig
import io.github.tessellators.player.R
import io.github.tessellators.player.ma.Msg
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request

private val Context.updatePrefs: DataStore<Preferences> by preferencesDataStore(name = "updates")

@Serializable
data class UpdateInfo(val version: String, val url: String, val summary: List<String>)

data class UpdateState(
    /** ask | on | off */
    val mode: String = "ask",
    val checking: Boolean = false,
    val checkedAt: Long? = null,
    /** newer than this build and not skipped */
    val offered: UpdateInfo? = null,
    val error: Msg? = null,
    val loaded: Boolean = false,
    /** "Later" on the card: hidden until the next start, the dot in Settings stays */
    val cardHidden: Boolean = false,
    /** a manual check just confirmed this is the latest version: say so for a few seconds */
    val confirmed: Boolean = false,
)

/**
 * Opt-in update check, the same as on the desktop: one GET to GitHub's releases API, nothing
 * else. No token, no query, no data from Music Assistant. Only while the app is open, at most
 * once a day; updating stays manual (the user downloads the APK from GitHub).
 */
class Updates(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val _state = MutableStateFlow(UpdateState())
    val state: StateFlow<UpdateState> = _state.asStateFlow()

    private val modeKey = stringPreferencesKey("update_check")
    private val lastKey = longPreferencesKey("update_last_check")
    private val etagKey = stringPreferencesKey("update_etag")
    private val latestKey = stringPreferencesKey("update_latest")
    private val skippedKey = stringPreferencesKey("update_skipped")

    private val http = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .callTimeout(15, TimeUnit.SECONDS)
        .build()
    private val json = Json { ignoreUnknownKeys = true }
    private var auto: Job? = null

    init {
        scope.launch { refresh() }
    }

    /** Re-reads the stored state; shows what the last check found, without a request. */
    private suspend fun refresh() {
        val p = context.updatePrefs.data.first()
        val latest = p[latestKey]?.let { runCatching { json.decodeFromString<UpdateInfo>(it) }.getOrNull() }
        val offered = latest?.takeIf { newer(it.version, BuildConfig.VERSION_NAME) && it.version != p[skippedKey] }
        _state.update { it.copy(mode = p[modeKey] ?: "ask", checkedAt = p[lastKey], offered = offered, loaded = true) }
    }

    fun setMode(on: Boolean) {
        auto?.cancel()
        scope.launch {
            context.updatePrefs.edit { it[modeKey] = if (on) "on" else "off" }
            refresh()
            if (on) onForeground()
        }
    }

    fun skip(version: String) = scope.launch {
        if (_state.value.offered?.version != version) return@launch
        context.updatePrefs.edit { it[skippedKey] = version }
        refresh()
    }

    fun later() = _state.update { it.copy(cardHidden = true) }

    /** App came to the foreground: check a few minutes later if the last check is a day old. */
    fun onForeground() {
        auto?.cancel()
        auto = scope.launch {
            val p = context.updatePrefs.data.first()
            if (p[modeKey] != "on") return@launch
            val due = (p[lastKey] ?: 0L) + DAY - System.currentTimeMillis()
            delay(maxOf(due, FIRST_DELAY))
            checkNow(manual = false)
        }
    }

    fun onBackground() {
        auto?.cancel()
    }

    fun checkNow(manual: Boolean = true) = scope.launch {
        if (_state.value.checking) return@launch
        _state.update { it.copy(checking = true, error = null, confirmed = false) }
        val p = context.updatePrefs.data.first()
        val now = System.currentTimeMillis()
        // a manual check shows that it runs, however fast GitHub answers
        suspend fun settle() { if (manual) delay(maxOf(0L, 800L - (System.currentTimeMillis() - now))) }
        try {
            val req = Request.Builder().url(API)
                .header("User-Agent", "TessellatorsPlayer/${BuildConfig.VERSION_NAME}")
                .header("Accept", "application/vnd.github+json")
                .apply { p[etagKey]?.let { header("If-None-Match", it) } }
                .build()
            withContext(Dispatchers.IO) {
                http.newCall(req).execute().use { res ->
                    when (res.code) {
                        200 -> {
                            val src = res.body.source()
                            if (src.request(MAX_BYTES + 1)) error("response too large")
                            val r = json.parseToJsonElement(src.buffer.readUtf8()).jsonObject
                            val info = parse(r)
                            context.updatePrefs.edit {
                                res.header("ETag")?.let { e -> it[etagKey] = e } ?: it.remove(etagKey)
                                if (info != null) it[latestKey] = json.encodeToString(UpdateInfo.serializer(), info) else it.remove(latestKey)
                                it[lastKey] = now
                            }
                        }
                        304 -> context.updatePrefs.edit { it[lastKey] = now }
                        // private repository or no release yet: nothing to report
                        404 -> context.updatePrefs.edit { it.remove(etagKey); it.remove(latestKey); it[lastKey] = now }
                        403, 429 -> throw CheckFailed(Msg(R.string.update_error_limit))
                        else -> throw CheckFailed(Msg(R.string.update_error_github))
                    }
                }
            }
            refresh()
            settle()
            _state.update { it.copy(checking = false, confirmed = manual && it.offered == null) }
            if (manual) scope.launch { delay(8_000); _state.update { it.copy(confirmed = false) } }
        } catch (e: Exception) {
            settle()
            // automatic checks fail silently; a manual one says so in Settings
            _state.update { it.copy(checking = false, checkedAt = now, error = if (!manual) null else (e as? CheckFailed)?.reason ?: Msg(R.string.update_error_offline)) }
        }
        if (!manual) onForeground()
    }

    private class CheckFailed(val reason: Msg) : Exception()

    private fun parse(r: JsonObject): UpdateInfo? {
        fun str(k: String) = r[k]?.jsonPrimitive?.contentOrNull
        fun bool(k: String) = r[k]?.jsonPrimitive?.booleanOrNull == true
        val version = str("tag_name")?.removePrefix("v") ?: return null
        if (bool("draft") || bool("prerelease") || !SEMVER.matches(version)) return null
        val url = str("html_url")?.takeIf { it.startsWith(RELEASES) } ?: (RELEASES + "latest")
        return UpdateInfo(version, url, summarize(str("body")))
    }

    companion object {
        const val RELEASES = "https://github.com/tessellators/tessellators-player/releases/"
        // the repository by its ID: this address stays valid, without a redirect, if it is ever renamed
        private const val API = "https://api.github.com/repositories/1511289783/releases/latest"
        private const val DAY = 24 * 60 * 60 * 1000L
        private const val FIRST_DELAY = 3 * 60 * 1000L
        private const val MAX_BYTES = 256 * 1024L
        // X.Y.Z or a beta X.Y.Z-beta; a beta comes before its stable release (SemVer)
        private val SEMVER = Regex("""^(\d+)\.(\d+)\.(\d+)(-beta)?$""")

        fun newer(a: String, b: String): Boolean {
            val x = SEMVER.find(a)?.groupValues ?: return false
            val y = SEMVER.find(b)?.groupValues ?: return false
            for (i in 1..3) if (x[i].toInt() != y[i].toInt()) return x[i].toInt() > y[i].toInt()
            return x[4].isEmpty() && y[4].isNotEmpty()
        }

        /** First bullets of the release notes' "What's new" part, as plain text. */
        fun summarize(body: String?): List<String> {
            if (body == null) return emptyList()
            val text = body.take(20_000)
            val start = Regex("""(?im)^##\s+What's new""").find(text)?.range?.first ?: 0
            return text.substring(start).lines()
                .filter { Regex("""^\s*[-*]\s+""").containsMatchIn(it) }
                .map {
                    it.replace(Regex("""^\s*[-*]\s+"""), "")
                        .replace(Regex("<[^>]*>"), "")
                        .replace(Regex("""!\[[^\]]*]\([^)]*\)"""), "")
                        .replace(Regex("""\[([^\]]*)]\([^)]*\)"""), "$1")
                        .replace(Regex("[`*_<>]"), "")
                        .trim()
                }
                .filter { it.isNotEmpty() }
                .take(5)
                .map { if (it.length > 160) it.take(159) + "…" else it }
        }
    }
}
