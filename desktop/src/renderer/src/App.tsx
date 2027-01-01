import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Library, ListMusic, Maximize2, Minimize2, Minus, Pause, Pin, PictureInPicture2, Play, Search, Settings, SkipBack, SkipForward, Square, X, Disc3, Copy } from 'lucide-react'
import type { WindowState } from '../../shared/ipc'
import { boot, canGoBack, go, goBack, ma, playback, useStore, type View } from './store'
import { Art, useColorScheme } from './components/common'
import { UpdateNotices, useOfferedUpdate } from './components/update'
import { BrandMark } from './components/BrandMark'
import { accentFor } from './contrast'
import { useMacNowPlaying } from './macNowPlaying'
import { PlayerPicker, SKIP_SECONDS, SeekBar, SkipButton, Transport, VolumeControl, useNowPlaying, type NowPlaying } from './components/player'
import { NowPlayingView } from './views/NowPlayingView'
import { SearchView } from './views/SearchView'
import { LibraryView } from './views/LibraryView'
import { QueueView } from './views/QueueView'
import { SettingsView } from './views/SettingsView'
import { SetupView } from './views/SetupView'

const IS_MAC = navigator.userAgent.includes('Mac OS')

const NAV: Array<[View, string, React.ReactNode]> = [
  ['now', 'Now playing', <Disc3 size={21} key="n" />],
  ['search', 'Search  (Ctrl+K)', <Search size={21} key="s" />],
  ['library', 'Library', <Library size={21} key="l" />],
  ['queue', 'Queue', <ListMusic size={21} key="q" />]
]

type Probe = { code: string | null } | null

/**
 * When the connection drops, a TCP probe from the main process says why: no route (on macOS 15+
 * usually Local Network privacy), refused or timed out (server down or wrong address), or
 * reachable (the server closed the WebSocket). The WebSocket itself reports no reason.
 */
function useProbe(status: string): Probe {
  const [probe, setProbe] = useState<Probe>(null)
  useEffect(() => {
    if (status === 'connected') return setProbe(null)
    if (status !== 'disconnected') return
    const base = ma()?.base
    if (!base) return
    let live = true
    void window.desk.probeServer(base).then((code) => live && setProbe({ code }))
    return () => {
      live = false
    }
  }, [status])
  return probe
}

const NO_ROUTE = new Set(['EHOSTUNREACH', 'ENETUNREACH', 'EPERM', 'EACCES'])

function isLocalName(): boolean {
  try {
    return new URL(useStore.getState().config?.settings.serverUrl ?? '').hostname.toLowerCase().endsWith('.local')
  } catch {
    return false
  }
}

function lostText(probe: Probe): string {
  if (!probe) return 'Connection lost, reconnecting…'
  if (probe.code === null) return 'Music Assistant closed the connection. Retrying…'
  if (probe.code === 'ECONNREFUSED') return "Music Assistant doesn't answer. Check that it is running and that the port in the address is right. Retrying…"
  if (probe.code === 'ETIMEDOUT' && isLocalName())
    return "The .local address doesn't answer. Enter the server's IP address in Settings, e.g. http://192.168.1.20:8095. Retrying…"
  return "Can't reach the server. Check that it is on and that this computer is on the same network. Retrying…"
}

export function App() {
  const config = useStore((s) => s.config)
  const accent = useStore((s) => s.accent)
  const [win, setWin] = useState<WindowState>({ maximized: false, mini: false, pinned: false, focused: true })
  const np = useNowPlaying()
  const [help, setHelp] = useState(false)
  useMacNowPlaying(np)

  useEffect(() => {
    void boot()
    void window.desk.getWindowState().then(setWin)
    const offWin = window.desk.onWindowState(setWin)
    const offMedia = window.desk.onMediaAction((a) => {
      if (a === 'play_pause') playback.playPause()
      else if (a === 'next') playback.next()
      else if (a === 'previous') playback.previous()
      else if (a === 'back_15') playback.seekBy(-SKIP_SECONDS)
      else if (a === 'forward_15') playback.seekBy(SKIP_SECONDS)
    })
    // after sleep or a network blip, reconnect at once instead of waiting for the backoff
    const wake = () => ma()?.reconnectNow()
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      offWin()
      offMedia()
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  const scheme = useColorScheme(config?.settings.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = scheme
  }, [scheme])

  // accent colour from the artwork, adjusted until text on it and text in it reach 4.5:1
  useEffect(() => {
    const a = accentFor(accent, scheme)
    const style = document.documentElement.style
    style.setProperty('--accent-rgb', a.fill.join(' '))
    style.setProperty('--on-accent', `rgb(${a.on.join(' ')})`)
    style.setProperty('--accent-text', `rgb(${a.text.join(' ')})`)
  }, [accent, scheme])

  // tray, taskbar buttons and window title follow the player
  useEffect(() => {
    window.desk.reportNowPlaying({ title: np.title, artist: np.artist, playing: np.playing, hasPlayer: !!np.player?.available, canSkip: np.spoken && np.canSeek })
    document.title = np.title ? `${np.title}${np.artist ? ' · ' + np.artist : ''} · Player` : 'Player'
  }, [np.title, np.artist, np.playing, np.player?.available, np.spoken, np.canSeek])

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      // the system's own shortcut for Back
      if (!win.mini && (IS_MAC ? e.metaKey && e.key === '[' : e.altKey && e.key === 'ArrowLeft')) {
        e.preventDefault()
        goBack()
        return
      }
      // Ctrl on Windows, Cmd on macOS
      const mod = e.ctrlKey || (IS_MAC && e.metaKey)
      if (mod && !e.shiftKey && !e.altKey) {
        if (e.key === 'k' || e.key === 'f') {
          e.preventDefault()
          if (win.mini) window.desk.setMini(false)
          go('search')
          setTimeout(() => window.dispatchEvent(new Event('player:focus-search')), 40)
        } else if (e.key === 'ArrowRight' && !typing) {
          e.preventDefault()
          playback.next()
        } else if (e.key === 'ArrowLeft' && !typing) {
          e.preventDefault()
          playback.previous()
        } else if (e.key === 'm') {
          e.preventDefault()
          window.desk.setMini(!win.mini)
        }
        return
      }
      if (typing || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === '?' && !win.mini) {
        setHelp((h) => !h)
      } else if (e.key === 'Escape') {
        setHelp(false)
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement) && !(e.target as HTMLElement)?.getAttribute?.('role')) {
        e.preventDefault()
        playback.playPause()
      } else if (['1', '2', '3', '4'].includes(e.key) && !win.mini) {
        go(NAV[Number(e.key) - 1][0])
      } else if ((e.target as HTMLElement)?.getAttribute?.('role') === 'slider') {
        // a focused slider handles its own arrow keys
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        playback.seekBy(e.key === 'ArrowRight' ? 10 : -10)
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        playback.volumeBy(e.key === 'ArrowUp' ? 5 : -5)
      } else if (e.key === 'n' || e.key === 'N') {
        playback.next()
      } else if (e.key === 'p' || e.key === 'P') {
        playback.previous()
      } else if (e.key === 'm' || e.key === 'M') {
        playback.toggleMute()
      }
    }
    // the back button on the side of a mouse
    const onMouse = (e: MouseEvent) => {
      if (e.button !== 3 || win.mini || document.querySelector('dialog[open]')) return
      e.preventDefault()
      goBack()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mouseup', onMouse)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mouseup', onMouse)
    }
  }, [win.mini])

  if (!config) return <div className="app" />

  if (win.mini) return <MiniView np={np} win={win} />

  return (
    <div className="app">
      <Backdrop url={np.imageUrl} />
      <div className="grain" />
      <TitleBar win={win} />
      {!config.hasToken ? (
        <div style={{ gridArea: 'rail / rail / bar / main' }}>
          <SetupView />
        </div>
      ) : (
        <Shell np={np} />
      )}
      <Toasts />
      <UpdateNotices />
      <LinkTarget />
      {help && <Shortcuts close={() => setHelp(false)} />}
    </div>
  )
}

const MOD = IS_MAC ? '⌘' : 'Ctrl'
const KEYS: Array<[string, string]> = [
  ['Space', 'Play or pause'],
  ['← →', 'Back or forward 10 s'],
  ['↑ ↓', 'Volume'],
  ['N  P', 'Next or previous track'],
  ['M', 'Mute'],
  [`${MOD} K`, 'Search'],
  ['1–4', 'Now playing, Search, Library, Queue'],
  [IS_MAC ? '⌘ [' : 'Alt ←', 'Back'],
  [`${MOD} M`, 'Mini player'],
  ['?', 'This list']
]

/** `?` lists the keyboard shortcuts. */
function Shortcuts({ close }: { close: () => void }) {
  return (
    <div className="shortcuts" onClick={close}>
      <div className="popover" role="dialog" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="popover-title">Keyboard shortcuts</div>
        <dl>
          {KEYS.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>
                <span className="kbd">{k}</span>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

function Shell({ np }: { np: NowPlaying }) {
  const view = useStore((s) => s.view)
  const status = useStore((s) => s.status)
  const probe = useProbe(status)
  const lanBlocked = IS_MAC && !!probe?.code && NO_ROUTE.has(probe.code)
  const updateOffered = !!useOfferedUpdate()
  if (status === 'auth_failed') {
    return (
      <div style={{ gridArea: 'rail / rail / bar / main' }}>
        <SetupView />
      </div>
    )
  }
  return (
    <>
      <nav className="rail">
        {NAV.map(([v, label, icon]) => (
          <button key={v} className={`rail-btn${view === v ? ' active' : ''}`} onClick={() => go(v)} aria-label={label}>
            {icon}
            <span className="tip">{label}</span>
          </button>
        ))}
        <div className="rail-spacer" />
        <button className={`rail-btn${view === 'settings' ? ' active' : ''}`} onClick={() => go('settings')} aria-label="Settings">
          <Settings size={20} />
          {updateOffered && <span className="update-dot" aria-label="Update available" />}
          <span className="tip">{updateOffered ? 'Settings · update available' : 'Settings'}</span>
        </button>
      </nav>
      <main className="main">
        {(status === 'connecting' || status === 'disconnected' || status === 'authenticating') && (
          <div className="conn-banner">
            <div className="spinner" style={{ width: 14, height: 14 }} />
            {status === 'disconnected' ? lostText(probe) : 'Connecting to Music Assistant…'}
          </div>
        )}
        {lanBlocked && status !== 'connected' && (
          <div className="conn-banner conn-hint">
            macOS is blocking this app from your local network. Under Local Network, turn Player on (or off and on again), then restart the app.
            <button className="btn primary conn-hint-btn" onClick={() => void window.desk.openLocalNetworkSettings()}>
              Open Settings
            </button>
          </div>
        )}
        <div className={`view${view === 'now' ? '' : ' hidden'}`} style={{ padding: '0 32px 24px 8px', overflow: 'hidden' }}>
          <NowPlayingView />
        </div>
        <div className={`view${view === 'search' ? '' : ' hidden'}`}>
          <SearchView active={view === 'search'} />
        </div>
        <div className={`view${view === 'library' ? '' : ' hidden'}`}>
          <LibraryView active={view === 'library'} />
        </div>
        {view === 'queue' && (
          <div className="view">
            <QueueView />
          </div>
        )}
        {view === 'settings' && (
          <div className="view">
            <SettingsView />
          </div>
        )}
      </main>
      {view !== 'now' && np.player && <PlayerBar np={np} />}
    </>
  )
}

function TitleBar({ win }: { win: WindowState }) {
  // not on the setup screen
  const back = useStore((s) => !!s.config?.hasToken && s.status !== 'auth_failed' && canGoBack(s))
  return (
    <header className="titlebar" onDoubleClick={(e) => e.target === e.currentTarget && window.desk.toggleMaximize()}>
      <div className="title-left">
        <div className="brand">
          <BrandMark />
          Player
        </div>
        {back && (
          <button className="back-btn" onClick={goBack}>
            <ArrowLeft size={16} /> Back
          </button>
        )}
      </div>
      <div className="title-center">
        <PlayerPicker />
      </div>
      <div className="win-controls">
        <button className={`win-btn pin-btn${win.pinned ? ' active' : ''}`} title={win.pinned ? 'Unpin (always on top is on)' : 'Keep on top'} onClick={() => window.desk.setPinned(!win.pinned)}>
          <Pin size={15} />
        </button>
        <button className="win-btn" title="Mini player (Ctrl+M)" onClick={() => window.desk.setMini(true)}>
          <PictureInPicture2 size={15} />
        </button>
        <button className="win-btn" title="Minimize" onClick={() => window.desk.minimize()}>
          <Minus size={16} />
        </button>
        <button className="win-btn" title={win.maximized ? 'Restore' : 'Maximize'} onClick={() => window.desk.toggleMaximize()}>
          {win.maximized ? <Copy size={13} style={{ transform: 'scaleX(-1)' }} /> : <Square size={13} />}
        </button>
        <button className="win-btn close" title="Close" onClick={() => window.desk.close()}>
          <X size={17} />
        </button>
      </div>
    </header>
  )
}

/** Two stacked layers so a new cover cross-fades over the old one. */
function Backdrop({ url }: { url: string | null }) {
  const [layers, setLayers] = useState<[string | null, string | null]>([null, null])
  const [front, setFront] = useState(0)
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (url === last.current) return
    last.current = url
    if (!url) {
      setLayers([null, null])
      return
    }
    const img = new Image()
    img.onload = () => {
      setFront((f) => {
        const next = f === 0 ? 1 : 0
        setLayers((l) => {
          const copy: [string | null, string | null] = [l[0], l[1]]
          copy[next] = url
          return copy
        })
        return next
      })
    }
    img.src = url
  }, [url])
  return (
    <div className="backdrop" aria-hidden>
      {layers.map((u, i) => (
        <div key={i} className={`backdrop-layer${i === front && u ? ' on' : ''}`} style={u ? { backgroundImage: `url("${u}")` } : undefined} />
      ))}
    </div>
  )
}

function PlayerBar({ np }: { np: NowPlaying }) {
  return (
    <footer className="playerbar">
      <button className="pb-now" onClick={() => go('now')} title="Open now playing">
        <Art url={np.imageUrl ? np.imageUrl.replace(/size=\d+/, 'size=160') : null} />
        <div className="meta">
          <div className="row-title">{np.title ?? 'Nothing playing'}</div>
          <div className="row-sub">{np.artist ?? np.player?.name}</div>
        </div>
      </button>
      <div className="pb-center">
        <Transport np={np} size="bar" />
        <SeekBar np={np} />
      </div>
      <div className="pb-right">
        <VolumeControl player={np.player} />
        <button className="icon-btn" title="Mini player" onClick={() => window.desk.setMini(true)}>
          <Minimize2 size={17} />
        </button>
      </div>
    </footer>
  )
}

/**
 * Mini player, 400 x 96. Every element earns its place:
 * cover (what is playing at a glance), title and artist, the stream format
 * (gold when hi-res), previous / play / next, 15 s back and forward for a podcast
 * or an audiobook,
 * and a thin seekable progress line.
 * Window buttons only appear on hover.
 */
function MiniView({ np, win }: { np: NowPlaying; win: WindowState }) {
  const pct = np.duration ? Math.min(100, (np.elapsed / np.duration) * 100) : 0
  const seekAt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!np.canSeek) return
    const r = e.currentTarget.getBoundingClientRect()
    playback.seek(((e.clientX - r.left) / r.width) * np.duration)
  }
  const quality = np.qualityParts.length ? np.qualityParts.join(' · ') : null
  const disabled = !np.player || !np.player.available
  return (
    <div className="app" style={{ display: 'block' }}>
      <Backdrop url={np.imageUrl} />
      <div className={`mini${np.spoken ? ' spoken' : ''}`}>
        <Art url={np.imageUrl ? np.imageUrl.replace(/size=\d+/, 'size=160') : null} />
        <div className="mini-text">
          <div className="mini-title" title={np.title ?? ''}>
            {np.title ?? 'Nothing playing'}
          </div>
          {np.artist && (
            <div className="mini-artist" title={np.artist}>
              {np.artist}
            </div>
          )}
          {quality && (
            <div className={`mini-q${np.hires ? ' hires' : ''}`} title={np.hires ? 'Hi-Res' : undefined}>
              {quality}
            </div>
          )}
        </div>
        <div className="mini-controls">
          <button className="t-btn" onClick={playback.previous} disabled={disabled} title="Previous">
            <SkipBack size={16} fill="currentColor" />
          </button>
          <SkipButton np={np} dir="back" size={20} />
          <button className="t-play" onClick={playback.playPause} disabled={disabled} title="Play/Pause">
            {np.playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />}
          </button>
          <SkipButton np={np} dir="forward" size={20} />
          <button className="t-btn" onClick={playback.next} disabled={disabled} title="Next">
            <SkipForward size={16} fill="currentColor" />
          </button>
        </div>
        <div className="mini-win">
          <button className={`pin-btn${win.pinned ? ' on' : ''}`} title={win.pinned ? 'Mini player stays on top (click to unpin)' : 'Keep mini player on top'} onClick={() => window.desk.setPinned(!win.pinned)}>
            <Pin size={12} />
          </button>
          <button title="Full player (Ctrl+M)" onClick={() => window.desk.setMini(false)}>
            <Maximize2 size={12} />
          </button>
          <button title="Minimize" onClick={() => window.desk.minimize()}>
            <Minus size={12} />
          </button>
          <button title="Close" onClick={() => window.desk.close()}>
            <X size={13} />
          </button>
        </div>
        <div className={`mini-progress${np.canSeek ? ' seekable' : ''}`} onClick={seekAt}>
          <div style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  )
}

/** The full address of a web link while it is hovered or focused, as in a browser. */
function LinkTarget() {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const show = (e: Event): void => {
      const link = (e.target as Element | null)?.closest?.('a[href^="http"], [data-href]')
      setUrl(link ? (link.getAttribute('data-href') ?? (link as HTMLAnchorElement).href) : null)
    }
    const hide = (): void => setUrl(null)
    document.addEventListener('pointerover', show)
    document.addEventListener('focusin', show)
    document.addEventListener('focusout', hide)
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      document.removeEventListener('pointerover', show)
      document.removeEventListener('focusin', show)
      document.removeEventListener('focusout', hide)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [])
  return url ? <div className="link-target">Opens {url}</div> : null
}

function Toasts() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.tone === 'error' ? ' error' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
