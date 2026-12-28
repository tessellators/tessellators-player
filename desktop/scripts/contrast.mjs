// Measures contrast on the running app against the demo server: both themes, several cover colours.
//   npm run build && node scripts/contrast.mjs [outDir]
// Every visible text and icon is compared with the pixels really behind it (a screenshot with text
// and icons hidden), so glass, blur and the cover count. Text needs 4.5:1, icons, field outlines and focus rings 3:1.
// Disabled controls are exempt (WCAG 1.4.3). Exits 1 when something is below its limit.
import { _electron as electron } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const out = resolve(process.argv[2] ?? '.uitest/contrast')
mkdirSync(out, { recursive: true })
const COVERS = (process.env.COVERS ?? 'demo,#ffffff,#f5d90a,#e5484d,#0a3fd6,#0b0b0b').split(',')
const worst = new Map()
let failed = 0

/** Runs in the page: what is on screen, with its colour and place. */
function collect() {
  const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number)
  const alpha = (el) => {
    let o = 1
    for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity)
    return o
  }
  const exempt = (el) => el.closest(':disabled, .unavailable, .disabled, [aria-hidden=true], .art, .brand-mark, .empty > svg')
  const seen = (el, r) => {
    if (r.width < 3 || r.height < 3 || r.bottom < 1 || r.right < 1 || r.top > innerHeight - 1 || r.left > innerWidth - 1) return false
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2))
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
    return document.elementsFromPoint(x, y).slice(0, 1).some((t) => el.contains(t) || t.contains(el))
  }
  const items = []
  const add = (el, r, kind, name) => {
    if (exempt(el) || !seen(el, r)) return
    const [cr, cg, cb, ca = 1] = parse(getComputedStyle(el).color)
    const a = ca * alpha(el)
    if (a < 0.05) return
    items.push({ kind, name, rgb: [cr, cg, cb], a, box: [r.left, r.top, r.right, r.bottom].map(Math.round) })
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const n = walk.currentNode
    if (!n.textContent.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(n)
    const el = n.parentElement
    const cls = el.closest('[class]')?.getAttribute('class')
    add(el, range.getBoundingClientRect(), 'text', `${cls} "${n.textContent.trim().slice(0, 24)}"`)
  }
  for (const s of document.querySelectorAll('svg')) add(s, s.getBoundingClientRect(), 'icon', `${s.parentElement.closest('[class]')?.getAttribute('class')} <${s.getAttribute('class')?.split(' ').pop()}>`)
  for (const i of document.querySelectorAll('input')) {
    const [cr, cg, cb, ca = 1] = parse(getComputedStyle(i, i.value ? null : '::placeholder').color)
    const r = i.getBoundingClientRect()
    if (seen(i, r)) items.push({ kind: 'text', name: `input ${i.value ? 'value' : 'placeholder'}`, rgb: [cr, cg, cb], a: ca, box: [r.left + 14, r.top + 8, r.right - 14, r.bottom - 8].map(Math.round) })
  }
  for (const o of document.querySelectorAll('.search-box, .mini-search, .select, .field input, .switch')) {
    const r = o.getBoundingClientRect()
    const [cr, cg, cb, ca = 1] = parse(getComputedStyle(o).borderTopColor)
    if (seen(o, r)) items.push({ kind: 'outline', name: o.getAttribute('class') ?? o.id, rgb: [cr, cg, cb], a: ca, box: [r.left + 12, r.top - 5, r.right - 12, r.top - 3].map(Math.round) })
  }
  // a text field shows its ring on the box around it
  const a = document.activeElement
  const f = a?.closest('.search-box, .mini-search') ?? a
  if (a && a !== document.body && a.matches(':focus-visible')) {
    const [cr, cg, cb, ca = 1] = parse(getComputedStyle(f).outlineColor)
    const r = f.getBoundingClientRect()
    items.push({ kind: 'ring', name: `focus on ${f.getAttribute('class') ?? f.tagName}`, rgb: [cr, cg, cb], a: getComputedStyle(f).outlineStyle === 'none' ? 0 : ca, box: [r.left - 5, r.top - 5, r.right + 5, r.top - 4].map(Math.round) })
  }
  return items
}

/** Runs in the main process: worst contrast of each item against the pixels behind it. */
function measure({ nativeImage }, { b64, items, width }) {
  const img = nativeImage.createFromBuffer(Buffer.from(b64, 'base64'))
  const { width: w, height: h } = img.getSize()
  const px = img.toBitmap() // BGRA
  const scale = w / width
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return items.map((it) => {
    const [x0, y0, x1, y1] = it.box.map((v) => Math.round(v * scale))
    const ratios = []
    const sx = Math.max(1, Math.floor((x1 - x0) / 24))
    const sy = Math.max(1, Math.floor((y1 - y0) / 8))
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y += sy)
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x += sx) {
        const i = (y * w + x) * 4
        const bg = [px[i + 2], px[i + 1], px[i]]
        const fg = it.rgb.map((v, k) => v * it.a + bg[k] * (1 - it.a))
        const a = lum(...fg) + 0.05
        const b = lum(...bg) + 0.05
        ratios.push(Math.max(a, b) / Math.min(a, b))
      }
    ratios.sort((a, b) => a - b)
    // the 5th percentile: a single edge pixel under a rounded corner is not the background
    return { ...it, ratio: ratios[Math.floor(ratios.length * 0.05)] ?? 99 }
  })
}

for (const cover of COVERS) {
  const profile = join(out, 'profile')
  rmSync(profile, { recursive: true, force: true })
  mkdirSync(profile, { recursive: true })
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ serverUrl: 'http://127.0.0.1:8099', mediaKeys: false, closeToTray: false, updateCheck: 'off', storageMoved: true }))
  const mock = spawn(process.execPath, ['mock/ma-mock.mjs'], { env: { ...process.env, MOCK_COVER: cover === 'demo' ? '' : cover }, stdio: 'ignore' })
  const app = await electron.launch({ args: ['.', '--force-prefers-reduced-motion'], env: { ...process.env, PLAYER_USER_DATA: profile, PLAYER_FAKE_DISCOVERY: 'http://127.0.0.1:8099' } })
  const page = await app.firstWindow()
  const check = async (theme, screen) => {
    await page.waitForTimeout(500)
    const items = await page.evaluate(collect)
    const hide = await page.addStyleTag({ content: '*, *::before, *::after, *::placeholder { transition: none !important; animation: none !important; color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; caret-color: transparent !important; outline-color: transparent !important } svg:not(.brand-mark) { visibility: hidden !important }' })
    const shot = await page.screenshot()
    await hide.evaluate((s) => s.remove())
    await page.waitForTimeout(500) // the text fades back in
    const width = await page.evaluate(() => innerWidth)
    for (const r of await app.evaluate(measure, { b64: shot.toString('base64'), items, width })) {
      const limit = r.kind === 'text' ? 4.5 : 3
      const key = `${theme} ${r.kind}`
      const w = worst.get(key)
      if (!w || r.ratio < w.ratio) worst.set(key, { ratio: r.ratio, where: `${screen}, cover ${cover}: ${r.name}` })
      if (r.ratio < limit) {
        failed++
        console.log(`LOW  ${r.ratio.toFixed(2)}  ${theme}  ${cover}  ${screen}  ${r.kind}  ${r.name}`)
      }
    }
  }
  const nav = (n) => page.click(`.rail-btn[aria-label^="${n}"]`)
  try {
    for (const theme of ['dark', 'light']) {
      await page.waitForSelector('.setup-card')
      await page.evaluate((t) => window.desk.updateSettings({ theme: t }), theme)
      await page.reload()
      await page.fill('#token', 'wrong')
      await page.click('button[type=submit]')
      await page.waitForSelector('.error-box')
      await check(theme, 'setup')
      await page.evaluate(() => window.desk.clearToken())
      await page.reload()
    }
    await page.waitForSelector('.setup-card')
    await page.fill('#token', 'mock-token')
    await page.click('button[type=submit]')
    await page.waitForSelector('.now-title')
    await page.waitForTimeout(1500)
    for (const theme of ['dark', 'light']) {
      await nav('Settings')
      await page.click(`[role=radiogroup][aria-label="Theme"] [role=radio]:has-text("${theme === 'dark' ? 'Dark' : 'Light'}")`)
      await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme)
      await check(theme, 'settings')
      await page.locator('.about').scrollIntoViewIfNeeded()
      await check(theme, 'about')
      await nav('Now playing')
      await check(theme, 'now playing')
      await page.click('.picker-pill')
      await check(theme, 'play on')
      await page.keyboard.press('Escape')
      await nav('Library')
      await page.waitForSelector('.view:not(.hidden) .grid .card')
      await check(theme, 'library')
      await page.click('.view:not(.hidden) .tab:has-text("Tracks")')
      await page.waitForSelector('.view:not(.hidden) .row')
      await page.locator('.view:not(.hidden) .row').first().hover()
      await check(theme, 'library tracks')
      await page.locator('.view:not(.hidden) .row').first().click({ button: 'right' })
      await page.waitForSelector('.menu')
      await check(theme, 'menu')
      await page.keyboard.press('Escape')
      await page.click('.view:not(.hidden) .tab:has-text("Playlists")')
      await nav('Search')
      await page.fill('.search-box input', 'song')
      await page.waitForSelector('.top-card')
      await page.mouse.move(900, 600) // away from the rail, whose tooltip would cover the chips
      await check(theme, 'search'); await page.screenshot({ path: join(out, theme + '-' + cover.replace('#', '') + '-search.png') })
      await nav('Queue')
      await page.waitForSelector('.row.current')
      await check(theme, 'queue')
      for (const n of [4, 9, 14]) {
        for (let i = 0; i < n; i++) await page.keyboard.press('Tab')
        await check(theme, `queue, Tab ${n}`)
      }
      if (theme === 'dark' || cover === 'demo') await page.screenshot({ path: join(out, `${theme}-${cover.replace('#', '')}-queue.png`) })
      await nav('Now playing')
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(out, `${theme}-${cover.replace('#', '')}-now.png`) })
      await page.evaluate(() => window.desk.setMini(true))
      await page.waitForSelector('.mini')
      await page.hover('.mini')
      await check(theme, 'mini player')
      await page.screenshot({ path: join(out, `${theme}-${cover.replace('#', '')}-mini.png`) })
      await page.evaluate(() => window.desk.setMini(false))
      await page.waitForSelector('.rail')
    }
  } finally {
    await app.close()
    mock.kill()
  }
}
console.log('\nLowest measured contrast (covers: ' + COVERS.join(', ') + ')')
for (const [k, v] of [...worst].sort()) console.log(`${v.ratio.toFixed(2)}  ${k}  (${v.where})`)
console.log(failed ? `${failed} below the limit` : 'Everything is above its limit.')
process.exit(failed ? 1 : 0)
