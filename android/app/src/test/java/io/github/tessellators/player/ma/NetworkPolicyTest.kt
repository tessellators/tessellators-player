package io.github.tessellators.player.ma

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same list as desktop/test/netpolicy.test.mjs. */
class NetworkPolicyTest {
    private val cases = Json.parseToJsonElement(File("../../testdata/address-rule.json").readText()).jsonObject
    private fun wrong(key: String, allowed: Boolean) = cases.getValue(key).jsonArray.map { it.jsonPrimitive.content }
        .filter { (NetworkPolicy.check(it) == NetworkPolicy.Verdict.Ok) != allowed }

    @Test
    fun allowedAddresses() = assertEquals(emptyList<String>(), wrong("allowed", allowed = true))

    @Test
    fun refusedAddresses() = assertEquals(emptyList<String>(), wrong("refused", allowed = false))
}
