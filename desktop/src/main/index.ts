import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, screen, session, shell, Tray } from 'electron'
import { join } from 'node:path'
import { connect } from 'node:net'
import { lookup } from 'node:dns/promises'
import { existsSync } from 'node:fs'
import { THEMES } from '../shared/ipc'
import type { AppConfig, AppSettings, MediaAction, MediaKeyStatus, NowPlayingInfo, WindowState } from '../shared/ipc'
import { checkServerUrl } from '../shared/netpolicy'
import { discoverServers } from './discovery'
import { APP_ORIGIN, moveStorage, registerAppScheme, serverVersion, setResolvedServer, setUpPage } from './page'
import { checkNow, initUpdates, resetUpdates, schedule as scheduleUpdates, updateStatus } from './update'
import { clearAll, clearToken, encryptionAvailable, hasToken, loadSettings, readToken, saveSettings, writeToken } from './store'

const FULL_MIN = { width: 960, height: 640 }
const FULL_DEFAULT = { width: 1240, height: 800 }
const MINI_SIZE = { width: 400, height: 96 }

let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let mini = false
let fullBounds: Electron.Rectangle | null = null
let nowPlaying: NowPlayingInfo = { title: null, artist: null, playing: false, hasPlayer: false, canSkip: false }
let mediaKeys: MediaKeyStatus = { enabled: false, registered: [], failed: [] }

const resourcesDir = (): string =>
  app.isPackaged ? join(process.resourcesPath, 'resources') : join(app.getAppPath(), 'resources')

const icon = (name: string): Electron.NativeImage => {
  const p = join(resourcesDir(), name)
  return existsSync(p) ? nativeImage.createFromPath(p) : nativeImage.createEmpty()
}

/** Opens a TCP connection to the server and closes it again; resolves with the error code or null. */
function probe(serverUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    let u: URL
    try {
      u = new URL(serverUrl)
    } catch {
      return resolve('EINVAL')
    }
    const port = Number(u.port) || (u.protocol === 'https:' ? 443 : 80)
    const sock = connect({ host: u.hostname.replace(/^\[|\]$/g, ''), port, timeout: 4000 })
    const done = (code: string | null): void => {
      sock.destroy()
      resolve(code)
    }
    sock.once('connect', () => done(null))
    sock.once('timeout', () => done('ETIMEDOUT'))
    sock.once('error', (err: NodeJS.ErrnoException) => done(err.code ?? 'ERROR'))
  })
}

/**
 * A `.local` name (homeassistant.local) can resolve to several addresses, some of which never
 * answer (IPv6 link-local, a container network). A browser races them; a WebSocket takes the
 * first. So main resolves the name once per connect and hands back the first IPv4 address that
 * accepts a TCP connection. Anything else, or no answer, keeps the address as typed. So does https:
 * the certificate is for the name, not for the IP address.
 */
async function resolveServer(serverUrl: string): Promise<string> {
  let u: URL
  try {
    u = new URL(serverUrl)
  } catch {
    return serverUrl
  }
  if (u.protocol !== 'http:' || !u.hostname.toLowerCase().endsWith('.local')) return serverUrl
  let addrs: Array<{ address: string; family: number }> = []
  try {
    addrs = await lookup(u.hostname, { all: true })
  } catch {
    return serverUrl
  }
  const v4 = [...new Set(addrs.filter((a) => a.family === 4).map((a) => a.address))]
  for (const ip of v4) {
    const candidate = new URL(serverUrl)
    candidate.hostname = ip
    const url = candidate.toString().replace(/\/+$/, '')
    if (checkServerUrl(url)) continue // plain http only to a private address
    if ((await probe(url)) === null) return url
  }
  return serverUrl
}

// the dev server URL is a development hook only: a packaged app always loads its own files
const DEV_SERVER = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined
registerAppScheme()

/** IPC only from the app's own page (or the dev server in development). */
function trusted(e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  const url = e.senderFrame?.url ?? ''
  return url.startsWith(APP_ORIGIN + '/') || (!!DEV_SERVER && url.startsWith(DEV_SERVER))
}

function config(): AppConfig {
  return {
    settings: loadSettings(),
    hasToken: hasToken(),
    encryptionAvailable: encryptionAvailable(),
    version: app.getVersion(),
    platform: process.platform
  }
}

function windowState(): WindowState {
  return {
    maximized: !!win?.isMaximized(),
    mini,
    pinned: !!win?.isAlwaysOnTop(),
    focused: !!win?.isFocused()
  }
}

function pushWindowState(): void {
  win?.webContents.send('win:state', windowState())
}

function sendAction(a: MediaAction): void {
  win?.webContents.send('media:action', a)
}

function showWindow(): void {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// the renderer follows prefers-color-scheme, which follows themeSource
function applyTheme(theme: AppSettings['theme']): void {
  nativeTheme.themeSource = theme
  win?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#07070b' : '#f4f3f8')
}

function createWindow(): void {
  const settings = loadSettings()
  nativeTheme.themeSource = settings.theme
  win = new BrowserWindow({
    ...FULL_DEFAULT,
    minWidth: FULL_MIN.width,
    minHeight: FULL_MIN.height,
    frame: false,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#07070b' : '#f4f3f8',
    title: 'Player',
    icon: icon('icon.png'),
    alwaysOnTop: settings.pinFull,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win?.show())
  for (const ev of ['maximize', 'unmaximize', 'focus', 'blur', 'always-on-top-changed'] as const) {
    win.on(ev as 'maximize', pushWindowState)
  }

  win.on('close', (e) => {
    if (!quitting && loadSettings().closeToTray && tray) {
      e.preventDefault()
      win?.hide()
    }
  })
  // "minimize to mini player": catch every way of minimizing (taskbar, Win+Down, our button)
  win.on('minimize', () => {
    if (!mini && loadSettings().minimizeToMini) {
      win?.restore()
      setMini(true)
    }
  })
  win.on('moved', () => {
    if (mini && win) {
      const { x, y } = win.getBounds()
      saveSettings({ miniPos: { x, y } })
    }
  })
  win.on('closed', () => {
    win = null
  })

  // Never navigate away from the app, never open new Electron windows.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())

  void win.loadURL(DEV_SERVER ?? `${APP_ORIGIN}/index.html`)
  updateThumbar()
}

function setMini(next: boolean): void {
  if (!win || next === mini) return
  if (next) {
    if (win.isMaximized()) win.unmaximize()
    fullBounds = win.getBounds()
    mini = true
    win.setMinimumSize(MINI_SIZE.width, MINI_SIZE.height)
    win.setResizable(false)
    win.setMaximizable(false)
    win.setBounds({ ...miniPosition(fullBounds), ...MINI_SIZE })
    applyPin()
  } else {
    // remember where the mini player was left, for next time
    const { x, y } = win.getBounds()
    saveSettings({ miniPos: { x, y } })
    mini = false
    win.setResizable(true)
    win.setMaximizable(true)
    win.setMinimumSize(FULL_MIN.width, FULL_MIN.height)
    if (fullBounds) win.setBounds(fullBounds)
    else win.setSize(FULL_DEFAULT.width, FULL_DEFAULT.height)
    applyPin()
  }
  pushWindowState()
  rebuildTrayMenu()
}

/** Each mode has its own keep-on-top setting. */
function applyPin(): void {
  if (!win) return
  const s = loadSettings()
  win.setAlwaysOnTop(mini ? s.pinMini : s.pinFull, 'floating')
}

/** Last spot the mini player was left if it is still on a screen, else the bottom right of the current screen. */
function miniPosition(from: Electron.Rectangle): { x: number; y: number } {
  const saved = loadSettings().miniPos
  if (saved) {
    const area = screen.getDisplayMatching({ ...saved, ...MINI_SIZE }).workArea
    const inside =
      saved.x >= area.x && saved.y >= area.y && saved.x + MINI_SIZE.width <= area.x + area.width && saved.y + MINI_SIZE.height <= area.y + area.height
    if (inside) return saved
  }
  const area = screen.getDisplayMatching(from).workArea
  return { x: area.x + area.width - MINI_SIZE.width - 24, y: area.y + area.height - MINI_SIZE.height - 24 }
}

function updateThumbar(): void {
  if (!win || process.platform !== 'win32') return
  const enabled = nowPlaying.hasPlayer
  const skip = enabled && nowPlaying.canSkip
  win.setThumbarButtons([
    { tooltip: 'Previous', icon: icon('thumb-prev.png'), flags: enabled ? [] : ['disabled'], click: () => sendAction('previous') },
    ...(skip ? [{ tooltip: 'Back 15 seconds', icon: icon('thumb-back-15.png'), click: () => sendAction('back_15') }] : []),
    {
      tooltip: nowPlaying.playing ? 'Pause' : 'Play',
      icon: icon(nowPlaying.playing ? 'thumb-pause.png' : 'thumb-play.png'),
      flags: enabled ? [] : ['disabled'],
      click: () => sendAction('play_pause')
    },
    ...(skip ? [{ tooltip: 'Forward 15 seconds', icon: icon('thumb-forward-15.png'), click: () => sendAction('forward_15') }] : []),
    { tooltip: 'Next', icon: icon('thumb-next.png'), flags: enabled ? [] : ['disabled'], click: () => sendAction('next') }
  ])
}

function rebuildTrayMenu(): void {
  if (!tray) return
  const label = nowPlaying.title
    ? `${nowPlaying.title}${nowPlaying.artist ? ' · ' + nowPlaying.artist : ''}`
    : 'Nothing playing'
  tray.setToolTip(('Player · ' + label).slice(0, 127))
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: label.length > 60 ? label.slice(0, 59) + '…' : label, enabled: false },
      { type: 'separator' },
      { label: nowPlaying.playing ? 'Pause' : 'Play', enabled: nowPlaying.hasPlayer, click: () => sendAction('play_pause') },
      ...(nowPlaying.hasPlayer && nowPlaying.canSkip
        ? [
            { label: 'Back 15 seconds', click: () => sendAction('back_15') },
            { label: 'Forward 15 seconds', click: () => sendAction('forward_15') }
          ]
        : []),
      { label: 'Next', enabled: nowPlaying.hasPlayer, click: () => sendAction('next') },
      { label: 'Previous', enabled: nowPlaying.hasPlayer, click: () => sendAction('previous') },
      { type: 'separator' },
      { label: 'Show player', click: () => { setMini(false); showWindow() } },
      { label: 'Mini player', type: 'checkbox', checked: mini, click: () => { setMini(!mini); showWindow() } },
      { type: 'separator' },
      { label: 'Quit', click: () => { quitting = true; app.quit() } }
    ])
  )
}

function createTray(): void {
  tray = new Tray(icon(process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'))
  tray.on('click', () => {
    if (!win) return
    if (win.isVisible() && win.isFocused()) win.hide()
    else showWindow()
  })
  rebuildTrayMenu()
}

const MEDIA_KEYS: Array<[string, MediaAction]> = [
  ['MediaPlayPause', 'play_pause'],
  ['MediaNextTrack', 'next'],
  ['MediaPreviousTrack', 'previous']
]

function applyMediaKeys(enabled: boolean): void {
  for (const [accel] of MEDIA_KEYS) {
    if (globalShortcut.isRegistered(accel)) globalShortcut.unregister(accel)
  }
  mediaKeys = { enabled, registered: [], failed: [] }
  // macOS: global media-key shortcuts need Accessibility; the renderer's media session
  // (Now Playing) receives the keys instead
  if (!enabled || process.platform === 'darwin') return
  for (const [accel, action] of MEDIA_KEYS) {
    let ok = false
    try {
      ok = globalShortcut.register(accel, () => sendAction(action))
    } catch {
      ok = false
    }
    ;(ok ? mediaKeys.registered : mediaKeys.failed).push(accel)
  }
}

function applyLoginItem(enabled: boolean): void {
  if (!app.isPackaged) return // a dev build must never register itself at login
  app.setLoginItemSettings({ openAtLogin: enabled })
}

function registerIpc(): void {
  // every channel checks that the message comes from the app's own page
  const handle = (ch: string, fn: (e: Electron.IpcMainInvokeEvent, ...a: any[]) => unknown): void =>
    ipcMain.handle(ch, (e, ...a) => {
      if (!trusted(e)) throw new Error('not allowed')
      return fn(e, ...a)
    })
  const on = (ch: string, fn: (e: Electron.IpcMainEvent, ...a: any[]) => void): void => {
    ipcMain.on(ch, (e, ...a) => {
      if (trusted(e)) fn(e, ...a)
    })
  }
  handle('config:get', () => config())
  handle('config:token', () => readToken())
  handle('config:setConnection', (_e, serverUrl: unknown, token: unknown) => {
    if (typeof serverUrl !== 'string' || typeof token !== 'string') throw new Error('bad arguments')
    const url = serverUrl.trim().replace(/\/+$/, '')
    const problem = checkServerUrl(url)
    if (problem) throw new Error(problem)
    // a new address with a new token is a new server; anything else keeps the known one
    const fresh = !!token.trim() && url !== loadSettings().serverUrl
    if (token.trim()) writeToken(token.trim())
    saveSettings({ serverUrl: url, ...(fresh ? { serverId: null } : {}) })
    return config()
  })
  handle('config:setServerId', (_e, id: unknown) => {
    if (typeof id !== 'string' || !id || id.length > 200) throw new Error('bad arguments')
    saveSettings({ serverId: id })
    return config()
  })
  // PLAYER_FAKE_DISCOVERY: UI tests and screenshots list the mock server, never a real one (dev builds only)
  handle('discover:servers', () =>
    !app.isPackaged && process.env['PLAYER_FAKE_DISCOVERY']
      ? [{ id: 'mock', name: 'Music Assistant (demo)', url: process.env['PLAYER_FAKE_DISCOVERY'] }]
      : discoverServers()
  )
  // macOS: a WebSocket that cannot reach a LAN server reports no reason. A plain TCP connect from
  // the app itself does, and EHOSTUNREACH there means Local Network privacy is blocking the app.
  handle('net:probe', (_e, serverUrl: unknown) =>
    typeof serverUrl === 'string' && /^https?:\/\//.test(serverUrl) && !checkServerUrl(serverUrl) ? probe(serverUrl) : 'EINVAL'
  )
  handle('net:serverVersion', (_e, serverUrl: unknown) => (typeof serverUrl === 'string' ? serverVersion(serverUrl) : null))
  handle('net:resolve', async (_e, serverUrl: unknown) => {
    if (typeof serverUrl !== 'string' || checkServerUrl(serverUrl)) throw new Error('bad arguments')
    const url = await resolveServer(serverUrl)
    // the page may only be let through to the server that is set up
    if (serverUrl === loadSettings().serverUrl) setResolvedServer(url)
    return url
  })
  handle('os:openLocalNetworkSettings', () =>
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork')
  )
  handle('config:clearToken', () => {
    clearToken()
    return config()
  })
  handle('config:deleteAll', async () => {
    clearAll()
    setResolvedServer('')
    saveSettings({ storageMoved: true }) // nothing left to move
    // recent searches and the last screen (local storage) and cached covers
    await session.defaultSession.clearStorageData()
    await session.defaultSession.clearCache()
    fullBounds = null
    const s = loadSettings()
    applyMediaKeys(s.mediaKeys)
    applyLoginItem(s.startWithWindows)
    applyTheme(s.theme)
    applyPin()
    resetUpdates()
    nowPlaying = { title: null, artist: null, playing: false, hasPlayer: false, canSkip: false }
    rebuildTrayMenu()
    updateThumbar()
    // start again at the setup screen, with nothing left in the page's memory
    win?.webContents.reload()
  })
  handle('settings:update', (_e, patch: unknown) => {
    if (!patch || typeof patch !== 'object') throw new Error('bad arguments')
    const p = patch as Record<string, unknown>
    const clean: Record<string, unknown> = {}
    for (const k of ['startWithWindows', 'mediaKeys', 'closeToTray', 'pinFull', 'pinMini', 'minimizeToMini'] as const) {
      if (typeof p[k] === 'boolean') clean[k] = p[k]
    }
    if (typeof p.selectedPlayerId === 'string' || p.selectedPlayerId === null) clean.selectedPlayerId = p.selectedPlayerId
    if (THEMES.includes(p.theme as AppSettings['theme'])) clean.theme = p.theme
    // the card answers 'on' or 'off'; 'ask' is never set again
    if (p.updateCheck === 'on' || p.updateCheck === 'off') clean.updateCheck = p.updateCheck
    const s = saveSettings(clean)
    if ('mediaKeys' in clean) applyMediaKeys(s.mediaKeys)
    if ('theme' in clean) applyTheme(s.theme)
    if ('updateCheck' in clean) scheduleUpdates()
    if ('startWithWindows' in clean) applyLoginItem(s.startWithWindows)
    if ('pinFull' in clean || 'pinMini' in clean) {
      applyPin()
      pushWindowState()
    }
    return config()
  })
  handle('media:keyStatus', () => mediaKeys)
  handle('update:status', () => updateStatus())
  handle('update:check', () => checkNow())
  handle('update:skip', (_e, version: unknown) => {
    // only the version the last check offered can be skipped
    if (typeof version !== 'string' || version !== updateStatus().latest?.version) throw new Error('bad arguments')
    saveSettings({ updateSkipped: version })
    return config()
  })

  on('win:minimize', () => {
    if (loadSettings().minimizeToMini && !mini) setMini(true)
    else win?.minimize()
  })
  on('win:toggleMaximize', () => {
    if (!win || mini) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  on('win:close', () => win?.close())
  on('win:setMini', (_e, v: unknown) => setMini(!!v))
  // the pin button pins the mode it is shown in
  on('win:setPinned', (_e, v: unknown) => {
    saveSettings(mini ? { pinMini: !!v } : { pinFull: !!v })
    applyPin()
    pushWindowState()
  })
  handle('win:state', () => windowState())
  on('nowplaying', (_e, info: unknown) => {
    if (!info || typeof info !== 'object') return
    const i = info as NowPlayingInfo
    const next: NowPlayingInfo = {
      title: typeof i.title === 'string' ? i.title : null,
      artist: typeof i.artist === 'string' ? i.artist : null,
      playing: !!i.playing,
      hasPlayer: !!i.hasPlayer,
      canSkip: !!i.canSkip
    }
    const changed = JSON.stringify(next) !== JSON.stringify(nowPlaying)
    nowPlaying = next
    if (changed) {
      rebuildTrayMenu()
      updateThumbar()
    }
  })
}

// app.name stays "Tessellators Player for Music Assistant", the productName in package.json. The
// settings folder (userData) and the macOS Keychain entry that decrypts the token come from it, so a
// new name there would lose the settings and sign people out. The name people see is "Player": it is
// written out where it shows, and electron-builder.yml names the app and its files.
const MAC_APP_MENU: Electron.MenuItemConstructorOptions = {
  label: 'Player',
  submenu: [
    { role: 'about', label: 'About Player' },
    { type: 'separator' },
    { role: 'services' },
    { type: 'separator' },
    { role: 'hide', label: 'Hide Player' },
    { role: 'hideOthers' },
    { role: 'unhide' },
    { type: 'separator' },
    { role: 'quit', label: 'Quit Player' }
  ]
}
app.setAboutPanelOptions({ applicationName: 'Player' })

// Test hook: a separate profile (settings + token) for automated UI tests against the mock server.
// Development builds only, so a packaged app can never be pointed at another profile.
if (!app.isPackaged && process.env['PLAYER_USER_DATA']) app.setPath('userData', process.env['PLAYER_USER_DATA'])

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showWindow())
  // keep in step with appId in electron-builder.yml
  app.setAppUserModelId('io.github.tessellators.player.desktop')

  void app.whenReady().then(async () => {
    // Windows: no menu bar (frameless window). macOS needs an app menu, or Cmd+Q and copy/paste stop working.
    Menu.setApplicationMenu(
      process.platform === 'darwin'
        ? Menu.buildFromTemplate([MAC_APP_MENU, { role: 'editMenu' }])
        : null
    )
    // the app needs no camera, microphone, notifications or other web permissions
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    registerIpc()
    setUpPage(DEV_SERVER)
    const helper = DEV_SERVER ? null : await moveStorage()
    createWindow()
    helper?.destroy()
    createTray()
    initUpdates((st) => win?.webContents.send('update:status', st))
    const s = loadSettings()
    applyMediaKeys(s.mediaKeys)
    applyLoginItem(s.startWithWindows)

    app.on('activate', () => {
      if (!win) createWindow()
      else showWindow()
    })
  })

  app.on('before-quit', () => {
    quitting = true
  })
  app.on('will-quit', () => globalShortcut.unregisterAll())
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
