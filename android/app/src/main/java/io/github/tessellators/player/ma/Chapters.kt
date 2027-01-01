package io.github.tessellators.player.ma

import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonTransformingSerializer

/** Authors and narrators: artists when Music Assistant knows them, else plain names. Only the names are kept. */
object NamesSerializer : JsonTransformingSerializer<List<String>>(ListSerializer(String.serializer())) {
    override fun transformDeserialize(element: JsonElement): JsonElement = JsonArray(
        (element as? JsonArray).orEmpty().map { if (it is JsonObject) it["name"] else it }.filter { it is JsonPrimitive && it !is JsonNull }.filterNotNull()
    )
}

/** In the order of the book, whatever order the server sent. */
fun MediaItem.chapters(): List<Chapter> = metadata?.chapters.orEmpty().sortedBy { it.start }

/** Where chapter [i] ends: its own end, else the next one's start, else the end of the book. */
fun chapterEnd(list: List<Chapter>, i: Int, duration: Double): Double = list[i].end ?: list.getOrNull(i + 1)?.start ?: duration

/** Index of the chapter at this position, -1 before the first one. */
fun chapterAt(list: List<Chapter>, seconds: Double): Int = list.indexOfLast { it.start <= seconds }
