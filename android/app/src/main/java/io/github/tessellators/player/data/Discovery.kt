package io.github.tessellators.player.data

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.util.concurrent.ConcurrentHashMap

/** A Music Assistant server found on the local network. */
data class FoundServer(val id: String, val name: String, val url: String)

/**
 * Finds Music Assistant servers on the local network. MA announces itself as `_mass._tcp` over
 * mDNS, with its `server_id`, `name` and `base_url` in the TXT record. Nothing is stored or sent
 * anywhere; the user still picks a server and pastes a token.
 */
@Suppress("DEPRECATION") // resolveService: the API 34+ callback is not available on API 33
fun discoverServers(context: Context): Flow<List<FoundServer>> = callbackFlow {
    val nsd = context.getSystemService(NsdManager::class.java)
    val found = ConcurrentHashMap<String, FoundServer>()
    val resolveQueue = ArrayDeque<NsdServiceInfo>()
    var resolving = false

    fun publish() = trySend(found.values.sortedBy { it.name.lowercase() })

    fun resolveNext() {
        if (resolving) return
        val next = synchronized(resolveQueue) { resolveQueue.removeFirstOrNull() } ?: return
        resolving = true
        nsd.resolveService(next, object : NsdManager.ResolveListener {
            override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
                resolving = false
                resolveNext()
            }

            override fun onServiceResolved(info: NsdServiceInfo) {
                val txt = info.attributes.mapValues { (_, v) -> v?.toString(Charsets.UTF_8).orEmpty() }
                val id = txt["server_id"]?.takeIf { it.isNotBlank() } ?: info.serviceName
                val host = info.host?.hostAddress
                val base = txt["base_url"]?.takeIf { it.startsWith("http") }
                // a base_url on a .local name may not resolve or answer on the phone (#42): use the IPv4 address
                val v4 = info.host?.takeIf { it is java.net.Inet4Address }?.hostAddress
                val url = when {
                    base != null && v4 != null && Regex("^https?://[^/:]+\\.local(:|/|$)", RegexOption.IGNORE_CASE).containsMatchIn(base) ->
                        base.replaceFirst(Regex("(?i)(^https?://)[^/:]+"), "$1$v4")
                    base != null -> base
                    else -> host?.let { h -> "http://${if (h.contains(':')) "[$h]" else h}:${info.port}" }
                }
                if (url != null) {
                    found[id] = FoundServer(id, txt["name"]?.takeIf { it.isNotBlank() } ?: info.serviceName, url.trimEnd('/'))
                    publish()
                }
                resolving = false
                resolveNext()
            }
        })
    }

    val listener = object : NsdManager.DiscoveryListener {
        override fun onDiscoveryStarted(serviceType: String) = Unit
        override fun onDiscoveryStopped(serviceType: String) = Unit
        override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) { close() }
        override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
        override fun onServiceFound(info: NsdServiceInfo) {
            synchronized(resolveQueue) { resolveQueue.addLast(info) }
            resolveNext()
        }
        override fun onServiceLost(info: NsdServiceInfo) {
            found.entries.removeIf { it.value.name == info.serviceName || it.key == info.serviceName }
            publish()
        }
    }
    publish()
    nsd.discoverServices("_mass._tcp", NsdManager.PROTOCOL_DNS_SD, listener)
    awaitClose { runCatching { nsd.stopServiceDiscovery(listener) } }
}
