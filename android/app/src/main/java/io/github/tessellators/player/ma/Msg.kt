package io.github.tessellators.player.ma

import android.content.res.Resources
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource

/** A text for the user from code that is not a screen: which text, and the names to fill in. */
data class Msg(@param:StringRes val id: Int, val args: List<String> = emptyList()) {
    constructor(@StringRes id: Int, vararg args: String) : this(id, args.toList())

    fun text(res: Resources): String = res.getString(id, *args.toTypedArray())
}

@Composable
fun Msg.text(): String = stringResource(id, *args.toTypedArray())
