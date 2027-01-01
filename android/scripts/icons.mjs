// Writes the app's icons as Android vector drawables from Lucide, the icon set the desktop app uses
// (lucide-react in desktop/node_modules, ISC licence). Stroke 1.75 on a 24 dp grid, as on desktop.
//   node scripts/icons.mjs        in android/, after `npm ci` in desktop/
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const LUCIDE = join(import.meta.dirname, '../../desktop/node_modules/lucide-react/dist/esm/icons')
const OUT = join(import.meta.dirname, '../app/src/main/res/drawable')

const OUTLINE = [
  'arrow-down', 'arrow-down-up', 'arrow-left', 'arrow-right', 'arrow-up', 'audio-lines', 'book-audio', 'check', 'chevron-down', 'disc-3', 'download',
  'ellipsis-vertical', 'external-link', 'heart', 'history', 'infinity', 'key-round', 'library', 'list-end',
  'list-music', 'list-plus', 'log-out', 'mic-vocal', 'music-2', 'network', 'palette', 'plus', 'podcast', 'radio',
  'refresh-cw', 'repeat', 'repeat-1', 'search', 'server', 'settings', 'shuffle', 'speaker', 'trash-2', 'volume-2', 'volume-x', 'x',
]
// filled only for playing controls and an active state
const FILLED = ['heart', 'pause', 'play', 'skip-back', 'skip-forward']
// 15 s back and forward for podcasts and audiobooks: an arrow around "15", the same drawing as in desktop's player.tsx
const JUMPS = { 'rotate-ccw': 'back_15', 'rotate-cw': 'forward_15' }
const FIFTEEN = ['M8.2 9.6 10 8.4v7.2', 'M15.8 8.4h-2.9l-.3 3.1c.5-.3 1-.4 1.5-.4a2.25 2.25 0 0 1 0 4.5c-.8 0-1.4-.3-1.8-.8']
const MIRRORED = new Set(['arrow-left', 'arrow-right', 'external-link', 'list-end', 'list-music', 'list-plus', 'log-out'])

// some names are aliases: a file that only points to the icon's current name
const resolve = (name) => readFileSync(join(LUCIDE, name + '.mjs'), 'utf8').match(/^export \{ default \} from '\.\/(.+)\.mjs'/)?.[1] ?? name

const num = (v) => Number(v ?? 0)
const ellipse = (cx, cy, rx, ry) => `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${2 * rx},0a${rx},${ry} 0 1,0 ${-2 * rx},0`
function pathData([tag, a]) {
  if (tag === 'path') return a.d
  if (tag === 'circle') return ellipse(num(a.cx), num(a.cy), num(a.r), num(a.r))
  if (tag === 'ellipse') return ellipse(num(a.cx), num(a.cy), num(a.rx), num(a.ry))
  if (tag === 'line') return `M${a.x1},${a.y1}L${a.x2},${a.y2}`
  if (tag === 'polyline' || tag === 'polygon') return `M${a.points.trim().replace(/\s+/g, 'L')}${tag === 'polygon' ? 'z' : ''}`
  if (tag === 'rect') {
    const [x, y, w, h] = [a.x, a.y, a.width, a.height].map(num)
    const r = num(a.rx ?? a.ry)
    return `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${2 * r - w}a${r},${r} 0 0 1 ${-r},${-r}v${2 * r - h}a${r},${r} 0 0 1 ${r},${-r}z`
  }
  throw new Error('unknown shape ' + tag)
}

for (const f of readdirSync(OUT)) if (/^ic_(?!launcher).*\.xml$/.test(f)) rmSync(join(OUT, f))
for (const [names, filled] of [[OUTLINE, false], [FILLED, true]]) {
  for (const name of names) {
    const { __iconData } = await import(pathToFileURL(join(LUCIDE, resolve(name) + '.mjs')))
    const file = `ic_${name.replaceAll('-', '_')}${filled ? '_filled' : ''}.xml`
    const paths = __iconData.node.map((n) => `    <path android:pathData="${pathData(n)}"${filled ? ' android:fillColor="#FFFFFFFF"' : ''} android:strokeColor="#FFFFFFFF" android:strokeWidth="1.75" android:strokeLineCap="round" android:strokeLineJoin="round" />`)
    writeFileSync(join(OUT, file), `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"${MIRRORED.has(name) ? ' android:autoMirrored="true"' : ''}>\n${paths.join('\n')}\n</vector>\n`)
  }
}
for (const [name, file] of Object.entries(JUMPS)) {
  const { __iconData } = await import(pathToFileURL(join(LUCIDE, resolve(name) + '.mjs')))
  const line = (d, width) => `    <path android:pathData="${d}" android:strokeColor="#FFFFFFFF" android:strokeWidth="${width}" android:strokeLineCap="round" android:strokeLineJoin="round" />`
  const paths = [...__iconData.node.map((n) => line(pathData(n), 1.75)), ...FIFTEEN.map((d) => line(d, 1.5))]
  writeFileSync(join(OUT, `ic_${file}.xml`), `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n${paths.join('\n')}\n</vector>\n`)
}
console.log(`${OUTLINE.length + FILLED.length + Object.keys(JUMPS).length} icons written`)
