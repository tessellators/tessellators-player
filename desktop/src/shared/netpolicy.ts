/**
 * Where plain http is acceptable. Music Assistant on a home network usually has no TLS, so http is
 * allowed to hosts that only exist inside a home network or a private VPN; https is required for
 * everything else. Same rules as the Android app (ma/NetworkPolicy.kt).
 */
export function isPrivateHost(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost') return true
  if (['.local', '.lan', '.home.arpa', '.internal', '.ts.net'].some((s) => host.endsWith(s))) return true
  const v4 = host.split('.')
  if (v4.length === 4 && v4.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) {
    const [a, b] = v4.map(Number)
    return (
      a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) // CGNAT, used by VPNs such as Tailscale
    )
  }
  // loopback, unique local fc00::/7, link-local fe80::/10; a short first group such as fc:: is another network
  if (host.includes(':')) return host === '::1' || /^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host)
  return false
}

/** null when the address may be used, else the reason it may not. */
export function checkServerUrl(url: string): string | null {
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return 'That is not a valid address.'
  }
  if (u.protocol === 'https:') return null
  if (u.protocol !== 'http:') return 'The address must start with http:// or https://'
  return isPrivateHost(u.hostname) ? null : `Plain http is only allowed on your home network or a private VPN. Use https for ${u.hostname}.`
}

/**
 * The address to offer for a server that announced itself on the network, or null for none. Any
 * device can announce anything, so its `base_url` only counts when it stays in the private network;
 * otherwise the device's address is used. Plain http on a `.local` name becomes that address too,
 * because the name can lead to one that never answers. An https address stays as it is, or its
 * certificate would not match.
 */
export function announcedUrl(baseUrl: string | undefined, from: string, port: number): string | null {
  const own = from.includes(':') ? `[${from}]` : from
  let url = `http://${own}:${port}`
  try {
    const u = new URL(baseUrl ?? '')
    if (/^https?:$/.test(u.protocol) && isPrivateHost(u.hostname)) {
      if (u.protocol === 'http:' && u.hostname.toLowerCase().endsWith('.local')) u.hostname = own
      url = `${u.protocol}//${u.host}${u.pathname}`.replace(/\/+$/, '')
    }
  } catch {
    /* no usable base_url */
  }
  return checkServerUrl(url) ? null : url
}

/**
 * True when the user must confirm the server before it gets the token: plain http cannot prove who
 * answers, and this is not the server that accepted the token before. With https the certificate
 * answers that question. Not a proof on http: the ID of a server is no secret.
 */
export function needsConfirmation(url: string, knownId: string | null, answeringId: unknown): boolean {
  return !!knownId && !/^https:/i.test(url.trim()) && answeringId !== knownId
}

/** What the page may load over the network: only the servers in the list, over http(s) or WebSocket. */
export function requestAllowed(url: string, servers: string[]): boolean {
  const origin = (s: string): string | null => {
    try {
      return new URL(s.trim().replace(/^ws/i, 'http')).origin
    } catch {
      return null
    }
  }
  const to = origin(url)
  return !!to && to !== 'null' && servers.some((s) => origin(s) === to)
}
