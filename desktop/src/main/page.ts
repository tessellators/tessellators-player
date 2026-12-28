import { BrowserWindow, app, net, protocol, session } from 'electron'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkServerUrl, requestAllowed } from '../shared/netpolicy'
import { readLimited } from './limit'
import { loadSettings, saveSettings } from './store'

/**
 * The interface has an origin of its own, app://player, instead of file://: it can read its own
 * files and nothing else on the disk, and it reaches only the configured Music Assistant server.
 */
export const APP_ORIGIN = 'app://player'
const ROOT = join(import.meta.dirname, '../renderer')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav'
}

/** Before the app is ready. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
}

async function serve(req: Request): Promise<Response> {
  const none = new Response('', { status: 404, headers: { 'content-type': 'text/plain' } })
  const u = new URL(req.url)
  const type = TYPES[extname(u.pathname)]
  if (req.method !== 'GET' || u.host !== 'player' || !type) return none
  try {
    const file = normalize(join(ROOT, decodeURIComponent(u.pathname)))
    if (!file.startsWith(ROOT + sep)) return none
    return new Response(new Uint8Array(await readFile(file)), { headers: { 'content-type': type, 'x-content-type-options': 'nosniff' } })
  } catch {
    return none
  }
}

let resolved = ''
/** The address that main picked for a `.local` name; the page connects to it instead. */
export function setResolvedServer(url: string): void {
  resolved = url
}

/** Serves the page and limits what it may reach. `devServer`: only in development. */
export function setUpPage(devServer: string | undefined): void {
  protocol.handle('app', serve)
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    // no web contents: main's own requests (update check, looking at a typed address)
    const own = d.webContentsId === undefined
    cb({ cancel: !own && !requestAllowed(d.url, [loadSettings().serverUrl, resolved, ...(devServer ? [devServer] : [])]) })
  })
}

/** Asks a typed address whether it is Music Assistant: its version, '' for something else, null for no answer. */
export async function serverVersion(serverUrl: string): Promise<string | null> {
  if (checkServerUrl(serverUrl)) return null
  try {
    const res = await net.fetch(serverUrl.trim().replace(/\/+$/, '') + '/info', { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(10_000) })
    const text = await readLimited(res, 64 * 1024)
    try {
      const v = (JSON.parse(text) as { server_version?: unknown } | null)?.server_version
      return typeof v === 'string' ? v.slice(0, 40) : ''
    } catch {
      return ''
    }
  } catch {
    return null
  }
}

/**
 * Up to 0.8.0 the page was a file:// page, and what it keeps (recent searches, the last screen)
 * belongs to that origin. Moves it over once. Returns the hidden window that did it, to be closed
 * after the real window is open: without any window the app would quit.
 */
export async function moveStorage(): Promise<BrowserWindow | null> {
  if (loadSettings().storageMoved) return null
  // without the file:// fuse Chromium refuses such a page its own storage; webSecurity: false lets it
  // in. This window has no preload and loads nothing but the two blank pages below.
  const helper = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: false } })
  // a real file: file:// cannot open the ones inside app.asar any more
  const blank = join(app.getPath('userData'), 'move.html')
  try {
    await writeFile(blank, '<!doctype html><title>Player</title>')
    await helper.loadURL(pathToFileURL(blank).href)
    const old: unknown = await helper.webContents.executeJavaScript("['recentSearches', 'lastPlace'].map((k) => [k, localStorage.getItem(k)])")
    await helper.loadURL(`${APP_ORIGIN}/blank.html`)
    await helper.webContents.executeJavaScript(
      `for (const [k, v] of ${JSON.stringify(old)}) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v)`
    )
    await helper.loadURL(pathToFileURL(blank).href)
    await helper.webContents.executeJavaScript('localStorage.clear()')
    saveSettings({ storageMoved: true })
  } catch (e) {
    // the app starts without them and tries again next time
    console.warn('could not move the page storage:', (e as Error).message)
  } finally {
    await rm(blank, { force: true }).catch(() => undefined)
  }
  return helper
}
