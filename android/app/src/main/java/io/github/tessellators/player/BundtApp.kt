package io.github.tessellators.player

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import io.github.tessellators.player.data.Updates
import io.github.tessellators.player.ma.MaRepository
import io.github.tessellators.player.ui.AppState
import io.github.tessellators.player.ui.SavedNav

class PlayerApp : Application(), SingletonImageLoader.Factory {
    lateinit var repo: MaRepository
        private set
    lateinit var updates: Updates
        private set
    lateinit var nav: AppState
        private set

    override fun onCreate() {
        super.onCreate()
        repo = MaRepository(this)
        nav = AppState { repo.savePlace(it.encode()) }
        repo.onServerGone = nav::forgetPlaces
        repo.boot { nav.restore(SavedNav.decode(it)) }
        updates = Updates(this)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader =
        ImageLoader.Builder(context)
            .components {
                add(OkHttpNetworkFetcherFactory())
                debugImageDecoders()
            }
            .crossfade(250)
            .build()
}
