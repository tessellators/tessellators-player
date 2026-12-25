package io.github.tessellators.player.ui

import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.enableEdgeToEdge
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ShortNavigationBar
import androidx.compose.material3.ShortNavigationBarItem
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import io.github.tessellators.player.R
import io.github.tessellators.player.data.AppThemeMode
import io.github.tessellators.player.data.Updates
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MediaItem
import io.github.tessellators.player.ma.NowPlaying
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.Artwork
import io.github.tessellators.player.ui.theme.AppTheme
import kotlinx.coroutines.delay

enum class Tab { Now, Search, Library }

/** A page opened from Search or Library: an album, playlist, artist or show. */
data class DetailRef(val kind: String, val item: MediaItem)

/** One action in a long-press / "more" sheet. */
data class Action(@param:StringRes val label: Int, @param:DrawableRes val icon: Int, val run: () -> Unit)
/** [kind] names the type of item where it has no line of its own. */
data class ActionSheet(val title: String, val subtitle: String?, val artUrl: String?, val actions: List<Action>, @param:StringRes val kind: Int? = null)

class AppState {
    var tab by mutableStateOf(Tab.Now)
    val stacks: Map<Tab, SnapshotStateList<DetailRef>> = mapOf(Tab.Search to mutableStateListOf(), Tab.Library to mutableStateListOf())
    var sheet by mutableStateOf<ActionSheet?>(null)
    var updateDot by mutableStateOf(false)
    var playOn by mutableStateOf(false)
    var queue by mutableStateOf(false)
    var settings by mutableStateOf(false)

    fun open(ref: DetailRef, on: Tab? = null) {
        val t = on ?: if (tab == Tab.Search) Tab.Search else Tab.Library
        tab = t
        stacks.getValue(t).add(ref)
    }
}

@Composable
fun PlayerApp(repo: MaRepository, updates: Updates, localNetworkGranted: Boolean, requestLocalNetwork: () -> Unit) {
    val s by repo.state.collectAsStateWithLifecycle()
    val app = remember { AppState() }
    val snack = remember { SnackbarHostState() }
    val res = LocalResources.current
    LaunchedEffect(res) { repo.messages.collect { snack.showSnackbar(it.text(res)) } }

    val dark = when (s.theme) {
        AppThemeMode.Light -> false
        AppThemeMode.Dark -> true
        AppThemeMode.System -> isSystemInDarkTheme()
    }
    // status and navigation bar icons follow the theme
    val activity = LocalActivity.current as? ComponentActivity
    LaunchedEffect(dark) {
        val bars = if (dark) SystemBarStyle.dark(0) else SystemBarStyle.light(0, 0)
        activity?.enableEdgeToEdge(statusBarStyle = bars, navigationBarStyle = bars)
    }

    AppTheme(s.accent, dark) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Box(Modifier.fillMaxSize()) {
                val needsSetup = !s.hasToken || s.status == MaClient.Status.AuthFailed || s.verifying
                when {
                    !localNetworkGranted -> LocalNetworkScreen(requestLocalNetwork)
                    needsSetup -> SetupScreen(repo, s)
                    app.settings -> {
                        BackHandler { app.settings = false }
                        SettingsScreen(repo, s, updates) { app.settings = false }
                    }
                    else -> Shell(repo, updates, app)
                }
                SnackbarHost(snack, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 150.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Shell(repo: MaRepository, updates: Updates, app: AppState) {
    val s by repo.state.collectAsStateWithLifecycle()
    val u by updates.state.collectAsStateWithLifecycle()
    LaunchedEffect(u.offered) { app.updateDot = u.offered != null }
    // re-read the extrapolated position while something plays and the app is on screen
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var tick by remember { mutableIntStateOf(0) }
    val np = remember(s, tick) { repo.nowPlaying(s) }
    LaunchedEffect(np.playing, lifecycle) {
        if (np.playing) lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(500)
                tick++
            }
        }
    }

    BackHandler(enabled = app.tab != Tab.Now || app.stacks.values.any { it.isNotEmpty() }) {
        val stack = app.stacks[app.tab]
        if (stack != null && stack.isNotEmpty()) stack.removeAt(stack.lastIndex) else app.tab = Tab.Now
    }

    Column(Modifier.fillMaxSize()) {
        // asked once after setup; then an update card while one is offered
        if (s.status == MaClient.Status.Connected) UpdateNotices(updates, u)
        Box(Modifier.weight(1f)) {
            AnimatedContent(app.tab, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "tab") { tab ->
                when (tab) {
                    Tab.Now -> NowPlayingScreen(repo, np, app)
                    Tab.Search -> BrowseHost(repo, app, Tab.Search) { SearchScreen(repo, app) }
                    Tab.Library -> BrowseHost(repo, app, Tab.Library) { LibraryScreen(repo, app) }
                }
            }
            if (s.status == MaClient.Status.Connecting || s.status == MaClient.Status.Disconnected || s.status == MaClient.Status.Authenticating) {
                Surface(
                    Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 8.dp),
                    shape = RoundedCornerShape(50), color = MaterialTheme.colorScheme.inverseSurface, tonalElevation = 3.dp,
                ) {
                    Text(
                        when {
                            // a .local name often doesn't resolve or answer on a phone
                            s.status == MaClient.Status.Disconnected && Regex("^https?://[^/:]+\\.local(:|/|$)", RegexOption.IGNORE_CASE).containsMatchIn(s.serverUrl) ->
                                stringResource(R.string.banner_local)
                            s.status == MaClient.Status.Disconnected -> stringResource(R.string.banner_reconnecting)
                            else -> stringResource(R.string.banner_connecting)
                        },
                        style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
            }
        }
        if (app.tab != Tab.Now && np.title != null) MiniPlayer(repo, np) { app.tab = Tab.Now }
        ShortNavigationBar {
            listOf(Triple(Tab.Now, stringResource(R.string.tab_now), R.drawable.ic_disc_3), Triple(Tab.Search, stringResource(R.string.tab_search), R.drawable.ic_search), Triple(Tab.Library, stringResource(R.string.tab_library), R.drawable.ic_library))
                .forEach { (t, label, icon) ->
                    ShortNavigationBarItem(
                        selected = app.tab == t,
                        onClick = {
                            // the open tab again goes back to its top
                            if (app.tab == t) app.stacks[t]?.clear()
                            app.tab = t
                        },
                        icon = { AppIcon(icon, null) },
                        label = { Text(label) },
                    )
                }
        }
    }

    app.sheet?.let { ActionSheetView(it) { app.sheet = null } }
    if (app.playOn) PlayOnSheet(repo, s) { app.playOn = false }
    if (app.queue) QueueSheet(repo, s, app) { app.queue = false }
}

@Composable
private fun BrowseHost(repo: MaRepository, app: AppState, tab: Tab, root: @Composable () -> Unit) {
    val stack = app.stacks.getValue(tab)
    val top = stack.lastOrNull()
    if (top == null) root() else DetailScreen(repo, app, top) { stack.removeAt(stack.lastIndex) }
}

/** What is playing, above the navigation bar on Search and Library. Tap opens the player. */
@Composable
private fun MiniPlayer(repo: MaRepository, np: NowPlaying, open: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Surface(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp).clip(RoundedCornerShape(24.dp)).clickable(onClick = open),
        color = c.surfaceContainerHigh,
    ) {
        Column {
            Row(Modifier.padding(start = 8.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Artwork(np.imageUrl?.replace(Regex("size=\\d+"), "size=160"), Modifier.size(48.dp), RoundedCornerShape(16.dp))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(np.title.orEmpty(), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(np.subtitle.orEmpty(), style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = { repo.playPause() }, modifier = Modifier.size(56.dp)) {
                    AppIcon(if (np.playing) R.drawable.ic_pause_filled else R.drawable.ic_play_filled, if (np.playing) stringResource(R.string.action_pause) else stringResource(R.string.action_play), Modifier.size(28.dp))
                }
            }
            val frac = if (np.durationSec > 0) (np.elapsedSec / np.durationSec).toFloat().coerceIn(0f, 1f) else 0f
            Box(Modifier.fillMaxWidth().height(2.dp).background(c.surfaceContainerHighest)) {
                Box(Modifier.fillMaxWidth(frac).height(2.dp).background(c.primary))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ActionSheetView(sheet: ActionSheet, dismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        ListItem(
            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
            leadingContent = { Artwork(sheet.artUrl, Modifier.size(56.dp), RoundedCornerShape(8.dp)) },
            headlineContent = { Text(sheet.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis) },
            supportingContent = (sheet.subtitle ?: sheet.kind?.let { stringResource(it) })?.let { { Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis) } },
        )
        LazyColumn(Modifier.padding(bottom = 16.dp)) {
            items(sheet.actions) { a ->
                ListItem(
                    modifier = Modifier.clickable { dismiss(); a.run() },
                    colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                    leadingContent = { AppIcon(a.icon, null) },
                    headlineContent = { Text(stringResource(a.label)) },
                )
            }
        }
    }
}
