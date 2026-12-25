// Dependency scan for the Android app: asks the public OSV database (osv.dev) about every library
// in the release APK. Fails on high or critical findings and on findings without a rating.
//   ./gradlew -q :app:dependencies --configuration releaseRuntimeClasspath > app/build/deps.txt
//   node scripts/audit.mjs app/build/deps.txt
import { readFileSync } from 'node:fs'

const libs = new Set()
for (const line of readFileSync(process.argv[2], 'utf8').split(/\r?\n/)) {
  // "+--- group:name:1.0 -> 1.1 (*)"; "(c)" lines are only version rules
  const m = line.match(/--- ([\w.-]+):([\w.-]+)(?::(\{[^}]*\}|[^\s:]+))?(?: -> ([^\s:]+))?(.*)$/)
  if (!m || m[5].includes('(c)')) continue
  const version = m[4] ?? m[3]
  if (version) libs.add(`${m[1]}:${m[2]}@${version}`)
}
if (libs.size < 20) {
  console.error(`Only ${libs.size} libraries found in ${process.argv[2]}: is it the Gradle dependency list?`)
  process.exit(2)
}

async function osv(path, body) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch('https://api.osv.dev/v1/' + path, body && { method: 'POST', body: JSON.stringify(body) })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return await r.json()
    } catch (e) {
      if (attempt === 4) {
        console.error('osv.dev did not answer: ' + e.message)
        process.exit(2)
      }
      await new Promise((done) => setTimeout(done, attempt * 5000))
    }
  }
}

const list = [...libs].sort()
const { results } = await osv('querybatch', {
  queries: list.map((l) => {
    const at = l.lastIndexOf('@')
    return { package: { ecosystem: 'Maven', name: l.slice(0, at) }, version: l.slice(at + 1) }
  }),
})
let failed = false
let found = 0
for (const [i, r] of results.entries()) {
  for (const { id } of r.vulns ?? []) {
    const v = await osv('vulns/' + id)
    const severity = (v.database_specific?.severity ?? 'unrated').toLowerCase()
    const fails = !['low', 'moderate', 'medium'].includes(severity)
    failed ||= fails
    found++
    console.log(`${fails ? 'FAIL' : 'note'}  ${severity}  ${list[i]}  ${v.summary ?? ''}  https://osv.dev/vulnerability/${id}`)
  }
}
console.log(`${list.length} libraries checked, ${found} findings.`)
process.exit(failed ? 1 : 0)
