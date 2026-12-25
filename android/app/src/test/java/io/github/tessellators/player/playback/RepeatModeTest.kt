package io.github.tessellators.player.playback

import androidx.media3.common.Player
import org.junit.Assert.assertEquals
import org.junit.Test

class RepeatModeTest {
    @Test
    fun `every repeat mode maps to Music Assistant's own`() {
        assertEquals("off", maRepeatMode(Player.REPEAT_MODE_OFF))
        assertEquals("one", maRepeatMode(Player.REPEAT_MODE_ONE))
        assertEquals("all", maRepeatMode(Player.REPEAT_MODE_ALL))
    }
}
