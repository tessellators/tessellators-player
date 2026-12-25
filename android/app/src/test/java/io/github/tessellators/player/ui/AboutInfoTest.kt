package io.github.tessellators.player.ui

import io.github.tessellators.player.Strings
import org.junit.Assert.assertEquals
import org.junit.Test

class AboutInfoTest {
    @Test
    fun sentenceAndNotice() {
        assertEquals("Open source. Free for everyone.", Strings["about_open_source"])
        assertEquals("Built with agentic AI. No guarantee.", Strings["about_ai"])
    }

    @Test
    fun linksAreFixedAndInOrder() {
        val repo = "https://github.com/tessellators/tessellators-player"
        assertEquals(
            listOf(
                "Source code" to repo,
                "Release notes" to "$repo/releases",
                "Privacy policy" to "$repo/blob/main/PRIVACY.md",
                "Licence" to "$repo/blob/main/LICENSE",
                "Report a problem" to "$repo/issues",
            ),
            AboutInfo.LINKS.map { (label, url) -> Strings[label] to url },
        )
    }
}
