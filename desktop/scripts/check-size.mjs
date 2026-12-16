// Size budgets (CLAUDE.md "Lean by default"). Prints sizes and exits 1 above budget.
//   node scripts/check-size.mjs renderer        after `npm run build`
//   node scripts/check-size.mjs installers dist after electron-builder (.exe, .dmg, .apk)
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const KB = 1000
const MB = 1024 * 1024
const [mode, dir = 'dist'] = process.argv.slice(2)

const files = (d, re) => readdirSync(d).filter((f) => re.test(f)).map((f) => ({ name: f, size: statSync(join(d, f)).size }))
const checks = []

if (mode === 'renderer') {
  const js = files('out/renderer/assets', /\.js$/)
  checks.push({ name: 'renderer JS (' + js.length + ' files)', size: js.reduce((n, f) => n + f.size, 0), max: 330 * KB })
} else if (mode === 'installers') {
  for (const f of files(dir, /\.(exe|dmg)$/)) checks.push({ ...f, max: 110 * MB })
  for (const f of files(dir, /\.apk$/)) checks.push({ ...f, max: 10 * MB })
} else {
  console.error('usage: check-size.mjs renderer | installers [dir]')
  process.exit(2)
}
if (checks.length === 0) {
  console.error('nothing to check in ' + (mode === 'renderer' ? 'out/renderer/assets' : dir))
  process.exit(1)
}

const fmt = (n) => (n >= MB ? (n / MB).toFixed(1) + ' MB' : (n / KB).toFixed(1) + ' kB')
let failed = false
for (const c of checks) {
  const over = c.size > c.max
  failed ||= over
  console.log(`${over ? 'OVER' : 'ok  '}  ${fmt(c.size).padStart(9)} / ${fmt(c.max).padStart(9)}  ${c.name}`)
}
process.exit(failed ? 1 : 0)
