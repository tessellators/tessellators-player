package io.github.tessellators.player.ma

import io.github.tessellators.player.R
import java.net.URI

/**
 * Where plain http is acceptable. Music Assistant on a home network usually has no TLS, so http is
 * allowed to hosts that only exist inside a home network or a private VPN, and https is required
 * everywhere else. This is the check Android's network security config cannot express.
 */
object NetworkPolicy {
    private val PRIVATE_V6 = Regex("^(f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):")

    sealed interface Verdict {
        data object Ok : Verdict
        data class Rejected(val reason: Msg) : Verdict
    }

    /** The address is not acceptable; [reason] is written for the user. */
    class AddressRejected(val reason: Msg) : IllegalArgumentException()

    fun check(url: String): Verdict {
        val uri = runCatching { URI(url.trim()) }.getOrNull()
            ?: return Verdict.Rejected(Msg(R.string.address_invalid))
        val scheme = uri.scheme?.lowercase()
        val host = uri.host ?: return Verdict.Rejected(Msg(R.string.address_no_host))
        return when (scheme) {
            "https" -> Verdict.Ok
            "http" -> if (isPrivateHost(host)) Verdict.Ok else Verdict.Rejected(Msg(R.string.address_needs_https, host))
            else -> Verdict.Rejected(Msg(R.string.address_scheme))
        }
    }

    fun isPrivateHost(rawHost: String): Boolean {
        val host = rawHost.trim('[', ']').lowercase()
        if (host == "localhost") return true
        if (listOf(".local", ".lan", ".home.arpa", ".internal", ".ts.net").any { host.endsWith(it) }) return true
        // IPv4 literals; a leading zero (010.0.0.1) can mean octal, so it is not accepted
        val parts = host.split('.')
        if (parts.size == 4 && parts.all { p -> p.toIntOrNull()?.let { it in 0..255 && it.toString() == p } == true }) {
            val (a, b) = parts.take(2).map { it.toInt() }
            return a == 10 || a == 127 ||
                (a == 172 && b in 16..31) ||
                (a == 192 && b == 168) ||
                (a == 169 && b == 254) ||
                (a == 100 && b in 64..127) // CGNAT range, used by VPNs such as Tailscale
        }
        // IPv6 literals: loopback, unique local (fc00::/7), link-local (fe80::/10); a short first
        // group such as fc:: is another network
        if (host.contains(':')) return host == "::1" || PRIVATE_V6.containsMatchIn(host)
        return false
    }
}
