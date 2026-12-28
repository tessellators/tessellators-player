import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { THEMES, type AppSettings } from '../shared/ipc'

/**
 * Settings live in userData/settings.json (plain, no secrets).
 * The Music Assistant token lives in userData/token.bin, encrypted with the
 * OS keystore via safeStorage (DPAPI on Windows, Keychain on macOS).
 * The token is never written in plain text.
 */

const DEFAULTS: AppSettings = {
  serverUrl: '', // found on the network or typed in at first run
  serverId: null,
  startWithWindows: false,
  mediaKeys: true,
  closeToTray: true,
  alwaysOnTop: false,
  pinFull: false,
  pinMini: true,
  minimizeToMini: false,
  selectedPlayerId: null,
  theme: 'system',
  miniPos: null,
  updateCheck: 'ask',
  updateLastCheck: null,
  updateEtag: null,
  updateLatest: null,
  updateSkipped: null,
  storageMoved: false
}

const settingsPath = (): string => join(app.getPath('userData'), 'settings.json')
const tokenPath = (): string => join(app.getPath('userData'), 'token.bin')

function atomicWrite(path: string, data: string | Buffer): void {
  const tmp = path + '.tmp'
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}

let cache: AppSettings | null = null

export function loadSettings(): AppSettings {
  if (cache) return cache
  let stored: Partial<AppSettings> = {}
  try {
    if (existsSync(settingsPath())) stored = JSON.parse(readFileSync(settingsPath(), 'utf8'))
  } catch {
    stored = {}
  }
  // v0.2 had one pin for both windows: carry it over to the full window once
  if (stored.pinFull === undefined && stored.alwaysOnTop !== undefined) stored.pinFull = stored.alwaysOnTop
  cache = { ...DEFAULTS, ...stored }
  if (!THEMES.includes(cache.theme)) cache.theme = DEFAULTS.theme
  if (!['ask', 'on', 'off'].includes(cache.updateCheck)) cache.updateCheck = DEFAULTS.updateCheck
  return cache
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  cache = { ...loadSettings(), ...patch }
  atomicWrite(settingsPath(), JSON.stringify(cache, null, 2))
  return cache
}

export const encryptionAvailable = (): boolean => safeStorage.isEncryptionAvailable()

export function hasToken(): boolean {
  return existsSync(tokenPath())
}

export function writeToken(token: string): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("This computer's secure storage isn't available, so the token can't be saved. Sign in to your account again, then retry.")
  }
  atomicWrite(tokenPath(), safeStorage.encryptString(token))
}

export function readToken(): string | null {
  try {
    if (!existsSync(tokenPath())) return null
    return safeStorage.decryptString(readFileSync(tokenPath()))
  } catch {
    return null
  }
}

export function clearToken(): void {
  rmSync(tokenPath(), { force: true })
}

/** Token, server address and every setting; the next read starts from the defaults. */
export function clearAll(): void {
  for (const p of [tokenPath(), settingsPath()]) {
    rmSync(p, { force: true })
    rmSync(p + '.tmp', { force: true })
  }
  cache = null
}
