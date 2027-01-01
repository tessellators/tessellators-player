package io.github.tessellators.player.ma

import io.github.tessellators.player.R
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.min
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/**
 * Music Assistant websocket client (MA 2.11, schema 133), the same protocol as the desktop app:
 * the server first sends ServerInfo, the client answers with `auth` and a long-lived token,
 * then sends `{message_id, command, args}` and receives results, partial chunks and events. On plain
 * http another server than last time does not get the token before the user confirmed it.
 */
class MaClient(
    private val baseUrl: String,
    private val token: String,
    @Volatile private var knownServerId: String?,
    private val scope: CoroutineScope,
    private val listener: Listener,
) {
    enum class Status { Connecting, Authenticating, Connected, AuthFailed, Disconnected, Stopped }

    interface Listener {
        fun onStatus(status: Status, detail: Msg?)
        /** [serverId]: the server that accepted the token */
        fun onAuthenticated(serverId: String)
        /** another server than the known one answers; it did not get the token */
        fun onOtherServer(serverId: String)
        fun onEvent(event: String, objectId: String?, data: JsonElement?)
    }

    companion object {
        /** MA 2.11: `providers` lists only the sources this user may see */
        private const val OWN_SOURCES_SCHEMA = 133
    }

    class MaException(val code: Int, message: String) : Exception(message)

    private class Pending(val result: CompletableDeferred<JsonElement>) {
        val chunks = mutableListOf<JsonElement>()
    }

    private val http = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.SECONDS)
        .build()
    private val pending = ConcurrentHashMap<String, Pending>()
    private val nextId = AtomicInteger(1)
    private var socket: WebSocket? = null
    private var retry = 0
    private var retryJob: Job? = null
    @Volatile private var stopped = true
    @Volatile private var authed = false
    @Volatile var status = Status.Stopped
        private set

    /** server clock minus local clock, seconds */
    @Volatile var clockOffset = 0.0
        private set

    val base get() = baseUrl

    fun serverNow(): Double = System.currentTimeMillis() / 1000.0 + clockOffset

    fun start() {
        stopped = false
        open()
    }

    fun stop() {
        stopped = true
        retryJob?.cancel()
        socket?.close(1000, null)
        socket = null
        failAll(NotConnected("Connection closed"))
        setStatus(Status.Stopped, null)
    }

    /** After the phone wakes up or the network returns: skip the backoff wait. */
    fun reconnectNow() {
        if (stopped || status == Status.Connected || status == Status.AuthFailed) return
        retryJob?.cancel()
        retry = 0
        if (socket == null) open()
    }

    private fun setStatus(s: Status, detail: Msg?) {
        // status only: never log the token or any message content
        android.util.Log.i("MaClient", "status $s")
        status = s
        listener.onStatus(s, detail)
    }

    private fun open() {
        if (stopped) return
        authed = false
        setStatus(Status.Connecting, null)
        val url = baseUrl.trimEnd('/').replaceFirst(Regex("^http"), "ws") + "/ws"
        val request = try {
            Request.Builder().url(url).build()
        } catch (e: IllegalArgumentException) {
            setStatus(Status.AuthFailed, Msg(R.string.connect_bad_address))
            stopped = true
            return
        }
        socket = http.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) = handle(text)
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = lost(webSocket, null)
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = lost(webSocket, t)
        })
    }

    private fun lost(ws: WebSocket, t: Throwable?) {
        if (socket !== ws) return
        socket = null
        failAll(NotConnected("Connection lost"))
        if (stopped || status == Status.AuthFailed) return
        // Android refuses unencrypted traffic the network security config does not allow
        val detail = if (t?.message?.contains("CLEARTEXT", ignoreCase = true) == true)
            Msg(R.string.connect_cleartext) else null
        if (detail != null) {
            stopped = true
            setStatus(Status.AuthFailed, detail)
            return
        }
        android.util.Log.w("MaClient", "connection lost: ${t?.javaClass?.simpleName}: ${t?.message}")
        setStatus(Status.Disconnected, null)
        scheduleReconnect()
    }

    private fun scheduleReconnect() {
        if (stopped || retryJob?.isActive == true) return
        val delayMs = min(30_000L, 1000L shl min(retry, 5)) + (0..400).random()
        retry++
        retryJob = scope.launch {
            delay(delayMs)
            open()
        }
    }

    private fun failAll(e: Exception) {
        pending.values.forEach { it.result.completeExceptionally(e) }
        pending.clear()
    }

    private fun handle(text: String) {
        val msg = try {
            MaJson.parseToJsonElement(text).jsonObject
        } catch (e: Exception) {
            return
        }
        val id = msg["message_id"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.contentOrNull
        if (id != null) {
            val p = pending[id] ?: return
            val code = msg["error_code"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull
            if (code != null) {
                pending.remove(id)
                val details = msg["details"]?.jsonPrimitive?.contentOrNull ?: "Error $code"
                p.result.completeExceptionally(MaException(code, details))
                return
            }
            val result = msg["result"] ?: JsonNull
            if (msg["partial"]?.jsonPrimitive?.contentOrNull == "true") {
                (result as? JsonArray)?.let { p.chunks.addAll(it) }
                return
            }
            pending.remove(id)
            if (p.chunks.isNotEmpty()) {
                p.result.complete(JsonArray(p.chunks + ((result as? JsonArray) ?: emptyList())))
            } else p.result.complete(result)
            return
        }
        val event = msg["event"]?.jsonPrimitive?.contentOrNull
        if (event != null) {
            listener.onEvent(event, msg["object_id"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.contentOrNull, msg["data"])
            return
        }
        if (msg.containsKey("server_id") && msg.containsKey("schema_version")) {
            val schema = msg["schema_version"]?.jsonPrimitive?.intOrNull ?: 0
            if (schema < 28) {
                stopped = true
                setStatus(Status.AuthFailed, Msg(R.string.connect_too_old))
                socket?.close(1000, null)
                return
            }
            val serverId = (msg["server_id"] as? JsonPrimitive)?.contentOrNull.orEmpty()
            if (NetworkPolicy.needsConfirmation(baseUrl, knownServerId, serverId)) {
                stopped = true
                listener.onOtherServer(serverId)
                setStatus(Status.AuthFailed, Msg(R.string.connect_other_server))
                socket?.close(1000, null)
                return
            }
            scope.launch { authenticate(serverId, schema) }
        }
    }

    /**
     * Music providers this MA user may use (`user.provider_filter` in the auth reply), null = all.
     * Only up to MA 2.10: later servers filter `providers` themselves, also when sharing changes.
     */
    @Volatile var providerFilter: List<String>? = null
        private set

    private suspend fun authenticate(serverId: String, schema: Int) {
        setStatus(Status.Authenticating, null)
        try {
            val res = send("auth", buildJsonObject { put("token", kotlinx.serialization.json.JsonPrimitive(token)) }, 15_000)
            val ok = (res as? JsonObject)?.get("authenticated")?.jsonPrimitive?.contentOrNull
            if (ok == "false") throw MaException(23, "Token rejected")
            // music providers this MA user may use; empty = all
            providerFilter = ((res as? JsonObject)?.get("user") as? JsonObject)?.get("provider_filter")
                ?.let { it as? kotlinx.serialization.json.JsonArray }
                ?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull }
                ?.takeIf { it.isNotEmpty() && schema < OWN_SOURCES_SCHEMA }
            authed = true
            retry = 0
            try {
                val t0 = System.currentTimeMillis() / 1000.0
                val server = send("time", null, 5_000).jsonPrimitive.doubleOrNull
                val t1 = System.currentTimeMillis() / 1000.0
                if (server != null) clockOffset = server - (t0 + t1) / 2
            } catch (_: Exception) {
                clockOffset = 0.0
            }
            setStatus(Status.Connected, null)
            if (serverId.isNotEmpty()) knownServerId = serverId
            listener.onAuthenticated(serverId)
        } catch (e: MaException) {
            // 20 authentication required, 21 authentication failed, 23 invalid token
            if (e.code in setOf(20, 21, 23)) {
                stopped = true
                setStatus(Status.AuthFailed, Msg(R.string.connect_rejected))
            }
            socket?.close(1000, null)
        } catch (e: Exception) {
            socket?.close(1000, null)
        }
    }

    private suspend fun send(command: String, args: JsonObject?, timeoutMs: Long): JsonElement {
        val ws = socket ?: throw NotConnected("Not connected")
        val id = nextId.getAndIncrement().toString()
        val p = Pending(CompletableDeferred())
        pending[id] = p
        val body = buildJsonObject {
            put("message_id", kotlinx.serialization.json.JsonPrimitive(id))
            put("command", kotlinx.serialization.json.JsonPrimitive(command))
            if (args != null) put("args", args)
        }
        if (!ws.send(body.toString())) {
            pending.remove(id)
            throw NotConnected("Not connected")
        }
        return try {
            withTimeout(timeoutMs) { p.result.await() }
        } finally {
            pending.remove(id)
        }
    }

    suspend fun call(command: String, args: JsonObject? = null, timeoutMs: Long = 30_000): JsonElement {
        if (!authed) throw NotConnected("Not connected")
        return send(command, args, timeoutMs)
    }

    /** Artwork through MA's image proxy (no auth needed). */
    fun imageUrl(img: MediaItemImage?, size: Int = 256): String? {
        if (img == null) return null
        // always through MA's image proxy, never straight from a third-party CDN;
        // MA serves only these sizes (0 = original), anything else is a 400
        val id = img.proxyId ?: return null
        val fit = listOf(80, 160, 256, 512, 1024).firstOrNull { it >= size } ?: 1024
        return "${baseUrl.trimEnd('/')}/imageproxy/${java.net.URLEncoder.encode(id, "UTF-8")}?size=$fit"
    }

    fun absolute(url: String?): String? = when {
        url.isNullOrBlank() -> null
        url.startsWith("/") -> baseUrl.trimEnd('/') + url
        // only addresses on the MA server itself
        runCatching { java.net.URI(url).let { "${it.scheme}://${it.authority}" } == java.net.URI(baseUrl).let { "${it.scheme}://${it.authority}" } }.getOrDefault(false) -> url
        else -> null
    }
}
