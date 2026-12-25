import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Infinity as Endless, ListMusic, ListPlus, Play, Trash2, X } from 'lucide-react'
import { keepGoing, playback, queueOps, selectedPlayer, selectedQueue, useStore } from '../store'
import { fmtTime, itemSubtitle, pickImage } from '../ma/media'
import type { Album } from '../ma/types'
import { Art, Eq, useMenu } from '../components/common'

export function QueueView() {
  const items = useStore((s) => s.queueItems)
  useStore((s) => s.queues)
  useStore((s) => s.players)
  const queue = selectedQueue()
  const player = selectedPlayer()
  const menu = useMenu()
  const [dragId, setDragId] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; below: boolean } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const curId = queue?.current_item?.queue_item_id
  const curPos = items.findIndex((i) => i.queue_item_id === curId)
  const playing = queue?.state === 'playing'
  const remaining = curPos >= 0 ? items.slice(curPos + 1).reduce((n, i) => n + (i.duration ?? 0), 0) : 0
  // MA only reorders upcoming items; the current and played ones are fixed
  const movable = (pos: number) => pos > curPos

  const onDrop = (targetId: string, below: boolean) => {
    if (!dragId || dragId === targetId) return
    const from = items.findIndex((i) => i.queue_item_id === dragId)
    let to = items.findIndex((i) => i.queue_item_id === targetId)
    if (from < 0 || to < 0) return
    if (below) to += 1
    if (to > from) to -= 1
    to = Math.max(to, curPos + 1)
    if (to !== from) queueOps.move(dragId, to - from)
  }

  if (!queue) {
    return (
      <div className="empty" style={{ height: '100%' }}>
        <ListMusic size={56} />
        <div className="big">No queue</div>
        <div>Pick a player first.</div>
      </div>
    )
  }

  return (
    <div className="view-inner">
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20 }}>
        <div>
          <h1 className="view-title" style={{ marginBottom: 4 }}>
            Queue
          </h1>
          <div style={{ color: 'var(--text-3)', marginBottom: 20 }}>
            {player?.name} · {queue.items} {queue.items === 1 ? 'track' : 'tracks'}
            {remaining ? ` · ${fmtTime(remaining)} left` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <KeepGoing />
          {confirmClear ? (
            <>
              <button className="btn danger" onClick={() => { queueOps.clear(); setConfirmClear(false) }}>
                <Trash2 size={16} /> Clear the whole queue
              </button>
              <button className="btn" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => setConfirmClear(true)} disabled={!queue.items}>
              <Trash2 size={16} /> Clear
            </button>
          )}
        </div>
      </div>

      {items.length === 0 && (
        <div className="empty">
          <ListMusic size={48} />
          <div className="big">The queue is empty</div>
          <div>Search for something and press play.</div>
        </div>
      )}

      <div className="rows">
        {items.map((qi, pos) => {
          const isCur = qi.queue_item_id === curId
          const can = movable(pos)
          const t = qi.media_item
          const cls = [
            'row',
            isCur ? 'current' : '',
            curPos >= 0 && pos < curPos ? 'played' : '',
            dragId === qi.queue_item_id ? 'dragging' : '',
            drop?.id === qi.queue_item_id ? (drop.below ? 'drop-below' : 'drop-above') : ''
          ].join(' ')
          return (
            <div
              key={qi.queue_item_id}
              className={cls}
              style={{ gridTemplateColumns: '28px 44px minmax(0,1fr) minmax(0,0.8fr) 64px 140px' }}
              draggable={can}
              onDragStart={(e) => {
                setDragId(qi.queue_item_id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragEnd={() => {
                setDragId(null)
                setDrop(null)
              }}
              onDragOver={(e) => {
                if (!dragId || (!can && !isCur)) return
                e.preventDefault()
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                const below = isCur ? true : e.clientY > r.top + r.height / 2
                setDrop({ id: qi.queue_item_id, below })
              }}
              onDragLeave={() => setDrop((d) => (d?.id === qi.queue_item_id ? null : d))}
              onDrop={(e) => {
                e.preventDefault()
                if (drop) onDrop(drop.id, drop.below)
                setDrop(null)
                setDragId(null)
              }}
              onDoubleClick={() => queueOps.playIndex(qi.queue_item_id)}
              onContextMenu={(e) =>
                menu.open(e, [
                  { label: 'Play now', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => queueOps.playIndex(qi.queue_item_id) },
                  ...(can ? [{ label: 'Play next', icon: <ListPlus size={15} />, onClick: () => queueOps.playNext(qi.queue_item_id) }] : []),
                  ...(!isCur ? [{ label: 'Remove from queue', icon: <X size={15} />, onClick: () => queueOps.remove(qi.queue_item_id), divider: true }] : [])
                ])
              }
            >
              <div className="row-idx">{isCur ? <Eq playing={playing} /> : can ? <GripVertical size={14} style={{ cursor: 'grab' }} /> : (qi.index ?? pos) + 1}</div>
              <div style={{ width: 44 }}>
                <Art image={pickImage(qi)} size={80} />
              </div>
              <div className="row-main">
                <div className="row-title">{t?.name ?? qi.name}</div>
                <div className="row-sub">{itemSubtitle(t)}</div>
              </div>
              <div className="row-col">{(t?.album as Album | undefined)?.name ?? ''}</div>
              <div className="row-dur">{fmtTime(qi.duration)}</div>
              <div className="row-actions">
                <button className="icon-btn" title="Play" onClick={() => queueOps.playIndex(qi.queue_item_id)}>
                  <Play size={15} fill="currentColor" />
                </button>
                {can && pos > curPos + 1 && (
                  <button className="icon-btn" title="Move up" onClick={() => queueOps.move(qi.queue_item_id, -1)}>
                    <ArrowUp size={16} />
                  </button>
                )}
                {can && pos < items.length - 1 && (
                  <button className="icon-btn" title="Move down" onClick={() => queueOps.move(qi.queue_item_id, 1)}>
                    <ArrowDown size={16} />
                  </button>
                )}
                {!isCur && (
                  <button className="icon-btn" title="Remove" onClick={() => queueOps.remove(qi.queue_item_id)}>
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {menu.node}
    </div>
  )
}

/** Plexamp's radio, Spotify's autoplay: MA adds similar tracks when the queue runs out. */
function KeepGoing() {
  useStore((s) => s.queues)
  const q = selectedQueue()
  const on = keepGoing(q)
  // MA refuses autoplay while repeat is on
  const blocked = !on && !!q && q.repeat_mode !== 'off' && q.repeat_mode !== 'unknown'
  return (
    <button
      className={`chip toggle${on ? ' on' : ''}`}
      aria-pressed={on}
      disabled={!q || blocked}
      onClick={playback.toggleKeepGoing}
      title={blocked ? 'Turn repeat off to keep the music going' : 'When the queue ends, Music Assistant adds similar tracks'}
    >
      <Endless size={15} /> Keep the music going
    </button>
  )
}
