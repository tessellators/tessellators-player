// README screenshots from the demo server, at 2x, framed like the real window (rounded corners,
// soft shadow, transparent outside). Start `npm run mock` first, then `npm run build`.
//   node scripts/screenshots.mjs <profileDir> <outDir>
import { _electron as electron, chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [profile, out] = process.argv.slice(2).map((p) => resolve(p))
const raw = join(out, 'raw')
rmSync(profile, { recursive: true, force: true })
mkdirSync(profile, { recursive: true })
mkdirSync(raw, { recursive: true })
writeFileSync(join(profile, 'settings.json'), JSON.stringify({ serverUrl: 'http://127.0.0.1:8099', mediaKeys: false, closeToTray: false, startWithWindows: false, updateCheck: 'off', theme: 'dark', storageMoved: true }))

const env = { ...process.env, PLAYER_USER_DATA: profile, PLAYER_FAKE_DISCOVERY: 'http://127.0.0.1:8099' }
const exe = process.env.PLAYER_EXE
const app = await electron.launch(exe ? { executablePath: exe, args: ['--force-device-scale-factor=2'], env } : { args: ['.', '--force-device-scale-factor=2'], env })
const page = await app.firstWindow()
const shots = []
const shot = async (name) => {
  await page.mouse.move(-50, -50) // no hover state in the picture
  await page.waitForTimeout(1200)
  await page.screenshot({ path: join(raw, name + '.png') })
  shots.push(name)
  console.log('shot', name)
}
const theme = async (t) => {
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.click(`[role=radiogroup][aria-label="Theme"] [role=radio]:has-text("${t}")`)
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t.toLowerCase(), t)
}

await page.waitForSelector('.setup-card', { timeout: 15000 })
await shot('desktop-setup')
await page.fill('#token', 'mock-token')
await page.click('button[type=submit]')
await page.waitForSelector('.now-title', { timeout: 10000 })
// a hi-res track for the format line
await page.click('button[title^="Next"]')
await page.waitForTimeout(1500)
await shot('desktop-now-playing')

await page.click('.picker-pill')
await page.waitForSelector('.popover')
await page.waitForTimeout(1200)
await page.screenshot({ path: join(raw, 'desktop-play-on.png') })
shots.push('desktop-play-on')
await page.keyboard.press('Escape')

await page.click('.rail-btn[aria-label="Library"]')
await page.click('.tab:has-text("Albums")')
await page.waitForSelector('.view:not(.hidden) .card')
await shot('desktop-library')
await page.locator('.view:not(.hidden) .card').nth(2).click()
await page.waitForSelector('.view:not(.hidden) .detail-title')
await shot('desktop-album')

await page.click('.rail-btn[aria-label="Library"]')
await page.click('.tab:has-text("Podcasts")')
await page.waitForSelector('.view:not(.hidden) .card')
await shot('desktop-podcasts')

await page.click('.rail-btn[aria-label="Queue"]')
await page.waitForSelector('.view:not(.hidden) .row.current')
await shot('desktop-queue')

await theme('Light')
await page.click('.rail-btn[aria-label="Now playing"]')
await shot('desktop-now-playing-light')
await page.click('.rail-btn[aria-label="Library"]')
await page.click('.tab:has-text("Albums")')
await shot('desktop-library-light')

await page.keyboard.press('Control+m')
await page.waitForSelector('.mini', { timeout: 5000 })
await shot('desktop-mini-player-light')
await page.click('.mini-win button[title^="Full player"]', { force: true })
await page.waitForSelector('.rail-btn[aria-label="Settings"]')
await theme('Dark')
await page.click('.rail-btn[aria-label="Now playing"]')
await page.keyboard.press('Control+m')
await page.waitForSelector('.mini', { timeout: 5000 })
await shot('desktop-mini-player')
await app.close()

// Frame each shot like the window on screen: Windows 11 rounds frameless windows by 8 px.
// CHROMIUM_PATH: a Chrome or Chromium binary when Playwright's own is not installed
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const frame = await browser.newPage({ deviceScaleFactor: 1 })
for (const name of shots) {
  const data = readFileSync(join(raw, name + '.png')).toString('base64')
  await frame.setContent(`<body style="margin:0;background:transparent">
    <div id="f" style="display:inline-block;padding:24px 32px 48px">
      <img src="data:image/png;base64,${data}" style="display:block;border-radius:16px;box-shadow:0 0 0 2px rgb(0 0 0 / 0.18),0 20px 48px rgb(0 0 0 / 0.35)">
    </div></body>`)
  await frame.waitForLoadState()
  const png = await frame.locator('#f').screenshot({ omitBackground: true })
  // WebP keeps the 2x pictures small enough for the repository (about 70 kB instead of 2 MB)
  const webp = await frame.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64
    await img.decode()
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
    c.getContext('2d').drawImage(img, 0, 0)
    return c.toDataURL('image/webp', 0.88).split(',')[1]
  }, png.toString('base64'))
  writeFileSync(join(out, name + '.webp'), Buffer.from(webp, 'base64'))
}
await browser.close()
console.log('done', shots.length)
