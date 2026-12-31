package io.github.tessellators.player.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ToggleButton
import androidx.compose.material3.ToggleButtonDefaults
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.tessellators.player.R
import io.github.tessellators.player.data.AppThemeMode
import io.github.tessellators.player.data.Updates
import io.github.tessellators.player.data.discoverServers
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import io.github.tessellators.player.ma.Msg
import io.github.tessellators.player.ma.NetworkPolicy
import io.github.tessellators.player.ma.text
import io.github.tessellators.player.ui.components.AppIcon
import io.github.tessellators.player.ui.components.BrandMark
import io.github.tessellators.player.ui.components.FitLabel
import io.github.tessellators.player.ui.components.Group
import io.github.tessellators.player.ui.components.GroupRow
import kotlinx.coroutines.launch

/** Android 17 asks before an app may talk to devices on the home network; say why first. */
@Composable
fun LocalNetworkScreen(request: () -> Unit) {
    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        AppIcon(R.drawable.ic_network, null, Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(24.dp))
        Text(stringResource(R.string.network_title), style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(12.dp))
        Text(
            stringResource(R.string.network_text),
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(32.dp))
        Button(onClick = request, modifier = Modifier.fillMaxWidth().height(56.dp)) { Text(stringResource(R.string.action_continue)) }
    }
}

/** First run, or after the token was rejected: the server address and a long-lived token. */
@Composable
fun SetupScreen(repo: MaRepository, s: MaState, onCancel: (() -> Unit)? = null) {
    var url by remember { mutableStateOf(s.serverUrl) }
    var token by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Msg?>(null) }
    val co = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    val context = LocalContext.current
    // Music Assistant servers announce themselves on the network; offer them instead of making
    // people type. Never filled in by itself: any device can announce a server, so the user picks one
    val found by remember { discoverServers(context) }.collectAsState(initial = emptyList())

    LaunchedEffect(s.status, s.verifying, busy) {
        if (busy && s.status == MaClient.Status.AuthFailed) { busy = false; error = s.statusDetail }
        if (busy && s.status == MaClient.Status.Connected) { busy = false; onCancel?.invoke() }
    }
    val rejected = s.status == MaClient.Status.AuthFailed && s.hasToken
    val shownError = error ?: if (rejected) s.statusDetail else null
    val canConnect = !busy && (token.isNotBlank() || (s.hasToken && !rejected))
    val connect = {
        if (canConnect) {
            error = null
            busy = true
            co.launch {
                try {
                    repo.saveConnection(url, token)
                    token = ""
                } catch (e: Exception) {
                    busy = false
                    // our own reasons (address rule) are plain; anything else comes from the phone's keystore
                    error = if (e is NetworkPolicy.AddressRejected) e.reason else Msg(R.string.error_token_not_saved)
                }
            }
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp)) {
        if (onCancel != null) {
            IconButton(onClick = onCancel, modifier = Modifier.padding(top = 4.dp)) { AppIcon(R.drawable.ic_arrow_left, stringResource(R.string.action_back)) }
        } else Spacer(Modifier.height(48.dp))
        Spacer(Modifier.height(24.dp))
        BrandMark()
        Spacer(Modifier.height(24.dp))
        Text(stringResource(R.string.setup_title), style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.setup_text), style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant)
        TextButton(onClick = { runCatching { uri.openUri(url.trimEnd('/') + "/#/settings/profile") } }, enabled = NetworkPolicy.check(url) == NetworkPolicy.Verdict.Ok, modifier = Modifier.padding(top = 8.dp)) {
            Text(stringResource(R.string.setup_open_profile))
            Spacer(Modifier.width(8.dp))
            AppIcon(R.drawable.ic_external_link, null, Modifier.size(18.dp))
        }
        if (found.isNotEmpty()) {
            Text(stringResource(R.string.setup_on_network), style = MaterialTheme.typography.labelLarge, color = c.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
            found.forEach { srv ->
                ListItem(
                    modifier = Modifier.clip(RoundedCornerShape(16.dp)).clickable { url = srv.url },
                    colors = ListItemDefaults.colors(containerColor = if (url == srv.url) c.secondaryContainer else Color.Transparent),
                    leadingContent = { AppIcon(R.drawable.ic_server, null) },
                    headlineContent = { Text(srv.name) },
                    supportingContent = { Text(srv.url) },
                )
            }
        } else {
            Text(stringResource(R.string.setup_looking), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp))
        }
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            url, { url = it }, label = { Text(stringResource(R.string.setup_address)) }, placeholder = { Text("http://homeassistant.local:8095") }, singleLine = true,
            leadingIcon = { AppIcon(R.drawable.ic_server, null) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, autoCorrectEnabled = false, imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            token, { token = it }, singleLine = true,
            label = { Text(if (s.hasToken && !rejected) stringResource(R.string.setup_token_stored) else stringResource(R.string.setup_token)) },
            leadingIcon = { AppIcon(R.drawable.ic_key_round, null) },
            visualTransformation = PasswordVisualTransformation(),
            // a password keyboard keeps the token out of suggestions and learned words
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { connect() }),
            isError = shownError != null,
            supportingText = shownError?.let { { Text(it.text()) } },
            modifier = Modifier.fillMaxWidth(),
        )
        val other = s.otherServer
        if (other != null && url.trim().trimEnd('/') == s.serverUrl) {
            OutlinedButton(
                onClick = { error = null; co.launch { repo.confirmServer(other) } },
                enabled = !busy && !s.verifying, modifier = Modifier.fillMaxWidth().padding(top = 16.dp).height(56.dp),
            ) { Text(stringResource(R.string.setup_confirm_server)) }
        }
        Spacer(Modifier.height(24.dp))
        Button(onClick = connect, enabled = canConnect, modifier = Modifier.fillMaxWidth().height(56.dp)) {
            Text(if (busy) stringResource(R.string.status_connecting) else stringResource(R.string.setup_connect))
        }
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.setup_vpn), style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        Spacer(Modifier.height(24.dp))
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun SettingsScreen(repo: MaRepository, s: MaState, updates: Updates, close: () -> Unit) {
    val u by updates.state.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf(false) }
    var confirmForget by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val co = rememberCoroutineScope()
    val c = MaterialTheme.colorScheme
    if (editing) {
        BackHandler { editing = false }
        SetupScreen(repo, s) { editing = false }
        return
    }
    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text(stringResource(R.string.settings)) },
            navigationIcon = { IconButton(onClick = close) { AppIcon(R.drawable.ic_arrow_left, stringResource(R.string.action_back)) } },
            colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
        )
        val status = when (s.status) {
            MaClient.Status.Connected -> stringResource(R.string.status_connected)
            MaClient.Status.AuthFailed -> stringResource(R.string.status_token_rejected)
            MaClient.Status.Stopped -> stringResource(R.string.status_not_connected)
            else -> stringResource(R.string.status_connecting)
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            Group(stringResource(R.string.music_assistant)) {
                GroupRow(
                    status, s.serverUrl, R.drawable.ic_server, onClick = { editing = true },
                    trailing = { Text(stringResource(R.string.settings_change), color = c.primary, style = MaterialTheme.typography.labelLarge) },
                )
                // only while there is something to reconnect
                if (s.status != MaClient.Status.Connected) GroupRow(stringResource(R.string.settings_reconnect), icon = R.drawable.ic_refresh_cw, onClick = { repo.reconnectNow() })
                if (s.localProviderIds.isNotEmpty()) GroupRow(
                    stringResource(if (s.syncing) R.string.library_rescanning else R.string.library_rescan), stringResource(R.string.settings_rescan_text), R.drawable.ic_library,
                    enabled = !s.syncing && s.status == MaClient.Status.Connected, onClick = { repo.rescanLocal() },
                )
            }
            Group(stringResource(R.string.settings_look)) {
                GroupRow(stringResource(R.string.settings_theme), stringResource(R.string.settings_theme_text), R.drawable.ic_palette, below = {
                    val modes = AppThemeMode.entries
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween)) {
                        modes.forEachIndexed { i, m ->
                            ToggleButton(
                                checked = s.theme == m, onCheckedChange = { repo.setTheme(m) },
                                modifier = Modifier.weight(1f).semantics { role = Role.RadioButton },
                                shapes = when (i) {
                                    0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
                                    modes.lastIndex -> ButtonGroupDefaults.connectedTrailingButtonShapes()
                                    else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
                                },
                                colors = ToggleButtonDefaults.colors(containerColor = c.surfaceContainerHighest),
                            ) { FitLabel(stringResource(m.label)) }
                        }
                    }
                })
            }
            UpdateSettings(updates, u)
            Group(stringResource(R.string.settings_data)) {
                GroupRow(stringResource(R.string.settings_forget), stringResource(R.string.settings_forget_text), R.drawable.ic_log_out, danger = true, onClick = { confirmForget = true })
                GroupRow(stringResource(R.string.settings_delete), stringResource(R.string.settings_delete_text), R.drawable.ic_trash_2, danger = true, onClick = { confirmDelete = true })
            }
            AboutSection()
        }
    }
    if (confirmForget) AlertDialog(
        onDismissRequest = { confirmForget = false },
        title = { Text(stringResource(R.string.settings_forget_title)) },
        text = { Text(stringResource(R.string.settings_forget_question)) },
        dismissButton = { TextButton(onClick = { confirmForget = false }) { Text(stringResource(R.string.action_cancel)) } },
        confirmButton = { TextButton(onClick = { co.launch { repo.forgetToken(); close() } }) { Text(stringResource(R.string.settings_forget_confirm), color = c.error) } },
    )
    if (confirmDelete) AlertDialog(
        onDismissRequest = { confirmDelete = false },
        title = { Text(stringResource(R.string.settings_delete_title)) },
        text = { Text(stringResource(R.string.settings_delete_question)) },
        dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.action_cancel)) } },
        confirmButton = { TextButton(onClick = { co.launch { repo.deleteAllData(context) } }) { Text(stringResource(R.string.settings_delete_confirm), color = c.error) } },
    )
}
