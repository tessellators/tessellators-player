package io.github.tessellators.player.ui.theme

import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.materialkolor.DynamicMaterialExpressiveTheme
import com.materialkolor.PaletteStyle
import io.github.tessellators.player.R

/**
 * Native on Android: Material 3 expressive components and type scale, with two things of our own.
 * The colour scheme is built from the current cover (Content style, like Android's media
 * controls), and the type is Inter, as in the desktop app.
 */

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun inter(weight: Int) = Font(
    R.font.inter,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val Inter = FontFamily(inter(400), inter(500), inter(600), inter(700))

private val base = Typography()
/** The scale's letter spacing is made for Roboto; Inter is already spaced for text sizes. */
private fun TextStyle.inter() = copy(fontFamily = Inter, letterSpacing = 0.sp)

/** The three smallest styles are raised to 14 sp, so no text in the app is smaller. */
private fun TextStyle.atLeast14() = inter().copy(fontSize = 14.sp, lineHeight = 20.sp)

/** The Material 3 type scale, set in Inter. */
val AppTypography = Typography(
    displayLarge = base.displayLarge.inter(),
    displayMedium = base.displayMedium.inter(),
    displaySmall = base.displaySmall.inter(),
    headlineLarge = base.headlineLarge.inter().copy(fontWeight = FontWeight.SemiBold),
    headlineMedium = base.headlineMedium.inter().copy(fontWeight = FontWeight.SemiBold),
    headlineSmall = base.headlineSmall.inter().copy(fontWeight = FontWeight.SemiBold),
    titleLarge = base.titleLarge.inter().copy(fontWeight = FontWeight.SemiBold),
    titleMedium = base.titleMedium.inter().copy(fontWeight = FontWeight.SemiBold),
    titleSmall = base.titleSmall.inter(),
    bodyLarge = base.bodyLarge.inter(),
    bodyMedium = base.bodyMedium.inter(),
    bodySmall = base.bodySmall.atLeast14(),
    labelLarge = base.labelLarge.inter(),
    labelMedium = base.labelMedium.atLeast14(),
    labelSmall = base.labelSmall.atLeast14(),
)

/** Gold for hi-res, the one colour that does not come from the cover; darker on light surfaces. */
val HiResGold @Composable get() = if (MaterialTheme.colorScheme.surface.luminance() > 0.5f) Color(0xFF8A5A00) else Color(0xFFE8C46A)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun AppTheme(seedArgb: Int, dark: Boolean, content: @Composable () -> Unit) {
    DynamicMaterialExpressiveTheme(
        seedColor = Color(seedArgb),
        isDark = dark,
        style = PaletteStyle.Content,
        typography = AppTypography,
        content = content,
    )
}

/** Shorthand for the current scheme. */
val scheme @Composable get() = MaterialTheme.colorScheme
