import { useEffect, useState } from 'react'
import { ExternalLink, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { ABOUT_LINKS, AI_NOTICE, OPEN_SOURCE } from '../../../shared/about'
import type { AppSettings, MediaKeyStatus, Theme } from '../../../shared/ipc'
import { Confirm, Segmented } from '../components/common'
import { PRIVACY_URL, updateLine, useOfferedUpdate, useUpdateStatus } from '../components/update'
import { connect, disconnect, forgetPlaces, useStore } from '../store'
import { SetupView } from './SetupView'

const THEME_OPTIONS: Array<[Theme, string]> = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark']
]

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`switch${on ? ' on' : ''}`} onClick={() => onChange(!on)} />
}

export function SettingsView() {
  const config = useStore((s) => s.config)
  const status = useStore((s) => s.status)
  const serverInfo = useStore((s) => s.serverInfo)
  const [keys, setKeys] = useState<MediaKeyStatus | null>(null)
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState<'forget' | 'delete' | null>(null)
  const updateStatus = useUpdateStatus()
  const offered = useOfferedUpdate()
  // a manual check says what it found, even when nothing changed
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState<string | null>(null)
  const checkNow = async (): Promise<void> => {
    setChecking(true)
    setChecked(null)
    const [r] = await Promise.all([window.desk.checkForUpdate(), new Promise((ok) => setTimeout(ok, 800))])
    setChecking(false)
    if (r.state === 'current') setChecked(`You have the latest version (${config?.version})`)
    else if (r.state === 'error') setChecked(`Couldn't check. ${r.error ?? ''}`)
    setTimeout(() => setChecked(null), 8000)
  }

  useEffect(() => {
    void window.desk.mediaKeyStatus().then(setKeys)
  }, [config?.settings.mediaKeys])

  useEffect(() => {
    if (status === 'connected') setEditing(false)
  }, [status])

  if (!config) return null
  const s = config.settings
  const loginLabel = config.platform === 'darwin' ? 'Open at login' : 'Start with Windows'
  const update = async (patch: Partial<AppSettings>) => {
    const next = await window.desk.updateSettings(patch)
    useStore.setState({ config: next })
  }

  const forget = async () => {
    disconnect()
    forgetPlaces()
    const next = await window.desk.clearToken()
    useStore.setState({ config: next, status: 'idle' })
  }
  const deleteAll = async () => {
    disconnect()
    await window.desk.deleteAllData()
  }

  if (editing) return <SetupView onCancel={() => setEditing(false)} />

  return (
    <div className="view-inner settings">
      {asking === 'forget' && (
        <Confirm title="Forget the token?" action="Forget token" onClose={() => setAsking(null)} onConfirm={() => void forget()}>
          <p>The app disconnects and asks for a token before you can use it again. Your settings stay.</p>
        </Confirm>
      )}
      {asking === 'delete' && (
        <Confirm title="Delete all app data?" action="Delete all" onClose={() => setAsking(null)} onConfirm={() => void deleteAll()}>
          <p>This can't be undone. It deletes from this computer:</p>
          <ul>
            <li>your Music Assistant token</li>
            <li>the server address</li>
            <li>recent searches and the last screen</li>
            <li>all settings and cached covers</li>
          </ul>
          <p>Your Music Assistant server and your music stay as they are. The app starts again with the setup.</p>
        </Confirm>
      )}
      <h1 className="view-title">Settings</h1>

      <div className="set-group">
        <div className="set-row">
          <div>
            <div className="label">Music Assistant</div>
            <div className="desc">
              {s.serverUrl}
              {serverInfo ? ` · version ${serverInfo.server_version}` : ''}
            </div>
          </div>
          <div className="status-line">
            <span className={`dot ${status === 'connected' ? 'playing' : status === 'auth_failed' ? '' : 'paused'}`} style={status === 'auth_failed' ? { background: 'var(--danger)' } : undefined} />
            {status === 'connected' ? 'Connected' : status === 'auth_failed' ? 'Token rejected' : status === 'idle' ? 'Not connected' : 'Connecting…'}
          </div>
        </div>
        <div className="set-row">
          <div>
            <div className="label">Server and token</div>
            <div className="desc">Change the address or paste a new token.</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => void connect()} title="Reconnect">
              <RefreshCw size={15} /> Reconnect
            </button>
            <button className="btn" onClick={() => setEditing(true)}>
              Change
            </button>
          </div>
        </div>
        <div className="set-row">
          <div>
            <div className="label">Forget token</div>
            <div className="desc">Deletes the stored token from this PC. Revoke it in Music Assistant too if it leaked.</div>
          </div>
          <button
            className="btn danger"
            onClick={() => setAsking('forget')}
          >
            <LogOut size={15} /> Forget
          </button>
        </div>
        <div className="set-row">
          <div>
            <div className="label">Delete all app data</div>
            <div className="desc">Deletes the token, the server address, recent searches and all settings from this computer.</div>
          </div>
          <button className="btn danger" onClick={() => setAsking('delete')}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>

      <div className="set-group">
        <div className="set-row">
          <div>
            <div className="label">Theme</div>
            <div className="desc">System follows the light or dark setting of {config.platform === 'darwin' ? 'macOS' : 'Windows'}.</div>
          </div>
          <Segmented label="Theme" value={s.theme} options={THEME_OPTIONS} onChange={(v) => void update({ theme: v })} />
        </div>
      </div>

      <div className="set-group">
        <div className="set-row">
          <div>
            <div className="label">Media keys</div>
            <div className="desc">
              {config.platform === 'darwin'
                ? 'Media keys, headphone buttons and Control Center’s Now Playing control the selected player.'
                : 'Play/pause, next and previous keys control the selected player.'}
              {config.platform !== 'darwin' && keys?.enabled && keys.failed.length > 0 ? ` Another app holds: ${keys.failed.join(', ')}.` : ''}
            </div>
          </div>
          <Switch label="Media keys" on={s.mediaKeys} onChange={(v) => void update({ mediaKeys: v })} />
        </div>
        <div className="set-row">
          <div>
            <div className="label">Close to tray</div>
            <div className="desc">The close button hides the window; quit from the tray icon.</div>
          </div>
          <Switch label="Close to tray" on={s.closeToTray} onChange={(v) => void update({ closeToTray: v })} />
        </div>
        <div className="set-row">
          <div>
            <div className="label">{loginLabel}</div>
            <div className="desc">Only takes effect in the installed app.</div>
          </div>
          <Switch label={loginLabel} on={s.startWithWindows} onChange={(v) => void update({ startWithWindows: v })} />
        </div>
        <div className="set-row">
          <div>
            <div className="label">Minimize to mini player</div>
            <div className="desc">Minimizing opens the mini player instead of hiding the window in the taskbar.</div>
          </div>
          <Switch label="Minimize to mini player" on={s.minimizeToMini} onChange={(v) => void update({ minimizeToMini: v })} />
        </div>
        <div className="set-row">
          <div>
            <div className="label">Keep mini player on top</div>
            <div className="desc">Also the pin in the mini player.</div>
          </div>
          <Switch label="Keep mini player on top" on={s.pinMini} onChange={(v) => void update({ pinMini: v })} />
        </div>
        <div className="set-row">
          <div>
            <div className="label">Keep main window on top</div>
            <div className="desc">Also the pin in the title bar.</div>
          </div>
          <Switch label="Keep main window on top" on={s.pinFull} onChange={(v) => void update({ pinFull: v })} />
        </div>
      </div>

      <div className="set-group">
        <div className="set-row">
          <div>
            <div className="label">Check for updates automatically</div>
            <div className="desc">
              Once a day, asks GitHub whether a new version is out. GitHub sees your IP address and the app version; nothing else is sent.{' '}
              <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
                Details
              </a>
            </div>
          </div>
          <Switch label="Check for updates automatically" on={s.updateCheck === 'on'} onChange={(v) => void update({ updateCheck: v ? 'on' : 'off' })} />
        </div>
      </div>

      <div className="set-group">
        <div className="set-row">
          <div>
            <div className="label">Keyboard</div>
            <div className="desc">Space play/pause · Ctrl+→ next · Ctrl+← previous · Ctrl+K search · Ctrl+M mini player · 1–4 switch views</div>
          </div>
        </div>
      </div>

      <section className="set-group about" aria-label="About">
        <div className="set-row">
          <div>
            <h2 className="label">Player for Music Assistant</h2>
            <div className="desc">by Tessellators</div>
            <div className="desc">Version {config.version}</div>
            <div className="desc update-line">
              <span role="status">{checking ? 'Checking…' : (checked ?? updateLine(updateStatus, s.updateSkipped))}</span>
              {offered && (
                <>
                  {' · '}
                  <a href={offered.url} target="_blank" rel="noreferrer">
                    Download
                  </a>
                </>
              )}
            </div>
          </div>
          <button className="btn" disabled={checking || updateStatus.state === 'checking'} onClick={() => void checkNow()}>
            <RefreshCw size={15} className={checking ? 'spin' : ''} /> Check now
          </button>
        </div>
        <div className="set-row about-body">
          <p>{OPEN_SOURCE}</p>
          <div className="about-links">
            {ABOUT_LINKS.map(([label, url]) => (
              <button key={url} className="btn ghost" data-href={url} onClick={() => window.open(url)}>
                {label} <ExternalLink size={14} aria-hidden />
              </button>
            ))}
          </div>
          <p className="about-note">{AI_NOTICE}</p>
        </div>
      </section>
    </div>
  )
}
