package io.github.tessellators.player.ma

import kotlin.math.roundToInt
import kotlinx.serialization.KSerializer
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive

/**
 * Reads a whole number that Music Assistant may send as a decimal, such as a
 * duration of 303.0 seconds from some providers. Rounds to the nearest Int
 * instead of failing the whole message.
 */
object LenientIntSerializer : KSerializer<Int> {
    override val descriptor = PrimitiveSerialDescriptor("LenientInt", PrimitiveKind.INT)

    override fun deserialize(decoder: Decoder): Int {
        if (decoder !is JsonDecoder) return decoder.decodeInt()
        val p = decoder.decodeJsonElement() as? JsonPrimitive ?: return 0
        return p.content.toIntOrNull() ?: p.content.toDoubleOrNull()?.takeIf { it.isFinite() }?.roundToInt() ?: 0
    }

    override fun serialize(encoder: Encoder, value: Int) = encoder.encodeInt(value)
}
