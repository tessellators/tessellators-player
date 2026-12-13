package io.github.tessellators.player

import coil3.ComponentRegistry
import coil3.svg.SvgDecoder

/** Debug builds only: the mock server's generated covers are SVG. Real MA serves JPEG/PNG. */
fun ComponentRegistry.Builder.debugImageDecoders() {
    add(SvgDecoder.Factory())
}
