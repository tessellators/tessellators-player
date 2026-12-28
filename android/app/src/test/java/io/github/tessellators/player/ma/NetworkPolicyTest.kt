package io.github.tessellators.player.ma

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same lists as desktop/test/netpolicy.test.mjs and discovery.test.mjs. */
class NetworkPolicyTest {
    private val cases = Json.parseToJsonElement(File("../../testdata/address-rule.json").readText()).jsonObject
    private fun wrong(key: String, allowed: Boolean) = cases.getValue(key).jsonArray.map { it.jsonPrimitive.content }
        .filter { (NetworkPolicy.check(it) == NetworkPolicy.Verdict.Ok) != allowed }

    @Test
    fun allowedAddresses() = assertEquals(emptyList<String>(), wrong("allowed", allowed = true))

    @Test
    fun refusedAddresses() = assertEquals(emptyList<String>(), wrong("refused", allowed = false))

    @Test
    fun anotherServerNeedsConfirmationOnPlainHttp() {
        val http = "http://192.168.0.20:8095"
        assertEquals(false, NetworkPolicy.needsConfirmation(http, null, "a"))
        assertEquals(false, NetworkPolicy.needsConfirmation(http, "a", "a"))
        assertEquals(true, NetworkPolicy.needsConfirmation(http, "a", "b"))
        assertEquals(true, NetworkPolicy.needsConfirmation(http, "a", ""))
        assertEquals(false, NetworkPolicy.needsConfirmation("https://music.example.com", "a", "b"))
    }

    @Test
    fun announcedServers() {
        val found = Json.parseToJsonElement(File("../../testdata/discovery-rule.json").readText()).jsonObject.getValue("cases").jsonArray.map { it.jsonObject }
        fun text(c: JsonObject, key: String) = c.getValue(key).jsonPrimitive.contentOrNull
        val wrong = found.mapNotNull { c ->
            val got = NetworkPolicy.announcedUrl(text(c, "base"), text(c, "from")!!, c.getValue("port").jsonPrimitive.int)
            if (got == text(c, "url")) null else "${text(c, "name")}: $got"
        }
        assertEquals(emptyList<String>(), wrong)
    }
}
