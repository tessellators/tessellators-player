import { needsConfirmation } from '../../../shared/netpolicy'
import { NOT_CONNECTED, NO_ANSWER } from './errors'
import type { MAEvent, ServerInfo } from './types'

/**
 * Minimal Music Assistant websocket client.
 *
 * Protocol (MA 2.11, schema 133):
 *  - connect to ws(s)://host:8095/ws; the server first pushes a ServerInfo message
 *  - send {message_id, command: "auth", args: {token}} before anything else, but never to another
 *    server than last time on plain http before the user confirmed it
 *  - requests are {message_id, command, args}; responses {message_id, result}
 *    or {message_id, error_code, details}; long lists arrive as several
 *    {partial: true} chunks followed by a final message
 *  - events are {event, object_id, data} and arrive after a successful auth
 */

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'authenticating'
  | 'connected'
  | 'auth_failed'
  | 'disconnected'

export class MAError extends Error {
  constructor(
    public code: number,
    message: string
  ) {
    super(message)
    this.name = 'MAError'
  }
}

interface Pending {
  resolve: (v: unknown) => void
  reject: (e: Error) => void
  chunks: unknown[] | null
  timer: ReturnType<typeof setTimeout>
}

// 20 AuthenticationRequired, 21 AuthenticationFailed, 23 InvalidToken
const AUTH_ERRORS = new Set([20, 21, 23])
const MIN_SCHEMA = 28
/** MA 2.11: `providers` lists only the sources this user may see */
const OWN_SOURCES_SCHEMA = 133

/** `limit` for a whole list: MA 2.11 sends 500 entries unless asked, older servers ignore it. */
export const NO_LIMIT = 0

export interface ClientCallbacks {
  onStatus(status: ConnectionStatus, detail?: string): void
  onServerInfo(info: ServerInfo): void
  /** the server that accepted the token */
  onAuthenticated(serverId: string): void
  /** another server than the known one answers; it did not get the token */
  onOtherServer(serverId: string): void
  onEvent(ev: MAEvent): void
}

export class MAClient {
  private ws: WebSocket | null = null
  private nextId = 1
  private pending = new Map<string, Pending>()
  private retry = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private stopped = true
  private authed = false
  /**
   * Music providers this MA user may use (`user.provider_filter` in the auth reply), null = all.
   * Only up to MA 2.10: later servers filter `providers` themselves, also when sharing changes.
   */
  providerFilter: string[] | null = null
  status: ConnectionStatus = 'idle'
  serverInfo: ServerInfo | null = null
  /** server clock minus local clock, in seconds */
  clockOffset = 0

  constructor(
    private baseUrl: string,
    private token: string,
    private knownServerId: string | null,
    private cb: ClientCallbacks
  ) {}

  get base(): string {
    return this.baseUrl
  }

  start(): void {
    this.stopped = false
    this.open()
  }

  stop(): void {
    this.stopped = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    const ws = this.ws
    this.ws = null
    ws?.close()
    this.failAll(new MAError(NOT_CONNECTED, 'Connection closed'))
    this.setStatus('idle')
  }

  /** Server "now" in epoch seconds, corrected for clock skew. */
  serverNow(): number {
    return Date.now() / 1000 + this.clockOffset
  }

  private setStatus(s: ConnectionStatus, detail?: string): void {
    this.status = s
    this.cb.onStatus(s, detail)
  }

  private open(): void {
    if (this.stopped) return
    this.authed = false
    this.setStatus('connecting')
    const url = this.baseUrl.replace(/\/+$/, '').replace(/^http/, 'ws') + '/ws'
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch (e) {
      this.setStatus('disconnected', String(e))
      this.scheduleReconnect()
      return
    }
    this.ws = ws
    ws.onmessage = (m) => this.handle(m.data)
    ws.onclose = (ev) => {
      if (this.ws !== ws) return
      this.ws = null
      this.failAll(new MAError(NOT_CONNECTED, 'Connection lost'))
      if (this.status === 'auth_failed' || this.stopped) return
      this.setStatus('disconnected', `code ${ev.code}${ev.reason ? `: ${ev.reason}` : ''}`)
      this.scheduleReconnect()
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.retryTimer) return
    const delay = Math.min(30000, 1000 * 2 ** Math.min(this.retry, 5)) + Math.random() * 400
    this.retry++
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.open()
    }, delay)
  }

  /** Reconnect now (e.g. after the PC wakes up), skipping the backoff wait. */
  reconnectNow(): void {
    if (this.stopped || this.status === 'connected' || this.status === 'auth_failed') return
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    this.retry = 0
    if (!this.ws) this.open()
  }

  private failAll(err: Error): void {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer)
      p.reject(err)
    }
    this.pending.clear()
  }

  private handle(raw: unknown): void {
    if (typeof raw !== 'string') return
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }

    if ('message_id' in msg && msg.message_id != null) {
      const id = String(msg.message_id)
      const p = this.pending.get(id)
      if (!p) return
      if ('error_code' in msg && msg.error_code != null) {
        clearTimeout(p.timer)
        this.pending.delete(id)
        p.reject(new MAError(Number(msg.error_code), String(msg.details ?? 'Error ' + msg.error_code)))
        return
      }
      if (msg.partial) {
        p.chunks = (p.chunks ?? []).concat((msg.result as unknown[]) ?? [])
        return
      }
      clearTimeout(p.timer)
      this.pending.delete(id)
      if (p.chunks) p.resolve(p.chunks.concat((msg.result as unknown[]) ?? []))
      else p.resolve(msg.result)
      return
    }

    if ('event' in msg && typeof msg.event === 'string') {
      this.cb.onEvent(msg as unknown as MAEvent)
      return
    }

    if ('server_id' in msg && 'schema_version' in msg) {
      this.serverInfo = msg as unknown as ServerInfo
      this.cb.onServerInfo(this.serverInfo)
      if (this.serverInfo.schema_version < MIN_SCHEMA) {
        this.setStatus('auth_failed', `Music Assistant ${this.serverInfo.server_version} is too old (needs 2.7 or newer).`)
        this.ws?.close()
        return
      }
      const id = String(this.serverInfo.server_id ?? '')
      if (needsConfirmation(this.baseUrl, this.knownServerId, id)) {
        this.stopped = true
        this.cb.onOtherServer(id)
        this.setStatus('auth_failed', 'A different Music Assistant server answers at this address, so your token was not sent. Connect only if you set up the server again or replaced it.')
        this.ws?.close()
        return
      }
      void this.authenticate(id)
    }
  }

  private async authenticate(serverId: string): Promise<void> {
    this.setStatus('authenticating')
    try {
      const res = (await this.send('auth', { token: this.token }, 15000)) as { authenticated?: boolean; user?: { provider_filter?: unknown } } | null
      if (res && res.authenticated === false) throw new MAError(23, 'Token rejected')
      const f = res?.user?.provider_filter
      const filtered = (this.serverInfo?.schema_version ?? 0) >= OWN_SOURCES_SCHEMA
      this.providerFilter = !filtered && Array.isArray(f) && f.length ? f.filter((x): x is string => typeof x === 'string') : null
      this.authed = true
      this.retry = 0
      try {
        const t0 = Date.now() / 1000
        const server = Number(await this.send('time', undefined, 5000))
        const t1 = Date.now() / 1000
        if (Number.isFinite(server)) this.clockOffset = server - (t0 + t1) / 2
      } catch {
        this.clockOffset = 0
      }
      this.setStatus('connected')
      if (serverId) this.knownServerId = serverId
      this.cb.onAuthenticated(serverId)
    } catch (e) {
      if (e instanceof MAError && AUTH_ERRORS.has(e.code)) {
        this.setStatus('auth_failed', 'Music Assistant rejected the token. Create a new long-lived token and paste it again.')
        this.stopped = true
        this.ws?.close()
      } else {
        this.ws?.close()
      }
    }
  }

  private send(command: string, args?: Record<string, unknown>, timeoutMs = 30000): Promise<unknown> {
    const ws = this.ws
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.reject(new MAError(NOT_CONNECTED, 'Not connected'))
    const message_id = String(this.nextId++)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(message_id)
        reject(new MAError(NO_ANSWER, `Timed out: ${command}`))
      }, timeoutMs)
      this.pending.set(message_id, { resolve, reject, chunks: null, timer })
      ws.send(JSON.stringify(args ? { message_id, command, args } : { message_id, command }))
    })
  }

  call<T = unknown>(command: string, args?: Record<string, unknown>, timeoutMs?: number): Promise<T> {
    if (!this.authed) return Promise.reject(new MAError(NOT_CONNECTED, 'Not connected'))
    return this.send(command, args, timeoutMs) as Promise<T>
  }

  /** Image URL for an MA image, via the server's image proxy when possible. */
  /** Cover art always through MA's image proxy, never straight from a third-party CDN. */
  imageUrl(img: { proxy_id?: string | null } | null | undefined, size = 256): string | null {
    if (!img?.proxy_id) return null
    // MA serves only these sizes (0 = original); anything else is a 400
    const fit = [80, 160, 256, 512, 1024].find((s) => s >= size) ?? 1024
    return `${this.baseUrl}/imageproxy/${encodeURIComponent(img.proxy_id)}?size=${fit}`
  }

  /** Only addresses on the MA server itself. */
  absolute(url: string | null | undefined): string | null {
    if (!url) return null
    if (url.startsWith('/')) return this.baseUrl + url
    try {
      return new URL(url).origin === new URL(this.baseUrl).origin ? url : null
    } catch {
      return null
    }
  }
}
