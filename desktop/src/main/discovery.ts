import { networkInterfaces } from 'node:os'
import { Bonjour, type Service } from 'bonjour-service'

export interface FoundServer {
  id: string
  name: string
  url: string
}

/** Every LAN-facing IPv4 address of this computer (not loopback, not link-local 169.254.x). */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a): a is NonNullable<typeof a> => !!a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
}

interface MdnsSocket {
  on(event: 'error' | 'warning', listener: (err: Error) => void): void
}

/**
 * One mDNS browser on one adapter. The first try shares UDP 5353 with the system's own responder
 * (macOS mDNSResponder, Windows, Avahi). On macOS and Linux the socket binds to all addresses
 * (0.0.0.0) and only joins the group on `iface`: binding 5353 to the adapter's own address clashes
 * with mDNSResponder (EADDRINUSE) and would not receive multicast there anyway. Windows keeps the
 * per-adapter bind it has always used. If 5353 cannot be shared, the second try asks from a
 * random port, and Music Assistant answers that port directly (an mDNS "one-shot" query).
 * Socket errors never leave this function, so discovery can fail but never crash the app.
 */
function browse(iface: string, shared: boolean, onFound: (svc: Service) => void, track: (b: Bonjour) => void): void {
  let failed = false
  const opts = shared
    ? { interface: iface, bind: process.platform === 'win32' ? iface : '0.0.0.0' }
    : { interface: iface, bind: false }
  // the options go to multicast-dns, which accepts `interface` and `bind`; the typings do not list them
  const bonjour = new Bonjour(opts as unknown as ConstructorParameters<typeof Bonjour>[0], () => {
    /* a failed reply to another computer's query does not matter here */
  })
  track(bonjour)
  const mdns = (bonjour as unknown as { server: { mdns: MdnsSocket } }).server.mdns
  mdns.on('warning', () => {
    /* e.g. an adapter that cannot join the multicast group */
  })
  mdns.on('error', () => {
    if (failed) return
    failed = true
    try {
      bonjour.destroy()
    } catch {
      /* already closed */
    }
    if (shared) browse(iface, false, onFound, track)
  })
  bonjour.find({ type: 'mass', protocol: 'tcp' }, onFound)
}

/**
 * Music Assistant announces itself on the local network as `_mass._tcp` (mDNS), with its
 * `server_id`, `name` and `base_url` in the TXT record. Asks on every network adapter (a PC with
 * VPN or virtual-machine adapters would otherwise ask on the wrong one), waits a few seconds and
 * reports what answered. Nothing is stored or sent anywhere else. Resolves with an empty list
 * when discovery is not possible; the user then enters the address by hand.
 */
export function discoverServers(timeoutMs = 3500): Promise<FoundServer[]> {
  return new Promise((resolve) => {
    const found = new Map<string, FoundServer>()
    const instances: Bonjour[] = []
    const onFound = (svc: Service): void => {
      const txt = (svc.txt ?? {}) as Record<string, string>
      const id = txt.server_id || svc.name
      const addr = svc.addresses?.find((a) => !a.includes(':')) ?? svc.referer?.address ?? svc.host
      // a base_url on a .local name can resolve to an address that never answers (#42): use the IPv4 address
      let base = txt.base_url && /^https?:\/\//.test(txt.base_url) ? txt.base_url : `http://${addr}:${svc.port}`
      try {
        const u = new URL(base)
        const v4 = svc.addresses?.find((a) => !a.includes(':'))
        if (v4 && u.hostname.toLowerCase().endsWith('.local')) {
          u.hostname = v4
          base = u.toString()
        }
      } catch {
        base = `http://${addr}:${svc.port}`
      }
      found.set(id, { id, name: txt.name || svc.name, url: base.replace(/\/+$/, '') })
    }
    for (const iface of lanAddresses()) {
      try {
        browse(iface, true, onFound, (b) => instances.push(b))
      } catch {
        /* an adapter that cannot be used is skipped */
      }
    }
    setTimeout(() => {
      for (const b of instances) {
        try {
          b.destroy()
        } catch {
          /* already closed */
        }
      }
      resolve([...found.values()].sort((a, b) => a.name.localeCompare(b.name)))
    }, timeoutMs)
  })
}
