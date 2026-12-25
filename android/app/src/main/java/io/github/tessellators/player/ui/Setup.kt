package io.github.tessellators.player.ui

import io.github.tessellators.player.data.Updates
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.tessellators.player.data.AppThemeMode
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lan
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import io.github.tessellators.player.data.discoverServers
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import io.github.tessellators.player.ma.MaClient
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ma.MaState
import kotlinx.coroutines.launch

@Composable
private fun BrandMark(size: Int = 56) = Box(
    Modifier.size(size.dp).clip(RoundedCornerShape((size * 0.3).dp))
        .background(Brush.linearGradient(listOf(Color(0xFF8B6CFF), Color(0xFFFF6FB1), Color(0xFFFFC36B)))),
)

/** Android 17 asks before an app may talk to devices on the home network; say why first. */
@Composable
fun LocalNetworkScreen(request: () -> Unit) {
    Column(
        Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(Icons.Rounded.Lan, null, Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(24.dp))
        Text("Allow the home network", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(12.dp))
        Text(
            "Music Assistant runs on your home network. Android asks before an app may reach devices there, also through a VPN. The app only talks to your Music Assistant server.",
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(32.dp))
        Button(onClick = request, modifier = Modifier.fillMaxWidth().height(56.dp)) { Text("Continue") }
    }
}

/** First run, or after the token was rejected: the server address and a long-lived token. */
@Composable
fun SetupScreen(repo: MaRepository, s: MaState, onCancel: (() -> Unit)? = null) {
    var url by remember { mutableStateOf(s.serverUrl) }
    var token by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val co = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    val c = MaterialTheme.colorScheme
    val context = LocalContext.current
    // Music Assistant servers announce themselves on the network; offer them instead of making people type
    val found by remember { discoverServers(context) }.collectAsState(initial = emptyList())
    LaunchedEffect(found) { if (url.isBlank() && found.size == 1) url = found.first().url }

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
                    error = e.message
                }
            }
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp)) {
        if (onCancel != null) {
            IconButton(onClick = onCancel, modifier = Modifier.padding(top = 4.dp)) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Back") }
        } else Spacer(Modifier.height(48.dp))
        Spacer(Modifier.height(24.dp))
        BrandMark()
        Spacer(Modifier.height(24.dp))
        Text("Connect to Music Assistant", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(8.dp))
        Text("Create a long-lived token in your Music Assistant profile and paste it here. It is stored encrypted by this phone's hardware keystore.", style = MaterialTheme.typography.bodyLarge, color = c.onSurfaceVariant)
        TextButton(onClick = { runCatching { uri.openUri(url.trimEnd('/') + "/#/settings/profile") } }, enabled = url.startsWith("http"), modifier = Modifier.padding(top = 8.dp)) {
            Text("Open my Music Assistant profile")
            Spacer(Modifier.width(8.dp))
            Icon(Icons.Rounded.OpenInNew, null, Modifier.size(18.dp))
        }
        if (found.isNotEmpty()) {
            Text("Found on your network", style = MaterialTheme.typography.labelLarge, color = c.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
            found.forEach { srv ->
                ListItem(
                    modifier = Modifier.clip(RoundedCornerShape(16.dp)).clickable { url = srv.url },
                    colors = ListItemDefaults.colors(containerColor = if (url == srv.url) c.secondaryContainer else Color.Transparent),
                    leadingContent = { Icon(Icons.Rounded.Dns, null) },
                    headlineContent = { Text(srv.name) },
                    supportingContent = { Text(srv.url) },
                )
            }
        } else {
            Text("Looking for Music Assistant on your network… You can also type its address.", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp))
        }
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            url, { url = it }, label = { Text("Server address") }, placeholder = { Text("http://homeassistant.local:8095") }, singleLine = true,
            leadingIcon = { Icon(Icons.Rounded.Dns, null) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, autoCorrectEnabled = false, imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            token, { token = it }, singleLine = true,
            label = { Text(if (s.hasToken && !rejected) "Token (leave empty to keep the stored one)" else "Token") },
            leadingIcon = { Icon(Icons.Rounded.Key, null) },
            visualTransformation = PasswordVisualTransformation(),
            // a password keyboard keeps the token out of suggestions and learned words
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { connect() }),
            isError = shownError != null,
            supportingText = shownError?.let { { Text(it) } },
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(24.dp))
        Button(onClick = connect, enabled = canConnect, modifier = Modifier.fillMaxWidth().height(56.dp)) {
            Text(if (busy) "Connecting…" else "Connect")
        }
        Spacer(Modifier.height(16.dp))
        Text("Away from home, connect through a VPN to your home network (for example Tailscale or WireGuard). Plain http is only allowed to home-network and VPN addresses.", style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        Spacer(Modifier.height(24.dp))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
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
        SetupScreen(repo, s) { editing = false }
        return
    }
    Column(Modifier.fillMaxSize()) {
        TopAppBar(
            title = { Text("Settings") },
            navigationIcon = { IconButton(onClick = close) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Back") } },
            colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
        )
        val status = when (s.status) {
            MaClient.Status.Connected -> "Connected"
            MaClient.Status.AuthFailed -> "Token rejected"
            MaClient.Status.Stopped -> "Not connected"
            else -> "Connecting…"
        }
        val tc = ListItemDefaults.colors(containerColor = Color.Transparent)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            ListItem(
                colors = tc, modifier = Modifier.clickable { editing = true },
                leadingContent = { Icon(Icons.Rounded.Dns, null) },
                headlineContent = { Text("Music Assistant") },
                supportingContent = { Text("${s.serverUrl} · $status") },
                trailingContent = { Text("Change", color = c.primary, style = MaterialTheme.typography.labelLarge) },
            )
            ListItem(
                colors = tc, modifier = Modifier.clickable { repo.reconnectNow() },
                leadingContent = { Icon(Icons.Rounded.Refresh, null) },
                headlineContent = { Text("Reconnect now") },
            )
            ListItem(
                colors = tc,
                leadingContent = { Icon(Icons.Rounded.Palette, null) },
                headlineContent = { Text("Theme") },
                supportingContent = {
                    val modes = AppThemeMode.entries
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                        modes.forEachIndexed { i, m ->
                            SegmentedButton(
                                selected = s.theme == m,
                                onClick = { repo.setTheme(m) },
                                shape = SegmentedButtonDefaults.itemShape(i, modes.size),
                            ) { Text(m.label) }
                        }
                    }
                },
            )
            ListItem(
                colors = tc, modifier = Modifier.clickable { confirmForget = !confirmForget },
                leadingContent = { Icon(Icons.AutoMirrored.Rounded.Logout, null, tint = c.error) },
                headlineContent = { Text("Forget token", color = c.error) },
                supportingContent = { Text("Deletes the token and its keystore key from this phone. Revoke it in Music Assistant too if the phone is lost.") },
            )
            if (confirmForget) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { confirmForget = false }) { Text("Cancel") }
                    TextButton(onClick = { co.launch { repo.forgetToken(); close() } }) { Text("Forget", color = c.error) }
                }
            }
            ListItem(
                colors = tc, modifier = Modifier.clickable { confirmDelete = true },
                leadingContent = { Icon(Icons.Rounded.DeleteForever, null, tint = c.error) },
                headlineContent = { Text("Delete all app data", color = c.error) },
                supportingContent = { Text("Deletes the token, the server address, recent searches and all settings from this phone.") },
            )
            if (confirmDelete) {
                AlertDialog(
                    onDismissRequest = { confirmDelete = false },
                    title = { Text("Delete all app data?") },
                    text = {
                        Text(
                            "This can't be undone. It deletes from this phone:\n\n" +
                                "• your Music Assistant token\n• the server address\n• recent searches\n• all settings and cached covers\n\n" +
                                "Your Music Assistant server and your music stay as they are. The app closes. Open it again to set it up.",
                        )
                    },
                    dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } },
                    confirmButton = { TextButton(onClick = { co.launch { repo.deleteAllData(context) } }) { Text("Delete all", color = c.error) } },
                )
            }
            UpdateSettings(updates, u)
            HorizontalDivider(Modifier.padding(16.dp))
            AboutSection(updates, u)
        }
    }
}
