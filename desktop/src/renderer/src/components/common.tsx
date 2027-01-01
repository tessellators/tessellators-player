import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BookAudio, Disc3, Mic2, ListMusic, Music2, Podcast } from 'lucide-react'
import { ma } from '../store'
import type { MediaItemImage, MediaType } from '../ma/types'

// ---------- artwork ----------

const FALLBACK_ICON: Record<string, ReactNode> = {
  artist: <Mic2 size={28} />,
  album: <Disc3 size={28} />,
  playlist: <ListMusic size={28} />,
  podcast: <Podcast size={28} />,
  podcast_episode: <Podcast size={28} />,
  audiobook: <BookAudio size={28} />
}

export function Art({
  image,
  url,
  size = 256,
  kind
}: {
  image?: MediaItemImage | null
  url?: string | null
  size?: number
  kind?: MediaType
}) {
  const src = url ?? ma()?.imageUrl(image, size) ?? null
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const ok = src && failed !== src
  return (
    <div className="art">
      {(!ok || loaded !== src) && <div className="art-fallback">{FALLBACK_ICON[kind ?? ''] ?? <Music2 size={28} />}</div>}
      {ok && (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className={loaded === src ? 'loaded' : ''}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
        />
      )}
    </div>
  )
}

// ---------- slider ----------

export function Slider({
  value,
  max,
  onCommit,
  onPreview,
  disabled,
  format,
  ariaLabel
}: {
  value: number
  max: number
  onCommit: (v: number) => void
  onPreview?: (v: number | null) => void
  disabled?: boolean
  format?: (v: number) => string
  ariaLabel: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const safeMax = max > 0 ? max : 1
  const shown = drag ?? value
  const pct = Math.max(0, Math.min(100, (shown / safeMax) * 100))

  const valueAt = useCallback(
    (clientX: number) => {
      const r = ref.current!.getBoundingClientRect()
      return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * safeMax
    },
    [safeMax]
  )

  const onDown = (e: React.PointerEvent) => {
    if (disabled || e.button !== 0) return
    ;(e.target as Element).setPointerCapture(e.pointerId)
    const v = valueAt(e.clientX)
    setDrag(v)
    onPreview?.(v)
  }
  const onMove = (e: React.PointerEvent) => {
    if (disabled) return
    const v = valueAt(e.clientX)
    setHover(v)
    if (drag != null) {
      setDrag(v)
      onPreview?.(v)
    }
  }
  const onUp = (e: React.PointerEvent) => {
    if (drag == null) return
    const v = valueAt(e.clientX)
    setDrag(null)
    onPreview?.(null)
    onCommit(v)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return
    const step = safeMax / 20
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onCommit(Math.min(safeMax, value + step))
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onCommit(Math.max(0, value - step))
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const tipVal = drag ?? hover
  return (
    <div
      ref={ref}
      className={`slider${disabled ? ' disabled' : ''}${drag != null ? ' dragging' : ''}`}
      role="slider"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(shown)}
      tabIndex={disabled ? -1 : 0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        setDrag(null)
        onPreview?.(null)
      }}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKey}
    >
      <div className="slider-track">
        <div className="slider-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="slider-thumb" style={{ left: `${pct}%` }} />
      {format && tipVal != null && !disabled && (
        <div className="slider-tip" style={{ left: `${(tipVal / safeMax) * 100}%` }}>
          {format(tipVal)}
        </div>
      )}
    </div>
  )
}

// ---------- context menu ----------

export interface MenuItem {
  label: string
  icon?: ReactNode
  onClick: () => void
  divider?: boolean
}

export function useMenu() {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const open = (e: React.MouseEvent, items: MenuItem[]) => {
    e.preventDefault()
    e.stopPropagation()
    // pressed with Enter or Space: there is no pointer, so the menu opens at the button
    const r = e.type === 'click' && e.detail === 0 ? e.currentTarget.getBoundingClientRect() : null
    setMenu({ x: r ? r.left : e.clientX, y: r ? r.bottom + 4 : e.clientY, items })
  }
  const node = menu ? <Menu {...menu} onClose={() => setMenu(null)} /> : null
  return { open, node }
}

/**
 * Keyboard for an open menu: focus moves in, the up and down arrows, Home and End move it,
 * Escape closes, and focus returns to where it was.
 */
export function useMenuKeys(ref: { current: HTMLElement | null }, open: boolean, selector: string, onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  useLayoutEffect(() => {
    const el = ref.current
    if (!open || !el) return
    const before = document.activeElement as HTMLElement | null
    const items = () => [...el.querySelectorAll<HTMLElement>(selector)]
    ;(items().find((i) => i.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const l = items()
      const i = l.findIndex((x) => x === document.activeElement || !!x.parentElement?.contains(document.activeElement))
      const to = { ArrowDown: (i + 1) % l.length, ArrowUp: i <= 0 ? l.length - 1 : i - 1, Home: 0, End: l.length - 1 }[e.key]
      if (e.key === 'Escape') close.current()
      else if (to != null) l[to]?.focus()
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      // only when focus is still in the menu: a click elsewhere has its own target
      if (el.contains(document.activeElement) || document.activeElement === document.body) before?.focus({ preventScroll: true })
    }
  }, [open])
}

function Menu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    setPos({
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8)
    })
  }, [x, y])
  useMenuKeys(ref, true, 'button', onClose)
  useEffect(() => {
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('blur', onClose)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])
  return (
    <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y }} role="menu" onKeyDown={(e) => e.key === 'Tab' && onClose()}>
      {items.map((it, i) => (
        <div key={i}>
          {it.divider && <hr />}
          <button
            role="menuitem"
            onClick={() => {
              onClose()
              it.onClick()
            }}
          >
            {it.icon}
            {it.label}
          </button>
        </div>
      ))}
    </div>
  )
}

// ---------- confirm dialog ----------

/** Asks before something is lost. Focus starts on Cancel; Escape cancels and focus goes back. */
export function Confirm({ title, action, onConfirm, onClose, children }: { title: string; action: string; onConfirm: () => void; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className="confirm-actions">
        <button className="btn" autoFocus onClick={() => ref.current?.close()}>
          Cancel
        </button>
        <button
          className="btn danger"
          onClick={() => {
            ref.current?.close()
            onConfirm()
          }}
        >
          {action}
        </button>
      </div>
    </dialog>
  )
}

// ---------- misc ----------

export function Spinner() {
  return <div className="spinner" aria-label="Loading" />
}

export function Eq({ playing }: { playing: boolean }) {
  return (
    <span className={`eq${playing ? '' : ' paused'}`} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  )
}

/** Re-render every `ms` while `active` and the window is visible (a hidden window does no work). */
export function useTicker(active: boolean, ms = 250): number {
  const [t, setT] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  useEffect(() => {
    const onChange = (): void => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  useEffect(() => {
    if (!active || !visible) return
    const id = setInterval(() => setT((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [active, visible, ms])
  return t
}

/** Debounced value. */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

/** 'light' or 'dark' for the Theme setting; 'system' follows the OS colour scheme live. */
export function useColorScheme(theme: 'system' | 'light' | 'dark' = 'system'): 'light' | 'dark' {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const on = (): void => setDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  if (theme !== 'system') return theme
  return dark ? 'dark' : 'light'
}
