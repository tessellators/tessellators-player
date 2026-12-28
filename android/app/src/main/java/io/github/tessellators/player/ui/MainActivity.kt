package io.github.tessellators.player.ui

import android.content.ComponentName
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.mutableStateOf
import androidx.core.content.ContextCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import io.github.tessellators.player.PlayerApp
import io.github.tessellators.player.playback.PlaybackService

@UnstableApi
class MainActivity : ComponentActivity() {
    private var controller: ListenableFuture<MediaController>? = null
    private val localNetwork = mutableStateOf(true)

    private val askLocalNetwork = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        localNetwork.value = granted
        if (granted) (application as PlayerApp).repo.reconnectNow()
    }

    private fun checkLocalNetwork() {
        localNetwork.value = Build.VERSION.SDK_INT < 37 ||
            ContextCompat.checkSelfPermission(this, LOCAL_NETWORK) == PackageManager.PERMISSION_GRANTED
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(0), navigationBarStyle = SystemBarStyle.dark(0))
        super.onCreate(savedInstanceState)
        checkLocalNetwork()
        val repo = (application as PlayerApp).repo
        setContent {
            PlayerApp(repo, (application as PlayerApp).updates, (application as PlayerApp).nav, localNetworkGranted = localNetwork.value, requestLocalNetwork = { askLocalNetwork.launch(LOCAL_NETWORK) })
        }
    }

    override fun onStart() {
        super.onStart()
        checkLocalNetwork()
        (application as PlayerApp).repo.reconnectNow()
        (application as PlayerApp).updates.onForeground()
        // Connecting a controller starts the media session, which feeds the notification,
        // lock screen and Quick Settings player.
        controller = MediaController.Builder(this, SessionToken(this, ComponentName(this, PlaybackService::class.java))).buildAsync()
    }

    override fun onStop() {
        (application as PlayerApp).updates.onBackground()
        controller?.let { MediaController.releaseFuture(it) }
        controller = null
        super.onStop()
    }

    companion object {
        const val LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK"
    }
}
