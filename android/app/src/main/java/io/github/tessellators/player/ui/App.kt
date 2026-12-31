package io.github.tessellators.player.ui

import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.enableEdgeToEdge
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ShortNavigationBar
import androidx.compose.material3.ShortNavigationBarItem
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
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
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.NowPlaying
import io.github.tessellators.player.ma.SKIP_SECONDS
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.Artwork
import io.github.tessellators.player.ui.components.FitLabel
import io.github.tessellators.player.ui.theme.AppTheme
import kotlinx.coroutines.delay

/** One action in a long-press / "more" sheet. */
data class Action(@param:StringRes val label: Int, @param:DrawableRes val icon: Int, val run: () -> Unit)
/** [kind] names the type of item where it has no line of its own. */
data class ActionSheet(val title: String, val subtitle: String?, val artUrl: String?, val actions: List<Action>, @param:StringRes val kind: Int? = null)

private enum class Top { Shell, Settings, Setup, Network }

/** One step into a page, or back out of it: a short slide the way you go, with a fade. */
private fun step(deeper: Boolean): ContentTransform {
    val way = if (deeper) 1 else -1
    return (fadeIn(tween(180)) + slideInHorizontally(tween(180)) { way * it / 12 }) togetherWith
        (fadeOut(tween(120)) + slideOutHorizontally(tween(180)) { -way * it / 12 })
}

@Composable
fun PlayerApp(repo: MaRepository, updates: Updates, app: AppState, localNetworkGranted: Boolean, requestLocalNetwork: () -> Unit) {
    val s by repo.state.collectAsStateWithLifecycle()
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
                val top = when {
                    !localNetworkGranted -> Top.Network
                    !s.hasToken || s.status == MaClient.Status.AuthFailed || s.verifying -> Top.Setup
                    app.settings -> Top.Settings
                    else -> Top.Shell
                }
                AnimatedContent(top, transitionSpec = { step(targetState > initialState) }, label = "top") { t ->
                    when (t) {
                        Top.Network -> LocalNetworkScreen(requestLocalNetwork)
                        Top.Setup -> SetupScreen(repo, s)
                        Top.Settings -> {
                            BackHandler(enabled = app.settings) { app.settings = false }
                            SettingsScreen(repo, s, updates) { app.settings = false }
                        }
                        Top.Shell -> Shell(repo, updates, app)
                    }
                }
                SnackbarHost(snack, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 150.dp)) { Snackbar(it, shape = RoundedCornerShape(16.dp)) }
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

    BackHandler(enabled = app.canGoBack) { app.back() }

    Column(Modifier.fillMaxSize()) {
        Box(Modifier.weight(1f)) {
            AnimatedContent(
                app.tab, label = "tab",
                // the player comes up from the bottom, where the mini player was, and goes back there
                transitionSpec = {
                    val open = targetState == Tab.Now
                    val close = initialState == Tab.Now
                    (fadeIn(tween(180)) + slideInVertically(tween(180)) { if (open) it / 12 else 0 }) togetherWith
                        (fadeOut(tween(120)) + slideOutVertically(tween(180)) { if (close) it / 12 else 0 })
                },
            ) { tab ->
                when (tab) {
                    Tab.Now -> NowPlayingScreen(repo, np, app)
                    Tab.Search -> BrowseHost(repo, app, Tab.Search) { SearchScreen(repo, app) }
                    Tab.Library -> BrowseHost(repo, app, Tab.Library) { LibraryScreen(repo, app) }
                }
            }
        }
        ConnectionNotice(s) { app.settings = true }
        // asked once after setup; then an update card while one is offered
        if (s.status == MaClient.Status.Connected) UpdateNotices(updates, u)
        if (app.tab != Tab.Now && np.title != null) MiniPlayer(repo, np) { app.select(Tab.Now) }
        // the bar has the colour of the screen, so nothing cuts through the cover's colours
        ShortNavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
            listOf(Triple(Tab.Now, stringResource(R.string.tab_now), R.drawable.ic_disc_3), Triple(Tab.Search, stringResource(R.string.tab_search), R.drawable.ic_search), Triple(Tab.Library, stringResource(R.string.tab_library), R.drawable.ic_library))
                .forEach { (t, label, icon) ->
                    ShortNavigationBarItem(
                        selected = app.tab == t,
                        onClick = { app.select(t) },
                        icon = { AppIcon(icon, null) },
                        label = { FitLabel(label) },
                    )
                }
        }
    }

    app.sheet?.let { ActionSheetView(it) { app.sheet = null } }
    if (app.playOn) PlayOnSheet(repo, s) { app.playOn = false }
    if (app.queue) QueueSheet(repo, s, app) { app.queue = false }
}

/** Says that the server is out of reach, but not for the moment every start takes. Tap for Settings. */
@Composable
private fun ConnectionNotice(s: MaState, openSettings: () -> Unit) {
    val away = s.status == MaClient.Status.Connecting || s.status == MaClient.Status.Disconnected || s.status == MaClient.Status.Authenticating
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(away) {
        if (away) delay(1500)
        shown = away
    }
    if (!shown) return
    val c = MaterialTheme.colorScheme
    Surface(onClick = openSettings, shape = RoundedCornerShape(16.dp), color = c.inverseSurface, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                when {
                    // a .local name often doesn't resolve or answer on a phone
                    s.status == MaClient.Status.Disconnected && Regex("^https?://[^/:]+\\.local(:|/|$)", RegexOption.IGNORE_CASE).containsMatchIn(s.serverUrl) ->
                        stringResource(R.string.banner_local)
                    s.status == MaClient.Status.Disconnected -> stringResource(R.string.banner_reconnecting)
                    else -> stringResource(R.string.banner_connecting)
                },
                style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(12.dp))
            AppIcon(R.drawable.ic_settings, stringResource(R.string.settings), Modifier.size(20.dp))
        }
    }
}

@Composable
private fun BrowseHost(repo: MaRepository, app: AppState, tab: Tab, root: @Composable () -> Unit) {
    val pages = app.place.pages(tab)
    AnimatedContent(pages, transitionSpec = { step(targetState.size >= initialState.size) }, contentKey = { it.size to it.lastOrNull() }, label = "page") { shown ->
        val top = shown.lastOrNull()
        if (top == null) root() else DetailScreen(repo, app, top) { app.back() }
    }
}

/** What is playing, above the navigation bar on Search and Library. Tap opens the player. */
@Composable
private fun MiniPlayer(repo: MaRepository, np: NowPlaying, open: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Surface(onClick = open, shape = RoundedCornerShape(24.dp), color = c.surfaceContainerHigh, modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp)) {
        Row(Modifier.padding(start = 8.dp, top = 8.dp, bottom = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Artwork(np.imageUrl?.replace(Regex("size=\\d+"), "size=160"), Modifier.size(48.dp), RoundedCornerShape(16.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(np.title.orEmpty(), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(np.subtitle.orEmpty(), style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (np.isEpisode) IconButton(onClick = { repo.seekBy(-SKIP_SECONDS) }, enabled = np.canSkip) {
                AppIcon(R.drawable.ic_back_15, stringResource(R.string.action_back_15), Modifier.size(28.dp))
            }
            // the position runs around the play button
            IconButton(onClick = { repo.playPause() }) {
                val progress = if (np.durationSec > 0) (np.elapsedSec / np.durationSec).toFloat().coerceIn(0f, 1f) else 0f
                CircularProgressIndicator(progress = { progress }, modifier = Modifier.size(40.dp).clearAndSetSemantics {}, strokeWidth = 2.dp, trackColor = c.surfaceContainerHighest, gapSize = 0.dp)
                AppIcon(if (np.playing) R.drawable.ic_pause_filled else R.drawable.ic_play_filled, if (np.playing) stringResource(R.string.action_pause) else stringResource(R.string.action_play), Modifier.size(20.dp))
            }
            if (np.isEpisode) IconButton(onClick = { repo.seekBy(SKIP_SECONDS) }, enabled = np.canSkip) {
                AppIcon(R.drawable.ic_forward_15, stringResource(R.string.action_forward_15), Modifier.size(28.dp))
            } else IconButton(onClick = { repo.next() }, enabled = np.player?.available == true) {
                AppIcon(R.drawable.ic_skip_forward_filled, stringResource(R.string.action_next), Modifier.size(24.dp))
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
