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

/**
 * Music Assistant announces itself on the local network as `_mass._tcp` (mDNS), with its
 * `server_id`, `name` and `base_url` in the TXT record. Asks on every network adapter (a PC with
 * VPN or virtual-machine adapters would otherwise ask on the wrong one), waits a few seconds and
 * reports what answered. Nothing is stored or sent anywhere else.
 */
export function discoverServers(timeoutMs = 3500): Promise<FoundServer[]> {
  return new Promise((resolve) => {
    const found = new Map<string, FoundServer>()
    const instances: Bonjour[] = []
    for (const iface of lanAddresses()) {
      try {
        // the options go to multicast-dns, which accepts `interface`; the typings do not list it
        const bonjour = new Bonjour({ interface: iface } as unknown as ConstructorParameters<typeof Bonjour>[0])
        instances.push(bonjour)
        bonjour.find({ type: 'mass', protocol: 'tcp' }, (svc: Service) => {
          const txt = (svc.txt ?? {}) as Record<string, string>
          const id = txt.server_id || svc.name
          const addr = svc.addresses?.find((a) => !a.includes(':')) ?? svc.referer?.address ?? svc.host
          const base = txt.base_url && /^https?:\/\//.test(txt.base_url) ? txt.base_url : `http://${addr}:${svc.port}`
          found.set(id, { id, name: txt.name || svc.name, url: base.replace(/\/+$/, '') })
        })
      } catch {
        /* an adapter that cannot join multicast is skipped */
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
