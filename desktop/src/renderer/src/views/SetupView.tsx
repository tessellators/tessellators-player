import { useEffect, useState } from 'react'
import { ExternalLink, KeyRound } from 'lucide-react'
import { checkServerUrl } from '../../../shared/netpolicy'
import { confirmServer, connect, useStore } from '../store'
import { Spinner } from '../components/common'
import { BrandMark } from '../components/BrandMark'

export function SetupView({ onCancel }: { onCancel?: () => void }) {
  const config = useStore((s) => s.config)
  const status = useStore((s) => s.status)
  const statusDetail = useStore((s) => s.statusDetail)
  const otherServer = useStore((s) => s.otherServer)
  const [url, setUrl] = useState(config?.settings.serverUrl ?? '')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reachable, setReachable] = useState<null | { ok: boolean; text: string }>(null)
  const [found, setFound] = useState<Array<{ id: string; name: string; url: string }> | null>(null)

  // Music Assistant announces itself on the network: offer what answers instead of asking for an address
  useEffect(() => {
    let live = true
    // never filled in by itself: any device can announce a server, so the user picks one
    void window.desk.discoverServers().then((list) => live && setFound(list))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (config?.settings.serverUrl) setUrl(config.settings.serverUrl)
  }, [config?.settings.serverUrl])

  // check that the server answers before asking for the token
  useEffect(() => {
    const u = url.trim().replace(/\/+$/, '')
    if (!/^https?:\/\/[^\s/]+/.test(u)) {
      setReachable(null)
      return
    }
    // the address rule comes before any request: plain http never goes to a public host
    const problem = checkServerUrl(u)
    if (problem) {
      setReachable({ ok: false, text: problem })
      return
    }
    const ctl = new AbortController()
    const id = setTimeout(() => {
      fetch(u + '/info', { signal: ctl.signal, redirect: 'error' })
        .then((r) => r.json())
        .then((info: { server_version?: string; schema_version?: number }) =>
          setReachable(
            info.server_version
              ? { ok: true, text: `Music Assistant ${info.server_version} found` }
              : { ok: false, text: 'That address answers, but not as Music Assistant.' }
          )
        )
        .catch(() => !ctl.signal.aborted && setReachable({ ok: false, text: 'No Music Assistant at this address.' }))
    }, 400)
    return () => {
      clearTimeout(id)
      ctl.abort()
    }
  }, [url])

  useEffect(() => {
    if (!busy) return
    if (status === 'connected') setBusy(false)
    if (status === 'auth_failed') {
      setBusy(false)
      setError(statusDetail ?? 'The token was rejected.')
    }
  }, [status, statusDetail, busy])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!token.trim() && !config?.hasToken) {
      setError('Paste a token first.')
      return
    }
    setBusy(true)
    try {
      await window.desk.setConnection(url, token)
      setToken('')
      await connect()
    } catch (err) {
      setBusy(false)
      setError((err as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  }

  const profileUrl = url.trim().replace(/\/+$/, '') + '/#/settings/profile'

  return (
    <div className="setup">
      <form className="setup-card" onSubmit={submit}>
        <BrandMark size={44} />
        <h1>Connect to Music Assistant</h1>
        <p className="lead">The player needs your server address and a long-lived token. The token is encrypted on this PC. If your server offers https, use that address: plain http is not encrypted on your network.</p>
        <ol className="steps">
          <li>
            <span>
              Open your Music Assistant profile page
              {!checkServerUrl(url) && (
                <>
                  {' '}
                  <a href={profileUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    (open it) <ExternalLink size={12} />
                  </a>
                </>
              )}
              .
            </span>
          </li>
          <li>Under “Long-lived access tokens”, create a token named “Player”.</li>
          <li>Copy the token and paste it below.</li>
        </ol>
        <div className="field">
          <label>On your network</label>
          {found === null && <span className="hint">Looking for Music Assistant…</span>}
          {found?.length === 0 && <span className="hint">None found. Type the address below.</span>}
          {found?.map((f) => (
            <button key={f.id} type="button" className={`found${url === f.url ? ' on' : ''}`} onClick={() => setUrl(f.url)}>
              <strong>{f.name}</strong>
              <span>{f.url}</span>
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="url">Server address</label>
          <input id="url" value={url} placeholder="http://homeassistant.local:8095" onChange={(e) => setUrl(e.target.value)} spellCheck={false} />
          {reachable && <span className="hint" style={{ color: reachable.ok ? 'var(--ok)' : 'var(--danger)' }}>{reachable.text}</span>}
        </div>
        <div className="field">
          <label htmlFor="token">Token</label>
          <input
            id="token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={config?.hasToken ? 'Leave empty to keep the stored token' : 'Paste your token'}
            autoFocus
            spellCheck={false}
          />
        </div>
        {config && !config.encryptionAvailable && (
          <div className="error-box">Secure storage (Keychain on macOS, DPAPI on Windows) is not available, so the token cannot be saved.</div>
        )}
        {(error ?? (status === 'auth_failed' ? statusDetail : null)) && <div className="error-box">{error ?? statusDetail}</div>}
        {otherServer && url.trim().replace(/\/+$/, '') === config?.settings.serverUrl && (
          <button className="btn" type="button" style={{ marginBottom: 16 }} disabled={busy} onClick={() => { setError(null); void confirmServer(otherServer) }}>
            This is my server, connect
          </button>
        )}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? <Spinner /> : <KeyRound size={16} />} {busy ? 'Connecting…' : 'Connect'}
          </button>
          {onCancel && (
            <button className="btn" type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
