package io.github.tessellators.player.ma

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * The subset of Music Assistant 2.11 models (API schema 133) that this app uses.
 * Same shapes as the desktop app's ma/types.ts. Unknown fields are ignored.
 */

val MaJson = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    explicitNulls = false
    isLenient = true
}

@Serializable
data class ServerInfo(
    @SerialName("server_id") val serverId: String = "",
    @SerialName("server_version") val serverVersion: String = "",
    @SerialName("schema_version") val schemaVersion: Int = 0,
    @SerialName("base_url") val baseUrl: String = "",
)

@Serializable
data class MediaItemImage(
    val type: String = "thumb",
    val path: String = "",
    val provider: String = "",
    @SerialName("remotely_accessible") val remotelyAccessible: Boolean = false,
    @SerialName("proxy_id") val proxyId: String? = null,
)

@Serializable
data class AudioFormat(
    @SerialName("content_type") val contentType: String? = null,
    @SerialName("sample_rate") @Serializable(with = LenientIntSerializer::class) val sampleRate: Int? = null,
    @SerialName("bit_depth") @Serializable(with = LenientIntSerializer::class) val bitDepth: Int? = null,
    @SerialName("bit_rate") @Serializable(with = LenientIntSerializer::class) val bitRate: Int? = null,
)

@Serializable
data class ProviderMapping(
    @SerialName("item_id") val itemId: String = "",
    @SerialName("provider_domain") val providerDomain: String = "",
    @SerialName("provider_instance") val providerInstance: String = "",
    val available: Boolean = true,
    @SerialName("audio_format") val audioFormat: AudioFormat? = null,
)

@Serializable
data class Metadata(
    val images: List<MediaItemImage>? = null,
    @SerialName("release_date") val releaseDate: String? = null,
    /** only in the full details of an item, never in lists */
    val chapters: List<Chapter>? = null,
)

@Serializable
data class Chapter(
    /** the chapter's number, which play_media takes as start_item */
    @Serializable(with = LenientIntSerializer::class) val position: Int = 0,
    val name: String = "",
    /** seconds from the start of the book */
    val start: Double = 0.0,
    val end: Double? = null,
)

/** Shared shape of artists, albums, tracks, playlists, podcasts, episodes, audiobooks and item mappings. */
@Serializable
data class MediaItem(
    @SerialName("item_id") val itemId: String = "",
    val provider: String = "",
    val name: String = "",
    val version: String? = null,
    val uri: String = "",
    @SerialName("media_type") val mediaType: String = "unknown",
    val image: MediaItemImage? = null,
    val metadata: Metadata? = null,
    @SerialName("provider_mappings") val providerMappings: List<ProviderMapping> = emptyList(),
    val artists: List<MediaItem> = emptyList(),
    val album: MediaItem? = null,
    val podcast: MediaItem? = null,
    @Serializable(with = NamesSerializer::class) val authors: List<String> = emptyList(),
    @Serializable(with = NamesSerializer::class) val narrators: List<String> = emptyList(),
    @Serializable(with = LenientIntSerializer::class) val duration: Int? = null,
    @Serializable(with = LenientIntSerializer::class) val year: Int? = null,
    val owner: String? = null,
    val publisher: String? = null,
    val favorite: Boolean = false,
    val available: Boolean = true,
    @SerialName("is_playable") val isPlayable: Boolean = true,
    @SerialName("track_number") @Serializable(with = LenientIntSerializer::class) val trackNumber: Int? = null,
    @SerialName("fully_played") val fullyPlayed: Boolean? = null,
    @SerialName("resume_position_ms") val resumePositionMs: Long? = null,
    @SerialName("album_type") val albumType: String? = null,
)

@Serializable
data class StreamDetails(@SerialName("audio_format") val audioFormat: AudioFormat? = null)

@Serializable
data class QueueItem(
    @SerialName("queue_id") val queueId: String = "",
    @SerialName("queue_item_id") val queueItemId: String = "",
    val name: String = "",
    @Serializable(with = LenientIntSerializer::class) val duration: Int? = null,
    @SerialName("media_item") val mediaItem: MediaItem? = null,
    val image: MediaItemImage? = null,
    @Serializable(with = LenientIntSerializer::class) val index: Int? = null,
    val streamdetails: StreamDetails? = null,
)

@Serializable
data class PlayerMedia(
    val uri: String? = null,
    val title: String? = null,
    val artist: String? = null,
    val album: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    @Serializable(with = LenientIntSerializer::class) val duration: Int? = null,
)

@Serializable
data class Player(
    @SerialName("player_id") val playerId: String = "",
    val provider: String = "",
    val type: String = "player",
    val name: String = "",
    val available: Boolean = false,
    val enabled: Boolean = true,
    @SerialName("hide_in_ui") val hideInUi: Boolean = false,
    val powered: Boolean? = null,
    @SerialName("playback_state") val playbackState: String = "idle",
    @SerialName("elapsed_time") val elapsedTime: Double? = null,
    @SerialName("elapsed_time_last_updated") val elapsedTimeLastUpdated: Double? = null,
    @SerialName("volume_level") @Serializable(with = LenientIntSerializer::class) val volumeLevel: Int? = null,
    @SerialName("volume_muted") val volumeMuted: Boolean? = null,
    @SerialName("group_members") val groupMembers: List<String> = emptyList(),
    @SerialName("group_volume") @Serializable(with = LenientIntSerializer::class) val groupVolume: Int? = null,
    @SerialName("active_source") val activeSource: String? = null,
    @SerialName("current_media") val currentMedia: PlayerMedia? = null,
    @SerialName("supported_features") val supportedFeatures: List<String> = emptyList(),
    /** players MA says can sync with this one */
    @SerialName("can_group_with") val canGroupWith: List<String> = emptyList(),
) {
    val isUserPlayer get() = enabled && !hideInUi && type != "protocol"
    fun has(feature: String) = feature in supportedFeatures
    val isGroup get() = groupMembers.size > 1
    val canSetVolume get() = available && (has("volume_set") || isGroup)
}

@Serializable
data class PlayerQueue(
    @SerialName("queue_id") val queueId: String = "",
    val active: Boolean = false,
    @SerialName("display_name") val displayName: String = "",
    @Serializable(with = LenientIntSerializer::class) val items: Int = 0,
    @SerialName("shuffle_enabled") val shuffleEnabled: Boolean = false,
    @SerialName("repeat_mode") val repeatMode: String = "off",
    @SerialName("current_index") @Serializable(with = LenientIntSerializer::class) val currentIndex: Int? = null,
    @SerialName("elapsed_time") val elapsedTime: Double = 0.0,
    @SerialName("elapsed_time_last_updated") val elapsedTimeLastUpdated: Double = 0.0,
    val state: String = "idle",
    @SerialName("current_item") val currentItem: QueueItem? = null,
    @SerialName("next_item") val nextItem: QueueItem? = null,
    /** MA autoplay ("don't stop the music"); older servers only send the second name */
    @SerialName("autoplay_enabled") val autoplayEnabled: Boolean? = null,
    @SerialName("dont_stop_the_music_enabled") val dontStopTheMusicEnabled: Boolean? = null,
) {
    val keepGoing get() = autoplayEnabled ?: dontStopTheMusicEnabled ?: false
}

@Serializable
data class SearchResults(
    val artists: List<MediaItem> = emptyList(),
    val albums: List<MediaItem> = emptyList(),
    val tracks: List<MediaItem> = emptyList(),
    val playlists: List<MediaItem> = emptyList(),
    val podcasts: List<MediaItem> = emptyList(),
    val audiobooks: List<MediaItem> = emptyList(),
)

/** One row of `music/recommendations`; items may come later through `music/recommendations/items`. */
@Serializable
data class RecommendationRow(
    @SerialName("item_id") val itemId: String = "",
    val provider: String = "",
    val name: String = "",
    val items: List<MediaItem> = emptyList(),
    @SerialName("enabled_by_default") val enabledByDefault: Boolean = true,
)

@Serializable
data class ProviderInstance(
    @SerialName("instance_id") val instanceId: String = "",
    val domain: String = "",
    val name: String = "",
    val type: String = "",
    val available: Boolean = true,
    @SerialName("supported_features") val supportedFeatures: List<String>? = null,
) {
    val isLocal get() = type == "music" && domain.startsWith("filesystem")
    val isOnlineMusic get() = type == "music" && domain != "builtin" && !domain.startsWith("filesystem")
}

@Serializable
data class Palette(
    val primary: List<Int>? = null,
    val accent: List<Int>? = null,
)
