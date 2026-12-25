package io.github.tessellators.player.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * The app icon's mark (Prism Play): a play button cut into four tiles, the same shape and colours
 * as on the desktop (BrandMark.tsx). Deeper colours on light grounds, so no tile washes out.
 */
@Composable
fun BrandMark(size: Dp = 56.dp) {
    val c = MaterialTheme.colorScheme
    val light = c.surface.luminance() > 0.5f
    val tiles = listOf(
        floatArrayOf(4.1f, 2.1f, 4.1f, 10.5f, 11.4f, 6.3f) to if (light) Color(0xFF7450F0) else Color(0xFF8B6CFF),
        floatArrayOf(4.1f, 13.5f, 4.1f, 21.9f, 11.4f, 17.7f) to if (light) Color(0xFFE0357F) else Color(0xFFFF5FA2),
        floatArrayOf(14f, 7.8f, 14f, 16.2f, 21.3f, 12f) to if (light) Color(0xFFE85D00) else Color(0xFFFFC94D),
        floatArrayOf(5f, 12f, 12.3f, 16.2f, 12.3f, 7.8f) to c.onSurface,
    )
    Canvas(Modifier.size(size)) {
        val k = this.size.width / 24f
        for ((p, color) in tiles) {
            val path = Path().apply {
                moveTo(p[0] * k, p[1] * k)
                lineTo(p[2] * k, p[3] * k)
                lineTo(p[4] * k, p[5] * k)
                close()
            }
            drawPath(path, color, style = Fill)
            drawPath(path, color, style = Stroke(1.6f * k, join = StrokeJoin.Round))
        }
    }
}
