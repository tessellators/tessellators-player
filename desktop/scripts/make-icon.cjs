// Renders the app, tray and taskbar-button icons from SVG with Electron itself.
// Run: npx electron scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron')
const { writeFileSync, mkdirSync, mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const tmp = mkdtempSync(join(tmpdir(), 'player-icon-'))
let n = 0

const root = join(__dirname, '..')

const appIcon = (s) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8b6cff"/><stop offset=".55" stop-color="#ff6fb1"/><stop offset="1" stop-color="#ffc36b"/>
    </linearGradient>
    <radialGradient id="shine" cx=".28" cy=".2" r=".9">
      <stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="118" fill="url(#bg)"/>
  <rect x="16" y="16" width="480" height="480" rx="118" fill="url(#shine)"/>
  <circle cx="256" cy="256" r="150" fill="#0b0b12"/>
  <circle cx="256" cy="256" r="118" fill="none" stroke="#fff" stroke-opacity=".10" stroke-width="6"/>
  <circle cx="256" cy="256" r="84" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="6"/>
  <path d="M226 196 L318 256 L226 316 Z" fill="#fff" stroke="#fff" stroke-width="14" stroke-linejoin="round"/>
</svg>`

const glyph = (path, s = 32) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="#ffffff">${path}</svg>`

const GLYPHS = {
  'thumb-play.png': '<path d="M8 5.5v13l10.5-6.5z"/>',
  'thumb-pause.png': '<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>',
  'thumb-next.png': '<path d="M5.5 5.5v13l9-6.5z"/><rect x="16" y="5.5" width="2.6" height="13" rx="1"/>',
  'thumb-prev.png': '<path d="M18.5 5.5v13l-9-6.5z"/><rect x="5.4" y="5.5" width="2.6" height="13" rx="1"/>'
}

// 15 s back and forward: Lucide's rotate-ccw and rotate-cw around "15", as in player.tsx
const FIFTEEN = '<g stroke-width="1.6"><path d="M8.2 9.6 10 8.4v7.2"/><path d="M15.8 8.4h-2.9l-.3 3.1c.5-.3 1-.4 1.5-.4a2.25 2.25 0 0 1 0 4.5c-.8 0-1.4-.3-1.8-.8"/></g>'
const outline = (path) => `<g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}${FIFTEEN}</g>`
GLYPHS['thumb-back-15.png'] = outline('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>')
GLYPHS['thumb-forward-15.png'] = outline('<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>')

async function render(svg, size) {
  const win = new BrowserWindow({ width: size, height: size, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } })
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${svg}</body></html>`
  const file = join(tmp, `i${n++}.html`)
  writeFileSync(file, html)
  await win.loadFile(file)
  await new Promise((r) => setTimeout(r, 250))
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  win.destroy()
  return img.resize({ width: size, height: size }).toPNG()
}

app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  mkdirSync(join(root, 'build'), { recursive: true })
  mkdirSync(join(root, 'resources'), { recursive: true })
  writeFileSync(join(root, 'build', 'icon.png'), await render(appIcon(512), 512))
  writeFileSync(join(root, 'resources', 'icon.png'), await render(appIcon(256), 256))
  writeFileSync(join(root, 'resources', 'tray.png'), await render(appIcon(32), 32))
  for (const [name, path] of Object.entries(GLYPHS)) writeFileSync(join(root, 'resources', name), await render(glyph(path), 32))
  console.log('icons written')
  app.quit()
}).catch((e) => {
  console.error(e)
  app.exit(1)
})
