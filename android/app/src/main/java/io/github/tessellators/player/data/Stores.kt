package io.github.tessellators.player.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.annotation.StringRes
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import io.github.tessellators.player.R
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.coroutines.flow.first

private val Context.prefs: DataStore<Preferences> by preferencesDataStore(name = "settings")

/**
 * The Music Assistant token, encrypted with an AES-256-GCM key that lives in the Android
 * Keystore (hardware-backed, StrongBox when the phone has it) and can never be exported.
 * Only the ciphertext is stored, and app data is excluded from every backup and transfer.
 */
class SecureTokenStore(private val context: Context) {
    private val alias = "ma-token"
    private val key = stringPreferencesKey("token_enc")

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(alias, null) as? SecretKey)?.let { return it }
        fun generate(strongBox: Boolean): SecretKey {
            val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            gen.init(
                KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setIsStrongBoxBacked(strongBox)
                    .build()
            )
            return gen.generateKey()
        }
        return try {
            generate(strongBox = true)
        } catch (_: Exception) {
            generate(strongBox = false) // emulators and phones without a StrongBox chip
        }
    }

    suspend fun save(token: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val enc = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        val blob = Base64.encodeToString(cipher.iv + enc, Base64.NO_WRAP)
        context.prefs.edit { it[key] = blob }
    }

    suspend fun load(): String? {
        val blob = context.prefs.data.first()[key] ?: return null
        return try {
            val raw = Base64.decode(blob, Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, raw, 0, 12))
            String(cipher.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8)
        } catch (_: Exception) {
            null // key gone (e.g. app data restored elsewhere): ask for the token again
        }
    }

    suspend fun clear() {
        context.prefs.edit { it.remove(key) }
        runCatching { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(alias) }
    }

    suspend fun has(): Boolean = context.prefs.data.first()[key] != null
}

/** Plain settings: nothing secret. */
class SettingsStore(private val context: Context) {
    private val serverKey = stringPreferencesKey("server_url")
    private val serverIdKey = stringPreferencesKey("server_id")
    private val playerKey = stringPreferencesKey("selected_player")
    private val themeKey = stringPreferencesKey("theme")
    private val recentKey = stringPreferencesKey("recent_searches")
    private val placeKey = stringPreferencesKey("last_place")

    suspend fun serverUrl(): String = context.prefs.data.first()[serverKey] ?: DEFAULT_SERVER
    suspend fun setServerUrl(url: String) = context.prefs.edit { it[serverKey] = url }
    /** The server that last accepted the token; on plain http another one must be confirmed first. */
    suspend fun serverId(): String? = context.prefs.data.first()[serverIdKey]
    suspend fun setServerId(id: String?) = context.prefs.edit { if (id == null) it.remove(serverIdKey) else it[serverIdKey] = id }
    suspend fun selectedPlayer(): String? = context.prefs.data.first()[playerKey]
    suspend fun setSelectedPlayer(id: String) = context.prefs.edit { it[playerKey] = id }
    suspend fun theme(): AppThemeMode = AppThemeMode.parse(context.prefs.data.first()[themeKey])
    suspend fun setTheme(mode: AppThemeMode) = context.prefs.edit { it[themeKey] = mode.key }
    /** Last searches, one per line, only on this phone (app data is excluded from backups). */
    suspend fun recentSearches(): List<String> =
        context.prefs.data.first()[recentKey]?.split('\n')?.filter { it.isNotBlank() }?.take(8) ?: emptyList()
    suspend fun setRecentSearches(list: List<String>) = context.prefs.edit {
        if (list.isEmpty()) it.remove(recentKey) else it[recentKey] = list.joinToString("\n")
    }
    /** The last screen and how lists are shown, only on this phone. */
    suspend fun lastPlace(): String? = context.prefs.data.first()[placeKey]
    suspend fun setLastPlace(json: String) = context.prefs.edit { it[placeKey] = json }

    companion object {
        /** No default: the server is found on the network or typed in by the user. */
        const val DEFAULT_SERVER = ""
    }
}

/** Theme setting, the same three choices as on the desktop. */
enum class AppThemeMode(val key: String, @param:StringRes val label: Int) {
    System("system", R.string.theme_system), Light("light", R.string.theme_light), Dark("dark", R.string.theme_dark);

    companion object {
        fun parse(v: String?) = entries.firstOrNull { it.key == v } ?: System
    }
}
