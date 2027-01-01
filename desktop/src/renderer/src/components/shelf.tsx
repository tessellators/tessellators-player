import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { ma, openDetail, playMedia, useStore, type DetailKind } from '../store'
import type { MediaItem } from '../ma/types'
import { domainLabel, pickImage } from '../ma/media'
import { Art, useMenu } from './common'
import { itemMenu, MoreButton } from './media'

const OPENS: string[] = ['album', 'playlist', 'artist', 'podcast', 'audiobook']
const unique = (l: MediaItem[] | null | undefined): MediaItem[] => (l ?? []).filter((x, i, a) => x?.uri && x.media_type !== 'folder' && a.findIndex((y) => y.uri === x.uri) === i)

/**
 * One horizontal row of covers: no scroll bar; soft edges and arrow buttons show that it
 * scrolls and which way. Clicking a cover opens it (a track plays), the round button plays it.
 */
export function Shelf({ title, sub, items }: { title: string; sub?: string; items: MediaItem[] }) {
  const row = useRef<HTMLDivElement>(null)
  const menu = useMenu()
  const [edge, setEdge] = useState({ start: true, end: true })
  const measure = (): void => {
    const el = row.current
    if (el)
      setEdge({
        start: el.scrollLeft < 4,
        end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4
      })
  }
  useEffect(() => {
    measure()
    const el = row.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [items])
  const page = (dir: number): void =>
    row.current?.scrollBy({
      left: dir * row.current.clientWidth * 0.8,
      behavior: 'smooth'
    })
  if (!items.length) return null
  return (
    <section className="shelf" aria-label={title}>
      <h2 className="section">
        {title}
        {sub && <span className="shelf-sub">{sub}</span>}
      </h2>
      <div className={`shelf-wrap${edge.start ? '' : ' fade-start'}${edge.end ? '' : ' fade-end'}`}>
        <div className="shelf-row" ref={row} onScroll={measure}>
          {items.map((it) => (
            <div
              key={it.uri}
              className={`recent-item${it.media_type === 'artist' ? ' round' : ''}`}
              title={it.name}
              onContextMenu={(e) => menu.open(e, itemMenu(it))}
            >
              <div className="card-art">
                <Art image={pickImage(it)} size={256} kind={it.media_type} />
                <button
                  className="card-play"
                  title="Play"
                  aria-label={`Play ${it.name}`}
                  onClick={() => void playMedia(it.uri, it.media_type === 'track' || it.media_type === 'podcast' ? 'play' : 'replace')}
                >
                  <Play size={15} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
                </button>
              </div>
              <div className="card-text">
                <button className="card-open" onClick={() => (OPENS.includes(it.media_type) ? openDetail({ kind: it.media_type as DetailKind, item: it }, 'library') : void playMedia(it.uri, 'play'))}>
                  <span className="card-title">{it.name}</span>
                </button>
                <MoreButton name={it.name} onMenu={(e) => menu.open(e, itemMenu(it))} />
              </div>
            </div>
          ))}
        </div>
        {!edge.start && (
          <button className="shelf-arrow prev" title="Back" onClick={() => page(-1)}>
            <ChevronLeft size={18} />
          </button>
        )}
        {!edge.end && (
          <button className="shelf-arrow next" title="More" onClick={() => page(1)}>
            <ChevronRight size={18} />
          </button>
        )}
      </div>
      {menu.node}
    </section>
  )
}

/** What you started lately, newest first: the fast way back. Reloads each time Library opens. */
export function RecentlyPlayed({ active }: { active: boolean }) {
  const status = useStore((s) => s.status)
  const [items, setItems] = useState<MediaItem[]>([])
  useEffect(() => {
    const c = ma()
    if (!active || !c || status !== 'connected') return
    c.call<MediaItem[]>('music/recently_played_items', {
      limit: 16,
      media_types: ['album', 'playlist', 'artist', 'track', 'radio', 'podcast', 'audiobook'],
      // what the user started (an album, not each of its tracks), finished or not
      user_initiated_only: true,
      fully_played_only: false
    })
      .then((l) => setItems(unique(l).slice(0, 12)))
      .catch(() => setItems([]))
  }, [active, status])
  return <Shelf title="Recently played" items={items} />
}

interface Row {
  item_id: string
  provider: string
  name: string
  items?: MediaItem[]
  enabled_by_default?: boolean
}

/**
 * For you: the rows streaming providers offer through Music Assistant, such as Deezer's
 * Flow, mood and genre Flows or Tidal's and YouTube Music's mixes. MA lists the rows
 * (`music/recommendations`, only the user's providers) and, from 2.10 on, sends each row's items
 * on request (`music/recommendations/items`); older servers send them with the list.
 * MA's own library rows are left out: Library and Recently played already show those.
 */
export function ForYou({ active }: { active: boolean }) {
  const status = useStore((s) => s.status)
  const providers = useStore((s) => s.providers)
  const [rows, setRows] = useState<Row[]>([])
  const loaded = useRef(false)
  useEffect(() => {
    const c = ma()
    if (!active || loaded.current || !c || status !== 'connected') return
    loaded.current = true
    c.call<Row[]>('music/recommendations')
      .then((l) => setRows(l ?? []))
      .catch(() => (loaded.current = false))
  }, [active, status])
  useEffect(() => {
    if (status !== 'connected') loaded.current = false
  }, [status])
  const shown = rows.filter((r) => providers[r.provider]?.type === 'music' && r.enabled_by_default !== false && r.item_id !== 'recently_played')
  const many = new Set(shown.map((r) => r.provider)).size > 1
  return (
    <>
      {shown.map((r) => (
        <ForYouRow key={`${r.provider}/${r.item_id}`} row={r} sub={many && !r.name.toLowerCase().includes(providers[r.provider].domain) ? domainLabel(providers[r.provider].domain, providers) : undefined} />
      ))}
    </>
  )
}

/** Loads its items once it comes near the screen, so a long list of rows costs nothing up front. */
function ForYouRow({ row, sub }: { row: Row; sub?: string }) {
  const [items, setItems] = useState<MediaItem[]>(unique(row.items))
  const probe = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (items.length || near || !probe.current) return
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '300px' })
    io.observe(probe.current)
    return () => io.disconnect()
  }, [items.length, near])
  useEffect(() => {
    if (!near || items.length) return
    ma()
      ?.call<MediaItem[]>('music/recommendations/items', {
        provider: row.provider,
        item_id: row.item_id
      })
      .then((l) => setItems(unique(l).slice(0, 24)))
      .catch(() => undefined)
  }, [near])
  if (!items.length) return <div ref={probe} style={{ height: 1 }} />
  return <Shelf title={row.name} sub={sub} items={items} />
}
