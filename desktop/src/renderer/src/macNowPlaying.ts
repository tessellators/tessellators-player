import { useEffect, useRef } from 'react'
import { playback, useStore } from './store'
import type { NowPlaying } from './components/player'
import silence from './assets/silence.wav'

// macOS hands media keys and Control Center's Now Playing to the app with an active media
// session, without any permission. Chromium only creates one while a media element plays, so a
// silent loop (zero samples, never "audible", so no wake lock) runs while the feature is on.
// Windows keeps globalShortcut in main and gets no media session, so keys never act twice.
const IS_MAC = navigator.userAgent.includes('Mac OS')

export function useMacNowPlaying(np: NowPlaying): void {
  const enabled = useStore((s) => IS_MAC && s.status === 'connected' && !!s.config?.settings.mediaKeys) && !!np.player?.available
  const playing = useRef(np.playing)
  playing.current = np.playing

  // silent loop and action handlers, only while enabled
  useEffect(() => {
    if (!enabled) return
    const el = new Audio(silence)
    el.loop = true
    void el.play().catch(() => undefined)
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => !playing.current && playback.playPause())
    ms.setActionHandler('pause', () => playing.current && playback.playPause())
    ms.setActionHandler('nexttrack', () => playback.next())
    ms.setActionHandler('previoustrack', () => playback.previous())
    ms.setActionHandler('seekto', (d) => d.seekTime != null && playback.seek(d.seekTime))
    return () => {
      el.pause()
      el.removeAttribute('src')
      el.load()
      for (const a of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'] as const) ms.setActionHandler(a, null)
      ms.metadata = null
      ms.playbackState = 'none'
    }
  }, [enabled])

  // track info for Now Playing
  useEffect(() => {
    if (!enabled) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: np.title ?? '',
      artist: np.artist ?? '',
      album: np.album ?? '',
      artwork: np.imageUrl ? [{ src: np.imageUrl, sizes: '1024x1024' }] : []
    })
  }, [enabled, np.title, np.artist, np.album, np.imageUrl])

  // play state and position; sent on changes and every 5 s, the OS advances the bar itself
  useEffect(() => {
    if (!enabled) return
    const ms = navigator.mediaSession
    ms.playbackState = np.playing ? 'playing' : 'paused'
    if (np.duration > 0) {
      try {
        ms.setPositionState({ duration: np.duration, position: Math.min(np.elapsed, np.duration), playbackRate: 1 })
      } catch {
        // a stream without a fixed length: no progress bar
      }
    }
  }, [enabled, np.playing, np.duration, np.title, Math.floor(np.elapsed / 5)])
}
