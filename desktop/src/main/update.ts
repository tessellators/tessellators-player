import { app, net } from 'electron'
import type { UpdateStatus } from '../shared/ipc'
import { readLimited } from './limit'
import { loadSettings, saveSettings } from './store'

// Opt-in update check: one GET to GitHub's releases API, nothing else. No token, no query,
// no data from Music Assistant. Updating stays manual: the user downloads from GitHub.
const RELEASES = 'https://github.com/tessellators/tessellators-player/releases/'
// the repository by its ID: this address stays valid, without a redirect, if it is ever renamed
const API = 'https://api.github.com/repositories/1511289783/releases/latest'
// tests point this at a local stub; packaged builds always use the real endpoint
const URL = !app.isPackaged && process.env.PLAYER_UPDATE_URL ? process.env.PLAYER_UPDATE_URL : API
const DAY = 24 * 60 * 60 * 1000
const FIRST_DELAY = 3 * 60 * 1000
const MAX_BYTES = 256 * 1024
const TIMEOUT = 15_000

let status: UpdateStatus = { state: 'idle' }
let timer: ReturnType<typeof setTimeout> | null = null
let onStatus: (s: UpdateStatus) => void = () => undefined

// X.Y.Z or a beta X.Y.Z-beta; a beta comes before its stable release (SemVer)
const SEMVER = /^(\d+)\.(\d+)\.(\d+)(-beta)?$/
function newer(a: string, b: string): boolean {
  const x = SEMVER.exec(a), y = SEMVER.exec(b)
  if (!x || !y) return false
  for (let i = 1; i <= 3; i++) if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i])
  return !x[4] && !!y[4]
}

/** First bullets of the release notes' "What's new" part, as plain text. */
export function summarize(body: unknown): string[] {
  if (typeof body !== 'string') return []
  const text = body.slice(0, 20_000)
  const start = text.search(/^##\s+What's new/im)
  return (start >= 0 ? text.slice(start) : text)
    .split('\n')
    .filter((l) => /^\s*[-*]\s+/.test(l))
    .map((l) =>
      l
        .replace(/^\s*[-*]\s+/, '')
        .replace(/<[^>]*>/g, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*_<>]/g, '')
        .trim()
    )
    .filter(Boolean)
    .slice(0, 5)
    .map((l) => (l.length > 160 ? l.slice(0, 159) + '…' : l))
}

function set(next: UpdateStatus): void {
  status = next
  onStatus(status)
}

export function updateStatus(): UpdateStatus {
  return status
}

export async function checkNow(): Promise<UpdateStatus> {
  if (status.state === 'checking') return status
  const s = loadSettings()
  set({ ...status, state: 'checking' })
  try {
    const res = await net.fetch(URL, {
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        'User-Agent': `TessellatorsPlayer/${app.getVersion()}`,
        Accept: 'application/vnd.github+json',
        ...(s.updateEtag ? { 'If-None-Match': s.updateEtag } : {})
      }
    })
    const checkedAt = Date.now()
    let latest = s.updateLatest
    if (res.status === 200) {
      const r = JSON.parse(await readLimited(res, MAX_BYTES)) as Record<string, unknown>
      const version = typeof r.tag_name === 'string' ? r.tag_name.replace(/^v/, '') : ''
      latest = null
      if (!r.draft && !r.prerelease && SEMVER.test(version)) {
        const url = typeof r.html_url === 'string' && r.html_url.startsWith(RELEASES) ? r.html_url : RELEASES + 'latest'
        latest = { version, url, summary: summarize(r.body) }
      }
      saveSettings({ updateEtag: res.headers.get('etag') ?? null, updateLatest: latest, updateLastCheck: checkedAt })
    } else if (res.status === 304) {
      saveSettings({ updateLastCheck: checkedAt })
    } else if (res.status === 404) {
      // private repository or no release yet: nothing to report
      latest = null
      saveSettings({ updateEtag: null, updateLatest: null, updateLastCheck: checkedAt })
    } else {
      throw new Error(res.status === 403 || res.status === 429 ? 'GitHub allows no more checks right now. Try again in an hour.' : 'GitHub has a problem. Try again later.')
    }
    const available = !!latest && newer(latest.version, app.getVersion())
    set({ state: available ? 'available' : 'current', checkedAt, latest: available ? latest : null })
  } catch (e) {
    set({ state: 'error', checkedAt: Date.now(), latest: status.latest ?? null, error: e instanceof Error && /^GitHub /.test(e.message) ? e.message : "GitHub doesn't answer. Check your internet connection." })
  }
  schedule()
  return status
}

/** Next automatic check: 24 h after the last one, at least a few minutes after start. Off: none. */
export function schedule(): void {
  if (timer) clearTimeout(timer)
  timer = null
  const s = loadSettings()
  if (s.updateCheck !== 'on') return
  const due = (s.updateLastCheck ?? 0) + DAY - Date.now()
  timer = setTimeout(() => void checkNow(), Math.max(due, FIRST_DELAY))
}

/** After "Delete all app data": forget what the last check found and stop the timer. */
export function resetUpdates(): void {
  set({ state: 'idle' })
  schedule()
}

export function initUpdates(push: (s: UpdateStatus) => void): void {
  onStatus = push
  const s = loadSettings()
  // show what the last check found, without a request
  if (s.updateLatest && newer(s.updateLatest.version, app.getVersion())) status = { state: 'available', checkedAt: s.updateLastCheck ?? undefined, latest: s.updateLatest }
  else if (s.updateLastCheck) status = { state: 'current', checkedAt: s.updateLastCheck }
  schedule()
}
