package io.github.tessellators.player

import java.io.File

/** The app's texts as the unit tests see them: `res/values/strings.xml`, by resource name or id. */
object Strings {
    private val all = Regex("""<string name="(\w+)">(.*?)</string>""", RegexOption.DOT_MATCHES_ALL)
        .findAll(File("src/main/res/values/strings.xml").readText())
        .associate { it.groupValues[1] to it.groupValues[2].replace("\\'", "'").replace("\\\"", "\"").replace("&amp;", "&") }

    operator fun get(name: String) = all.getValue(name)
    operator fun get(id: Int) = get(R.string::class.java.fields.first { it.getInt(null) == id }.name)
}
