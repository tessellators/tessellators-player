package io.github.tessellators.player.ma

import io.github.tessellators.player.Strings
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ErrorTextTest {
    @Test
    fun `every code gets plain sentences, never the raw text`() {
        for (code in (0..26) + 999) {
            val text = Strings[errorText(MaClient.MaException(code, "E$code: Traceback (most recent call last)"))]
            assertFalse("code $code: $text", Regex("\\d|Traceback|error", RegexOption.IGNORE_CASE).containsMatchIn(text))
            assertTrue("code $code: $text", text.contains(". "))
        }
    }

    @Test
    fun `an unknown error does not show its message`() {
        assertFalse(Strings[errorText(IllegalStateException("null cannot be cast"))].contains("cast"))
    }

    @Test
    fun `both apps say the same`() {
        val desktop = java.io.File("../../desktop/src/renderer/src/ma/errors.ts").readText().replace("\\'", "'")
        for (code in 1..26) assertTrue("code $code", desktop.contains(Strings[errorText(MaClient.MaException(code, ""))]))
        assertTrue(desktop.contains(Strings[errorText(NotConnected(""))]))
    }
}
