package io.github.tessellators.player.ma

import org.junit.Assert.assertEquals
import org.junit.Test

class JumpTest {
    @Test
    fun `a jump stays inside the episode`() {
        assertEquals(57.0, jumpTarget(42.0, SKIP_SECONDS, 1800.0), 0.0)
        assertEquals(27.0, jumpTarget(42.0, -SKIP_SECONDS, 1800.0), 0.0)
        assertEquals(0.0, jumpTarget(6.0, -SKIP_SECONDS, 1800.0), 0.0)
        assertEquals(1799.0, jumpTarget(1795.0, SKIP_SECONDS, 1800.0), 0.0)
    }
}
