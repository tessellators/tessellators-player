// README screenshots of the Android app against the demo server, on an emulator.
// round-corners.mjs next to it makes the README pictures from them.
// Needs adb on PATH, the debug APK installed and `npm run mock` running on the host (10.0.2.2 in
// the emulator). Never run it against a real server: the pictures end up in the public README.
//   node android/scripts/screenshots.mjs <outDir>
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const out = resolve(process.argv[2] ?? 'shots')
mkdirSync(out, { recursive: true })
const DEMO = 'http://10.0.2.2:8099'
const PKG = 'io.github.tessellators.player.debug'
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 << 20 })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Visible nodes from uiautomator: text or content-desc, and the centre of their bounds. */
function nodes() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
  const xml = adb('shell', 'cat', '/sdcard/ui.xml')
  return [...xml.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].map((m) => ({
    label: m[1] || m[2], x: (Number(m[3]) + Number(m[5])) >> 1, y: (Number(m[4]) + Number(m[6])) >> 1,
  }))
}
async function find(re, timeout = 40000) {
  const end = Date.now() + timeout
  for (;;) {
    const all = nodes()
    const hit = all.find((n) => re.test(n.label))
    if (hit) return hit
    // a slow emulator shows "… isn't responding" for the launcher now and then
    const wait = all.some((n) => /isn't responding/.test(n.label)) && all.find((n) => n.label === 'Wait')
    if (wait) adb('shell', 'input', 'tap', String(wait.x), String(wait.y))
    if (Date.now() > end) throw new Error('not found: ' + re + '\n' + nodes().map((n) => n.label).filter(Boolean).join(' | '))
    await sleep(700)
  }
}
async function tap(re) {
  const n = await find(re)
  adb('shell', 'input', 'tap', String(n.x), String(n.y))
  await sleep(900)
}
const type = (text) => adb('shell', 'input', 'text', text.replace(/ /g, '%s'))
const hideKeyboard = async () => {
  if (/mInputShown=true/.test(adb('shell', 'dumpsys', 'input_method'))) { adb('shell', 'input', 'keyevent', '4'); await sleep(900) }
}
const back = async () => { adb('shell', 'input', 'keyevent', '4'); await sleep(900) }
async function shot(name) {
  await sleep(2500) // covers load, colours settle
  writeFileSync(join(out, name + '.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }))
  console.log('shot', name)
}

// clean start, a tidy status bar, no permission dialog
adb('shell', 'pm', 'clear', PKG)
adb('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS')
try {
  adb('shell', 'pm', 'grant', PKG, 'android.permission.ACCESS_LOCAL_NETWORK')
} catch {
  // older than Android 17: there is no such permission
}
adb('shell', 'settings', 'put', 'global', 'sysui_demo_allowed', '1')
for (const cmd of [['enter'], ['clock', '-e', 'hhmm', '1200'], ['battery', '-e', 'level', '100', '-e', 'plugged', 'false'], ['network', '-e', 'wifi', 'show', '-e', 'level', '4'], ['notifications', '-e', 'visible', 'false']]) {
  adb('shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', ...cmd)
}
adb('shell', 'cmd', 'uimode', 'night', 'yes') // the app follows the system theme: dark first
await sleep(20000) // let the freshly booted system settle
adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS')
adb('shell', 'am', 'start', '-W', '-n', `${PKG}/io.github.tessellators.player.ui.MainActivity`)

await tap(/^Server address$/)
// a server found on the host's network fills in its address, also while this types: try again then
for (let i = 0; !nodes().some((n) => n.label === DEMO); i++) {
  if (i === 5) throw new Error('could not enter the address of the demo server')
  adb('shell', 'input', 'keycombination', '113', '29') // Ctrl+A
  adb('shell', 'input', 'keyevent', '67') // delete
  type(DEMO)
  await sleep(1500)
}
await hideKeyboard()
await tap(/^Token$/)
type('mock-token')
adb('shell', 'input', 'keyevent', '66') // Go: connect
await tap(/^No thanks$/, 30000) // the update check question, once after setup
await find(/^(Studio \(fixed volume\)|Living Room|Office)$/)
await shot('android-now-playing')

await tap(/^(Studio \(fixed volume\)|Living Room|Office)$/)
await find(/^Play on$/)
await shot('android-play-on')
await back()

await tap(/^Library$/)
await find(/^Albums$/)
await tap(/^Albums$/)
await shot('android-library')
await tap(/^Electric Harbor$/)
await find(/^Back$/)
await shot('android-album')
await back()

await tap(/^More/)
await tap(/^Settings$/)
await tap(/^Light$/)
await shot('android-settings-light')
await back()
await tap(/^Now playing$/)
await shot('android-now-playing-light')
adb('shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'exit')
