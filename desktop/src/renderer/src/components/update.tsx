import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import type { UpdateStatus } from '../../../shared/ipc'
import { useStore } from '../store'

export const PRIVACY_URL = 'https://github.com/tessellators/tessellators-player#update-check-opt-in'

// one subscription for the whole renderer
let current: UpdateStatus = { state: 'idle' }
const listeners = new Set<(s: UpdateStatus) => void>()
let started = false
function start(): void {
  if (started) return
  started = true
  const push = (s: UpdateStatus): void => {
    current = s
    for (const l of listeners) l(s)
  }
  void window.desk.getUpdateStatus().then(push)
  window.desk.onUpdateStatus(push)
}

export function useUpdateStatus(): UpdateStatus {
  const [s, setS] = useState(current)
  useEffect(() => {
    start()
    listeners.add(setS)
    setS(current)
    return () => void listeners.delete(setS)
  }, [])
  return s
}

/** An update the user has not skipped. */
export function useOfferedUpdate(): UpdateStatus['latest'] {
  const s = useUpdateStatus()
  const skipped = useStore((st) => st.config?.settings.updateSkipped)
  return s.state === 'available' && s.latest && s.latest.version !== skipped ? s.latest : null
}

let dismissed: string | null = null

/** The consent card once after setup, then the "new version" card when there is one. */
export function UpdateNotices() {
  const status = useStore((s) => s.status)
  const ask = useStore((s) => s.config?.settings.updateCheck === 'ask')
  const offered = useOfferedUpdate()
  const [, rerender] = useState(0)
  const answer = async (v: 'on' | 'off'): Promise<void> => {
    const next = await window.desk.updateSettings({ updateCheck: v })
    useStore.setState({ config: next })
  }

  if (status === 'connected' && ask) {
    return (
      <div className="notice-card" role="dialog" aria-label="Update check">
        <div className="notice-title">Check for new versions?</div>
        <div className="notice-text">
          Once a day the app can ask GitHub whether a new version is out. GitHub sees your IP address and the app version. Nothing about your server or music is sent.{' '}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
            Details
          </a>
        </div>
        <div className="notice-actions">
          <button className="btn" onClick={() => void answer('off')}>
            No thanks
          </button>
          <button className="btn primary" onClick={() => void answer('on')}>
            Check daily
          </button>
        </div>
      </div>
    )
  }
  if (!offered || dismissed === offered.version) return null
  return (
    <div className="notice-card" role="status" aria-label="Update available">
      <button className="notice-close" title="Later" onClick={() => ((dismissed = offered.version), rerender((n) => n + 1))}>
        <X size={14} />
      </button>
      <div className="notice-title">Version {offered.version} is available</div>
      {offered.summary.length > 0 && (
        <ul className="notice-list">
          {offered.summary.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      <div className="notice-actions">
        <button
          className="btn"
          onClick={async () => {
            const next = await window.desk.skipUpdate(offered.version)
            useStore.setState({ config: next })
          }}
        >
          Skip this version
        </button>
        <a className="btn primary" href={offered.url} target="_blank" rel="noreferrer" onClick={() => ((dismissed = offered.version), rerender((n) => n + 1))}>
          <Download size={15} /> Download
        </a>
      </div>
    </div>
  )
}

function when(ts?: number): string {
  if (!ts) return ''
  const d = new Date(ts)
  const today = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return today ? `today ${time}` : `${d.toLocaleDateString()} ${time}`
}

export function updateLine(s: UpdateStatus, skipped: string | null | undefined): string {
  switch (s.state) {
    case 'checking':
      return 'Checking…'
    case 'available':
      return s.latest?.version === skipped ? `Up to date (skipped ${s.latest?.version}) · checked ${when(s.checkedAt)}` : `Version ${s.latest?.version} available`
    case 'current':
      return `Up to date · checked ${when(s.checkedAt)}`
    case 'error':
      return `Couldn't check (${s.error ?? 'offline'})`
    default:
      return 'Not checked yet'
  }
}
