// Dependency scan. Fails on high or critical findings in packages that end up in the app;
// findings in build tools are printed and do not fail.
//   node scripts/audit-shipped.mjs
// Every package is a devDependency (the bundler copies what the app needs), so
// `npm audit --omit=dev` would see nothing. The shipped packages are therefore the ones that
// `src` imports, with their dependencies, plus Electron itself.
import { execSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
// electron.vite.config.ts replaces React with Preact
const ALIAS = { react: 'preact', 'react-dom': 'preact' }

const imported = new Set()
for (const f of readdirSync('src', { recursive: true })) {
  if (!/\.(tsx?|css)$/.test(f)) continue
  const code = readFileSync(join('src', f), 'utf8')
  for (const m of code.matchAll(/(?:from|import|import\(|require\()\s*['"]([^'".][^'"]*)['"]/g)) {
    if (m[1].startsWith('node:') || m[1].startsWith('@/') || m[1].startsWith('@shared')) continue
    const name = m[1].split('/').slice(0, m[1].startsWith('@') ? 2 : 1).join('/')
    imported.add(ALIAS[name] ?? name)
  }
}

const shipped = new Set()
const add = (name, from) => {
  // the nearest copy, as Node resolves it
  let base = from
  let path
  while (!lock[(path = (base ? base + '/' : '') + 'node_modules/' + name)]) {
    if (!base) return false
    base = base.includes('/node_modules/') ? base.slice(0, base.lastIndexOf('/node_modules/')) : ''
  }
  if (shipped.has(path)) return true
  shipped.add(path)
  // Electron's own dependencies only download it; they are not in the app
  if (name !== 'electron') for (const d of Object.keys(lock[path].dependencies ?? {})) add(d, path)
  return true
}
for (const name of [...imported, 'electron']) {
  if (!add(name, '')) {
    console.error(`"${name}" is imported in src but not in package-lock.json. Update this script.`)
    process.exit(2)
  }
}

let out
try {
  out = execSync('npm audit --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64e6 })
} catch (e) {
  out = e.stdout // npm exits 1 when there are findings
}
const report = JSON.parse(out || '{}')
if (!report.vulnerabilities) {
  console.error('npm audit gave no report: ' + (report.message ?? out))
  process.exit(2)
}

console.log(`Shipped packages (${shipped.size}): ${[...shipped].map((p) => p.split('node_modules/').pop()).sort().join(', ')}`)
let failed = false
for (const v of Object.values(report.vulnerabilities)) {
  const inApp = v.nodes.some((n) => shipped.has(n))
  const fails = inApp && (v.severity === 'high' || v.severity === 'critical')
  failed ||= fails
  const links = v.via.filter((a) => a.url).map((a) => a.url)
  console.log(`${fails ? 'FAIL' : 'note'}  ${v.severity}  ${v.name}  ${inApp ? 'shipped' : 'build tool'}  ${links.join(' ')}`)
}
if (Object.keys(report.vulnerabilities).length === 0) console.log('No findings.')
process.exit(failed ? 1 : 0)
