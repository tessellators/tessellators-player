package io.github.tessellators.player.ma

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

/** Servers send some whole numbers as decimals; that once crashed the app with "Failed to parse literal '303.0'". */
class LenientIntTest {
    @Serializable
    private data class Track(@Serializable(with = LenientIntSerializer::class) val duration: Int? = null)

    private fun read(value: String) = Json.decodeFromString<Track>("""{"duration":$value}""").duration

    @Test
    fun decimals() {
        assertEquals(303, read("303.0"))
        assertEquals(303, read("302.5"))
        assertEquals(302, read("302.4"))
        assertEquals(303, read("\"303.0\""))
        assertEquals(1200, read("1.2e3"))
    }

    @Test
    fun wholeNumbersAndNothing() {
        assertEquals(303, read("303"))
        assertEquals(-1, read("-1"))
        assertEquals(null, read("null"))
        assertEquals(0, read("\"abc\""))
        assertEquals(0, read("{}"))
    }
}
