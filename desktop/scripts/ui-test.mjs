// UI smoke test against the mock server: node scripts/ui-test.mjs <profileDir> <shotDir>
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'node:http'

// local stand-in for GitHub's releases API (development builds only read PLAYER_UPDATE_URL)
let updateRequests = 0
const releases = createServer((req, res) => {
  updateRequests++
  res.writeHead(200, { 'content-type': 'application/json', etag: '"demo"' })
  res.end(JSON.stringify({
    tag_name: 'v9.9.9', draft: false, prerelease: false,
    html_url: 'https://github.com/tessellators/tessellators-player/releases/tag/v9.9.9',
    body: "## Downloads\n\n| a | b |\n\n## What's new\n\n### Added\n- A **new** thing, see [docs](https://example.invalid).\n- <b>Another</b> change.\n"
  }))
}).listen(0, '127.0.0.1')
await new Promise((r) => releases.once('listening', r))
process.env.PLAYER_UPDATE_URL = `http://127.0.0.1:${releases.address().port}/releases/latest`

// another server on this PC, which the page must never reach
let otherRequests = 0
const other = createServer((_req, res) => { otherRequests++; res.end('<svg xmlns="http://www.w3.org/2000/svg"/>') }).listen(0, '127.0.0.1')
other.on('upgrade', (_req, socket) => { otherRequests++; socket.destroy() })
await new Promise((r) => other.once('listening', r))

// app.setPath needs absolute paths
const [profile, shots] = process.argv.slice(2).map((p) => resolve(p))
mkdirSync(profile, { recursive: true })
mkdirSync(shots, { recursive: true })
writeFileSync(join(profile, 'settings.json'), JSON.stringify({ serverUrl: 'http://127.0.0.1:8099', mediaKeys: false, closeToTray: false, startWithWindows: false, serverId: 'earlier-server', storageMoved: true }))

const exe = process.env.PLAYER_EXE
// macOS stops drawing a window it takes for covered; clicks then wait for a frame that never comes
const flags = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
const app = await electron.launch(exe ? { executablePath: exe, args: flags, env: { ...process.env, PLAYER_USER_DATA: profile, PLAYER_FAKE_DISCOVERY: 'http://127.0.0.1:8099' } } : { args: ['.', ...flags], env: { ...process.env, PLAYER_USER_DATA: profile, PLAYER_FAKE_DISCOVERY: 'http://127.0.0.1:8099' } })
const page = await app.firstWindow()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
/** Problems on this screen: text below 12 px, and controls that a pointer 15 px off their centre misses (32 px targets). */
const tooSmall = () => page.evaluate(() => {
  const bad = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement
    if (walk.currentNode.textContent.trim() && el.checkVisibility() && parseFloat(getComputedStyle(el).fontSize) < 12) bad.push('text ' + walk.currentNode.textContent.trim().slice(0, 30))
  }
  for (const el of document.querySelectorAll('button, select, [role=button], [role=slider], input')) {
    if (!el.checkVisibility({ opacityProperty: false }) || el.matches(':disabled, .disabled')) continue
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    // an open overlay may cover part of a control below it; that says nothing about the control's size
    const overlaid = (t) => { const o = t.closest('.popover, .menu, .notice-card, .shortcuts'); return o && !o.contains(el) }
    const at = (dx, dy) => document.elementFromPoint(x + dx, y + dy)
    const hit = (dx, dy) => { const t = at(dx, dy); return !t || el.contains(t) || overlaid(t) }
    const centre = at(0, 0)
    if (r.width === 0 || (centre && !el.contains(centre)) || (el.closest('.view') && (r.top < 50 || r.bottom > innerHeight - 110))) continue // covered or cut off by the scroll area
    for (const [dx, dy] of [[0, -15], [0, 15], [-15, 0], [15, 0]]) if (!hit(dx, dy)) { bad.push(`target ${el.className || el.id} "${(el.title || el.textContent || '').slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`); break }
  }
  return [...new Set(bad)]
})
const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: join(shots, name + '.png') }); console.log('shot', name); for (const b of await tooSmall()) { console.log('FAIL size', name, b); errors.push(`${name}: too small: ${b}`) } }
/** Presses Tab through the screen; every stop needs a visible 2 px ring, on itself or on the box around it. */
const tabThrough = async (screen, max = 45) => {
  const seen = new Set()
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const f = await page.evaluate(() => {
      const a = document.activeElement
      if (!a || a === document.body) return null
      let ring = null
      for (let e = a; e && !ring; e = e.parentElement) {
        const c = getComputedStyle(e)
        if (c.outlineStyle === 'solid' && parseFloat(c.outlineWidth) >= 2) ring = e
        if (e.matches('.card, .top-card, .recent-item, .search-box, .mini-search')) break
      }
      let faded = false
      for (let e = a; e; e = e.parentElement) if (getComputedStyle(e).opacity === '0') faded = true
      a.dataset.stop ??= String(Math.random())
      return { id: a.dataset.stop, name: `${a.className || a.id} "${(a.title || a.textContent || '').slice(0, 24)}"`, ok: !!ring && !faded }
    })
    if (!f) continue
    if (seen.has(f.id)) break
    seen.add(f.id)
    if (!f.ok) {
      // the control may still be fading in; GitHub's Mac draws few frames, so give it time
      const shown = await page.waitForFunction(() => { for (let e = document.activeElement; e; e = e.parentElement) if (getComputedStyle(e).opacity === '0') return false; return true }, null, { polling: 100, timeout: 5000 }).then(() => true, () => false)
      if (!shown) throw new Error(`${screen}: focused but invisible: ${f.name}`)
      const has = await page.evaluate(() => { const a = document.activeElement; const e = [a, a.closest('.card, .top-card, .recent-item, .search-box, .mini-search')].filter(Boolean); return e.some((x) => getComputedStyle(x).outlineStyle === 'solid') })
      if (!has) throw new Error(`${screen}: no focus ring: ${f.name}`)
    }
  }
  if (seen.size < 4) throw new Error(`${screen}: Tab reached only ${seen.size} controls`)
}
/** Waits until the position has moved by about `by` seconds since `from`; a build Mac can draw the jump late. */
const jumped = async (read, from, by, what) => {
  let moved = 0
  for (let i = 0; i < 30; i++) {
    moved = (await read()) - from
    if (moved >= by && moved <= by + 5) return
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: moved ${moved} s from ${from}`)
}
const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
const step = async (name, fn) => { try { await fn(); console.log('ok  ', name) } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); errors.push(name + ': ' + e.message.split('\n')[0]) } }

await page.waitForSelector('.setup-card', { timeout: 15000 })
await page.waitForSelector('text=Music Assistant 2.11.3-mock found', { timeout: 5000 }).catch(() => errors.push('server probe text missing'))
await shot('01-setup')
await step('setup checks the address before any request', async () => {
  // the check runs in the main process: count what its network stack sends
  await app.evaluate(({ session }) => {
    globalThis.asked = []
    session.defaultSession.webRequest.onSendHeaders((d) => globalThis.asked.push(d.url))
  })
  const asked = () => app.evaluate(() => globalThis.asked)
  await page.fill('#url', 'http://music.example.com:8095')
  await page.waitForSelector('text=Plain http is only allowed on your home network', { timeout: 3000 })
  await page.waitForTimeout(900)
  const early = (await asked()).filter((u) => u.includes('example.com'))
  if (early.length) throw new Error('request to a public http address: ' + early)
  await page.fill('#url', 'http://127.0.0.1:8099')
  await page.waitForSelector('text=Music Assistant 2.11.3-mock found', { timeout: 5000 })
  if (!(await asked()).some((u) => u === 'http://127.0.0.1:8099/info')) throw new Error('the allowed address was not checked')
})
await step('the page reaches only its own files and the configured server', async () => {
  const before = errors.length
  if (!page.url().startsWith('app://player/')) throw new Error('page address ' + page.url())
  const got = await page.evaluate(async (port) => {
    const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = src })
    const ws = (url) => new Promise((r) => { const w = new WebSocket(url); w.onopen = () => { w.close(); r(true) }; w.onerror = () => r(false) })
    const get = (url) => fetch(url).then((x) => x.ok, () => false)
    return { ws: await ws('ws://127.0.0.1:8099/ws'), otherWs: await ws(`ws://127.0.0.1:${port}/ws`), otherImg: await img(`http://127.0.0.1:${port}/a.svg`), otherGet: await get(`http://127.0.0.1:${port}/`), outside: await get('app://player/..%2f..%2fpackage.json'), otherHost: await get('app://other/index.html') }
  }, other.address().port)
  if (JSON.stringify(got) !== JSON.stringify({ ws: true, otherWs: false, otherImg: false, otherGet: false, outside: false, otherHost: false })) throw new Error(JSON.stringify(got))
  if (otherRequests) throw new Error('requests reached another host: ' + otherRequests)
  // Chromium logs each blocked request
  const expected = (e) => /ERR_|Content Security Policy|status of 404|^WebSocket connection to 'ws:\/\/127/.test(e)
  for (let i = errors.length - 1; i >= before; i--) if (expected(errors[i])) errors.splice(i, 1)
})
await step('another server gets the token only after a confirmation', async () => {
  const auths = []
  const listen = (ws) => ws.on('framesent', (f) => String(f.payload).includes('"auth"') && auths.push(1))
  page.on('websocket', listen)
  await page.fill('#token', 'wrong')
  await page.click('button[type=submit]')
  await page.waitForSelector('.error-box:has-text("A different Music Assistant server")', { timeout: 8000 })
  await page.waitForTimeout(2500) // longer than the first reconnect
  if (auths.length) throw new Error('the token was sent without a confirmation')
  await shot('02-setup-other-server')
  await page.click('button:has-text("This is my server")')
  await page.waitForSelector('.error-box:has-text("rejected the token")', { timeout: 8000 })
  if (auths.length !== 1) throw new Error('auth messages after the confirmation: ' + auths.length)
  page.off('websocket', listen)
})
await step('wrong token rejected', async () => {
  await page.fill('#token', 'wrong')
  await page.click('button[type=submit]')
  await page.waitForSelector('.error-box', { timeout: 8000 })
})
await shot('02-setup-error')
await step('connect', async () => {
  await page.fill('#token', 'mock-token')
  await page.click('button[type=submit]')
  await page.waitForSelector('.now-title', { timeout: 10000 })
})
await step('update check asks once, No thanks sends nothing', async () => {
  await page.waitForSelector('.notice-card[aria-label="Update check"]', { timeout: 5000 })
  await shot('25-update-consent')
  await page.click('.notice-card button:has-text("No thanks")')
  await page.waitForSelector('.notice-card', { state: 'detached' })
  if (updateRequests !== 0) throw new Error('update request without consent')
})
await page.waitForTimeout(1500)
await shot('03-now-playing')
await step('media session: Now Playing on macOS only, with Media keys on', async () => {
  const session = () => page.evaluate(() => ({ title: navigator.mediaSession.metadata?.title ?? null, state: navigator.mediaSession.playbackState }))
  const title = (await page.textContent('.now-title'))?.trim()
  let ms = await session()
  if (ms.title !== null) throw new Error('media session with Media keys off: ' + JSON.stringify(ms))
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.click('[role=switch][aria-label="Media keys"]')
  await page.waitForTimeout(500)
  ms = await session()
  if (process.platform === 'darwin' ? ms.title !== title || ms.state === 'none' : ms.title !== null) throw new Error('media session ' + JSON.stringify(ms) + ' on ' + process.platform + ', title ' + title)
  await page.click('[role=switch][aria-label="Media keys"]')
  await page.waitForTimeout(300)
  ms = await session()
  if (ms.title !== null) throw new Error('media session left on after switching off: ' + JSON.stringify(ms))
  await page.click('.rail-btn[aria-label="Now playing"]')
  await page.waitForSelector('.now-title')
})
await step('play/pause toggles', async () => {
  const before = await page.locator('.t-play').first().innerHTML()
  await page.click('.t-play')
  await page.waitForTimeout(700)
  const after = await page.locator('.t-play').first().innerHTML()
  if (before === after) throw new Error('icon did not change')
})
await step('buttons flip at once, before MA answers', async () => {
  // the demo server answers player commands after ~0.5 s
  const shuffle = page.locator('.now .t-btn[aria-pressed]').first()
  const before = await shuffle.getAttribute('aria-pressed')
  await shuffle.click()
  await page.waitForTimeout(120)
  if ((await shuffle.getAttribute('aria-pressed')) === before) throw new Error('shuffle waited for the server')
  await page.waitForTimeout(900)
  if ((await shuffle.getAttribute('aria-pressed')) === before) throw new Error('shuffle fell back after the server answered')
  await shuffle.click()
  await page.waitForTimeout(900)
})
await step('next track, without falling back to the old one', async () => {
  const t1 = await page.textContent('.now-title')
  await page.click('button[title^="Next"]')
  // the demo server reports new -> old -> new, like a buffering speaker
  let changed = false
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(50)
    const t = await page.textContent('.now-title')
    if (t !== t1) changed = true
    else if (changed) throw new Error('title fell back to the previous track')
  }
  if (!changed) throw new Error('title did not change')
})
await step('like the current track', async () => {
  const like = page.locator('.now-title-row .like')
  await like.click()
  await page.waitForSelector('.now-title-row .like[aria-pressed="true"]', { timeout: 1000 })
  await page.waitForSelector('.toast:has-text("Added to favourites")', { timeout: 4000 })
  await shot('30-liked')
  await like.click()
  await page.waitForSelector('.now-title-row .like[aria-pressed="false"]', { timeout: 4000 })
})
await step('? lists the keyboard shortcuts', async () => {
  await page.locator('body').click({ position: { x: 5, y: 300 } }).catch(() => undefined)
  await page.keyboard.press('Shift+Slash')
  await page.waitForSelector('.shortcuts [role=dialog]', { timeout: 2000 })
  await shot('31-shortcuts')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.shortcuts', { state: 'detached', timeout: 2000 })
})
await step('keyboard: Up next plays from its play button', async () => {
  await page.click('.rail-btn[aria-label="Now playing"]')
  const row = page.locator('.now-right .row').nth(1)
  const want = (await row.locator('.row-title').textContent()).trim()
  await row.locator('.art-play').focus()
  await page.keyboard.press('Enter')
  await page.waitForFunction((n) => document.querySelector('.now-title')?.textContent === n, want, { timeout: 4000 })
})
await step('keyboard: the player list takes focus and gives it back', async () => {
  await page.locator('.picker-pill').focus()
  await page.keyboard.press('Enter')
  await page.waitForSelector('.player-option[aria-selected="true"]:focus', { timeout: 2000 })
  await page.keyboard.press('ArrowDown')
  if (!(await page.locator('.player-option[aria-selected="false"]:focus').count())) throw new Error('arrow down did not move')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.popover', { state: 'detached', timeout: 2000 })
  await page.waitForSelector('.picker-pill:focus', { timeout: 2000 })
  await tabThrough('now playing')
})
await step('player picker', async () => {
  await page.click('.picker-pill')
  await page.waitForSelector('.popover')
})
await shot('04-picker')
await page.keyboard.press('Escape')
await step('search', async () => {
  await page.keyboard.press('Control+k')
  await page.fill('.search-box input', 'neon')
  await page.waitForSelector('.top-card', { timeout: 6000 })
  await page.waitForTimeout(600)
  const n = await page.locator('.view:not(.hidden) .top-card').count()
  if (n !== 3) throw new Error('top results ' + n)
  // MA's user settings hide the other Deezer account from this user
  if (await page.locator('.view:not(.hidden) .chip:has-text("Deezer B")').count()) throw new Error('hidden provider offered as a source')
  if (!(await page.locator('.view:not(.hidden) .chip:has-text("Deezer")').count())) throw new Error('allowed provider missing')
})
await shot('05-search')
await step('search filter tracks', async () => {
  await page.click('.chip:has-text("Tracks")')
  await page.waitForSelector('.view:not(.hidden) .row', { timeout: 6000 })
})
await shot('06-search-tracks')
await step('search ranks what you mean', async () => {
  // a partial title, and words from the middle: the original first, karaoke and look-alikes after
  for (const q of ['waiting for the ra', 'for the rain']) {
    await page.fill('.search-box input', q)
    await page.waitForTimeout(900)
    const first = (await page.locator('.view:not(.hidden) .row .row-title').first().getAttribute('title')) ?? ''
    if (first !== 'Waiting For The Rain') throw new Error(`"${q}" ranked first: ${first}`)
  }
  await page.fill('.search-box input', 'rain')
  await page.waitForTimeout(900)
  const first = (await page.locator('.view:not(.hidden) .row .row-title').first().getAttribute('title')) ?? ''
  if (first !== 'Rain') throw new Error('exact title not first: ' + first)
  await page.fill('.search-box input', 'neon')
  await page.click('.chip:has-text("All")')
  await page.waitForSelector('.top-card', { timeout: 6000 })
})
await step('recent searches: kept on Enter, removable, clear all', async () => {
  await page.fill('.search-box input', 'neon')
  await page.press('.search-box input', 'Enter')
  await page.fill('.search-box input', 'velvet')
  await page.press('.search-box input', 'Enter')
  await page.fill('.search-box input', '')
  await page.waitForSelector('.recent-q', { timeout: 3000 })
  const list = await page.locator('.recent-q > button:first-of-type').allTextContents()
  if (list.join('|') !== 'velvet|neon') throw new Error('recent ' + list.join('|'))
  await shot('32-recent-searches')
  await page.click('.recent-q:has-text("velvet") button[title^="Remove"]')
  await page.click('.recent-q:has-text("neon") > button:first-of-type')
  if ((await page.inputValue('.search-box input')) !== 'neon') throw new Error('tapping a recent search did not fill the field')
  await page.waitForSelector('.top-card', { timeout: 6000 })
  await page.fill('.search-box input', '')
  await page.click('.recent-searches button:has-text("Clear all")')
  await page.waitForSelector('.recent-searches', { state: 'detached', timeout: 2000 })
  await page.fill('.search-box input', 'neon')
  await page.waitForSelector('.top-card', { timeout: 6000 })
})
const tabOn = () => page.textContent('.view:not(.hidden) .tab.on')
await step('library opens on For you (search stays until the app closes)', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.waitForSelector('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"]', { timeout: 6000 })
  if ((await tabOn()) !== 'For you') throw new Error('opened on ' + (await tabOn()))
  await page.click('.tab:has-text("Albums")')
  await page.waitForSelector('.view:not(.hidden) .card', { timeout: 6000 })
  await page.waitForTimeout(800)
})
await step('keyboard: cards open with Space and Enter, "more" opens a menu', async () => {
  const card = page.locator('.view:not(.hidden) .card').first()
  const name = (await card.locator('.card-title').textContent()).trim()
  for (const key of ['Space', 'Enter']) {
    await card.locator('.card-open').focus()
    await page.keyboard.press(key)
    await page.waitForFunction((n) => document.querySelector('.view:not(.hidden) .detail-title')?.textContent.trim() === n, name, { timeout: 4000 })
    await page.click('.back-btn')
    await card.waitFor()
  }
  await card.locator('.card-more').focus()
  await page.keyboard.press('Enter')
  await page.waitForSelector('.menu button:first-of-type:focus', { timeout: 2000 })
  if ((await focused()) !== 'Play now') throw new Error('first entry has no focus: ' + (await focused()))
  await page.keyboard.press('ArrowDown')
  if ((await focused()) !== 'Play next') throw new Error('arrow down: ' + (await focused()))
  await page.keyboard.press('End')
  if (!/favourites/.test(await focused())) throw new Error('End: ' + (await focused()))
  await page.keyboard.press('ArrowDown')
  if ((await focused()) !== 'Play now') throw new Error('does not wrap: ' + (await focused()))
  await page.keyboard.press('Escape')
  await page.waitForSelector('.menu', { state: 'detached', timeout: 2000 })
  if ((await focused()) !== `More for ${name}`) throw new Error('focus did not come back: ' + (await focused()))
  if (await page.locator('button button, [role=button] button').count()) throw new Error('a button inside a button')
  await tabThrough('library')
})
await step('recently played row', async () => {
  await page.waitForSelector('.recent-item', { timeout: 4000 })
  const first = await page.locator('.recent-item').first().getAttribute('title')
  if (!first) throw new Error('no recent items')
})
await shot('07-library-albums')
await step('album detail + play track', async () => {
  await page.locator('.view:not(.hidden) .card').nth(2).click()
  await page.waitForSelector('.view:not(.hidden) .detail-title')
  await page.waitForSelector('.view:not(.hidden) .row')
  await page.locator('.view:not(.hidden) .row').nth(3).dblclick()
  await page.waitForSelector('.toast', { timeout: 4000 })
})
await step('recently played starts with what was just played', async () => {
  const album = (await page.locator('.view:not(.hidden) .detail-title').textContent())?.trim()
  await page.click('.view:not(.hidden) .detail-actions .btn.primary')
  await page.waitForTimeout(500)
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.rail-btn[aria-label="Now playing"]')
  await page.click('.rail-btn[aria-label="Library"]')
  await page.waitForFunction((a) => document.querySelector('.view:not(.hidden) .recent-item')?.getAttribute('title') === a, album, { timeout: 4000 })
  await page.locator('.view:not(.hidden) .card').nth(2).click()
  await page.waitForSelector('.view:not(.hidden) .detail-title')
})
await shot('08-album-detail')
await step('context menu', async () => {
  await page.locator('.view:not(.hidden) .row').nth(1).click({ button: 'right' })
  await page.waitForSelector('.menu')
})
await shot('09-menu')
await page.keyboard.press('Escape')
await step('playlist detail (partial chunks)', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.tab:has-text("Playlists")')
  await page.waitForTimeout(600)
  await page.locator('.view:not(.hidden) .card').first().click()
  await page.waitForSelector('.view:not(.hidden) .row')
  const n = await page.locator('.view:not(.hidden) .row').count()
  if (n < 6) throw new Error('only ' + n + ' rows')
})
await step('for you: provider rows, loaded as they come near', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.tab:has-text("For you")')
  await page.waitForSelector('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"] .recent-item', { timeout: 5000 })
  const titles = await page.locator('.view:not(.hidden) .shelf h2').allTextContents()
  if (titles.some((t) => /other account|Random albums/.test(t))) throw new Error('rows from hidden providers or MA library: ' + titles.join('|'))
  if (titles.filter((t) => t.startsWith('Recently played')).length !== 1) throw new Error('recently played twice: ' + titles.join('|'))
  if (await page.locator('.view:not(.hidden) .lib-tools').count()) throw new Error('library filters on For you')
  // the row scrolls without a scroll bar: the arrow says there is more
  await page.hover('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"] .shelf-row')
  await page.waitForSelector('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"] .shelf-arrow.next', { timeout: 2000 })
  await shot('34-for-you')
  await page.click('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"] .shelf-arrow.next')
  await page.waitForSelector('.view:not(.hidden) .shelf[aria-label="Deezer Mood Flows"] .shelf-arrow.prev', { timeout: 2000 })
  await page.hover('.view:not(.hidden) .recent-item[title="Flow"]')
  await page.click('.view:not(.hidden) .recent-item[title="Flow"] .card-play')
  await page.waitForSelector('.toast', { timeout: 4000 })
  await page.click('.tab:has-text("Albums")')
  await page.waitForSelector('.view:not(.hidden) .lib-tools', { timeout: 2000 })
})
/** The number of cards once the list has loaded, however slow the machine is. */
const cards = async () => {
  await page.waitForTimeout(200)
  await page.waitForSelector('.view:not(.hidden) .skeleton', { state: 'detached', timeout: 10000 })
  await page.waitForSelector('.view:not(.hidden) .card', { timeout: 10000 })
  for (let last = -1, n = 0; ; last = n) {
    n = await page.locator('.view:not(.hidden) .card').count()
    if (n === last) return n
    await page.waitForTimeout(400)
  }
}
await step('library local/online toggle', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.rail-btn[aria-label="Library"]') // back to the top level
  await page.click('.tab:has-text("Albums")')
  const all = await cards()
  await page.click('.segmented[aria-label="Where the music lives"] button:has-text("Local")')
  const local = await cards()
  await page.click('.segmented[aria-label="Where the music lives"] button:has-text("Online")')
  const online = await cards()
  if (!(local > 0 && online > 0 && local + online === all)) throw new Error(`all ${all}, local ${local}, online ${online}`)
  await page.click('.segmented[aria-label="Where the music lives"] button:has-text("All")')
  const over = await page.evaluate(() => { const v = document.querySelector('.view:not(.hidden)'); return v.scrollWidth - v.clientWidth })
  if (over > 0) throw new Error(`the library is ${over}px wider than the window`)
})
await shot('13-library-toggle')
await step('rescan local adds new albums live', async () => {
  await page.click('.segmented[aria-label="Where the music lives"] button:has-text("Local")')
  const before = await cards()
  await page.click('button:has-text("Rescan local music")')
  await page.waitForSelector('button:has-text("Rescanning")', { timeout: 3000 })
  await page.waitForSelector('button:has-text("Rescan local music"):not([disabled])', { timeout: 10000 })
  const after = await cards()
  if (after !== before + 3) throw new Error(`before ${before}, after ${after}`)
  await page.click('.segmented[aria-label="Where the music lives"] button:has-text("All")')
})
await step('podcasts tab: shows', async () => {
  await page.click('.tab:has-text("Podcasts")')
  await page.waitForTimeout(800)
  const n = await page.locator('.view:not(.hidden) .card').count()
  if (n !== 4) throw new Error('podcast cards ' + n)
})
await shot('14-podcasts')
await step('podcasts: Up Next smart list', async () => {
  await page.click('.segmented[aria-label="Podcast list"] button:has-text("Up Next")')
  await page.waitForTimeout(800)
  const n = await page.locator('.view:not(.hidden) .row.episode').count()
  if (n !== 3) throw new Error('up next rows ' + n)
})
await shot('14b-up-next')
await step('back to shows', async () => {
  await page.click('.segmented[aria-label="Podcast list"] button:has-text("Shows")')
  await page.waitForSelector('.view:not(.hidden) .card')
})
await step('podcast episodes + play', async () => {
  await page.locator('.view:not(.hidden) .card').first().click()
  await page.waitForSelector('.view:not(.hidden) .row.episode')
  const n = await page.locator('.view:not(.hidden) .row.episode').count()
  if (n !== 6) throw new Error('episodes ' + n)
  await page.locator('.view:not(.hidden) .row.episode').nth(1).dblclick()
  await page.waitForSelector('.toast', { timeout: 4000 })
})
await shot('15-podcast-detail')
const episodeNames = () => page.locator('.view:not(.hidden) .row.episode .row-title').allTextContents()
await step('podcast: search its episodes and sort them by date', async () => {
  const first = async () => (await episodeNames())[0]
  if (!(await first()).includes('Episode 60')) throw new Error('not newest first: ' + (await first()))
  await page.selectOption('.ep-tools select', 'oldest')
  if (!(await first()).includes('Episode 55')) throw new Error('not oldest first: ' + (await first()))
  // words in any order, in any case
  await page.fill('.ep-tools input', 'TRAINS late')
  await page.waitForFunction(() => document.querySelectorAll('.view:not(.hidden) .row.episode').length === 1)
  if (!(await first()).includes('Late trains')) throw new Error('found ' + (await first()))
  await shot('35-podcast-search')
  await page.fill('.ep-tools input', 'nothing like this')
  await page.waitForSelector('.view:not(.hidden) .empty:has-text("No episode matches")', { timeout: 2000 })
  await page.press('.ep-tools input', 'Escape')
  if ((await episodeNames()).length !== 6) throw new Error('Escape did not clear the search')
  await page.fill('.ep-tools input', 'rain')
})
// the system's own shortcut for Back, as in App.tsx
const BACK_KEY = process.platform === 'darwin' ? 'Meta+[' : 'Alt+ArrowLeft'
await step('back goes one step at a time', async () => {
  const show = await page.textContent('.view:not(.hidden) .detail-title')
  // podcast -> search -> an album -> queue, then all the way back
  await page.keyboard.press('Control+k')
  await page.click('.chip:has-text("All")')
  await page.fill('.search-box input', 'neon')
  await page.locator('.view:not(.hidden) .grid .card-open').first().click({ timeout: 6000 })
  await page.waitForSelector('.view:not(.hidden) .detail-title')
  await page.click('.rail-btn[aria-label="Queue"]')
  await page.click('.back-btn')
  await page.waitForSelector('.view:not(.hidden) .detail-title', { timeout: 2000 })
  await page.keyboard.press(BACK_KEY)
  await page.waitForSelector('.view:not(.hidden) .search-box', { timeout: 2000 })
  // the shortcut also works from the search field, which has the focus here
  await page.waitForSelector('.search-box input:focus', { timeout: 2000 })
  await page.keyboard.press(BACK_KEY)
  await page.waitForSelector('.view:not(.hidden) .ep-tools', { timeout: 2000 })
  if ((await page.textContent('.view:not(.hidden) .detail-title')) !== show) throw new Error('not the podcast from before')
  if ((await page.inputValue('.ep-tools input')) !== 'rain') throw new Error('the episode search is gone')
  await page.click('.back-btn')
  await page.waitForSelector('.view:not(.hidden) .tab.on', { timeout: 2000 })
  if ((await tabOn()) !== 'Podcasts') throw new Error('back from the podcast to ' + (await tabOn()))
})
await step('from Now playing, back returns there', async () => {
  await page.click('.rail-btn[aria-label="Now playing"]')
  // an episode plays: its show is the line under the title
  await page.locator('.now button', { hasText: 'Field Notes Weekly' }).first().click({ timeout: 4000 })
  await page.waitForSelector('.view:not(.hidden) .ep-tools', { timeout: 4000 })
  await page.click('.back-btn')
  await page.waitForSelector('.view:not(.hidden) .now-title', { timeout: 2000 })
})
await step('podcasts jump 15 s back and forward', async () => {
  const at = async () => { const [m, s] = (await page.textContent('.now .seek .time')).split(':').map(Number); return m * 60 + s }
  const jump = async (title, by) => {
    const from = await at()
    await page.click(`.now button[title="${title}"]`)
    await jumped(at, from, by, title)
  }
  await jump('Forward 15 seconds', 15)
  await jump('Forward 15 seconds', 15)
  await jump('Back 15 seconds', -15)
  await page.waitForTimeout(900)
  if ((await at()) < 15) throw new Error('fell back after the server answered')
  // the taskbar and tray buttons arrive as media actions
  const from = await at()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('media:action', 'forward_15'))
  await jumped(at, from, 15, 'media action')
  await shot('36-podcast-skip')
})
await step('the next start opens the last screen', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.locator('.view:not(.hidden) .grid .card-open').nth(1).click({ timeout: 4000 })
  await page.waitForSelector('.view:not(.hidden) .ep-tools', { timeout: 4000 })
  const show = await page.textContent('.view:not(.hidden) .detail-title')
  // Settings is a side trip
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.waitForSelector('.settings')
  await page.reload()
  await page.waitForSelector('.view:not(.hidden) .ep-tools', { timeout: 10000 })
  if ((await page.textContent('.view:not(.hidden) .detail-title')) !== show) throw new Error('another page')
  if (!(await episodeNames())[0].includes('Episode 55')) throw new Error('episode order forgotten')
  await page.selectOption('.ep-tools select', 'newest')
  await page.click('.back-btn')
  if ((await tabOn()) !== 'Podcasts') throw new Error('library section forgotten: ' + (await tabOn()))
  if (await page.locator('.back-btn').count()) throw new Error('a way back that leads nowhere')
})
await step('audiobooks: section, page and chapters', async () => {
  await page.click('.tab:has-text("Audiobooks")')
  await page.waitForFunction(() => document.querySelectorAll('.view:not(.hidden) .card').length === 3, null, { timeout: 4000 })
  await shot('37-audiobooks')
  await page.locator('.view:not(.hidden) .card-open', { hasText: 'Lighthouse' }).click()
  await page.waitForSelector('.view:not(.hidden) .row.chapter', { timeout: 4000 })
  const n = await page.locator('.view:not(.hidden) .row.chapter').count()
  if (n !== 5) throw new Error('chapters ' + n)
  const sub = await page.textContent('.view:not(.hidden) .detail-sub')
  for (const t of ['Ada Merrow', 'Read by Tom Hale', '1:15:00', '50:00 left']) if (!sub.includes(t)) throw new Error(`missing ${t}: ${sub}`)
  await shot('38-audiobook')
  await page.click('.back-btn')
  await page.click('.tab:has-text("Podcasts")')
})
await step('search finds audiobooks by title and author', async () => {
  await page.keyboard.press('Control+k')
  await page.click('.chip:has-text("Audiobooks")')
  await page.fill('.search-box input', 'night ferry')
  await page.waitForSelector('.view:not(.hidden) .card:has-text("Jon Arden, Lea Voss")', { timeout: 6000 })
  await page.click('.chip:has-text("All")')
  await page.fill('.search-box input', '')
})
await step('search finds podcasts', async () => {
  await page.keyboard.press('Control+k')
  await page.click('.chip:has-text("All")')
  await page.fill('.search-box input', 'signal')
  await page.waitForSelector('h2.section:has-text("Podcasts")', { timeout: 6000 })
  await page.fill('.search-box input', '')
})
await step('queue', async () => {
  await page.click('.rail-btn[aria-label="Queue"]')
  await page.waitForSelector('.view:not(.hidden) .row.current')
})
await step('keep the music going', async () => {
  const chip = page.locator('.view:not(.hidden) button:has-text("Keep the music going")')
  await chip.click()
  await page.waitForTimeout(120)
  if ((await chip.getAttribute('aria-pressed')) !== 'true') throw new Error('toggle waited for the server')
  await page.waitForTimeout(900)
  if ((await chip.getAttribute('aria-pressed')) !== 'true') throw new Error('toggle fell back')
  await shot('33-keep-going')
  await chip.click()
  await page.waitForTimeout(900)
  if ((await chip.getAttribute('aria-pressed')) !== 'false') throw new Error('toggle did not switch off')
})
await shot('10-queue')
await step('queue move down', async () => {
  const rows = page.locator('.view:not(.hidden) .row')
  const curIdx = await rows.evaluateAll((els) => els.findIndex((e) => e.classList.contains('current')))
  const target = rows.nth(curIdx + 1)
  const name = await target.locator('.row-title').textContent()
  await target.hover()
  await target.locator('button[title="Move down"]').click()
  await page.waitForTimeout(1200)
  const name2 = await rows.nth(curIdx + 2).locator('.row-title').textContent()
  if (name !== name2) throw new Error('item did not move')
})
await step('the app is called Player', async () => {
  const brand = (await page.textContent('.titlebar .brand'))?.trim()
  if (brand !== 'Player') throw new Error('title bar: ' + brand)
  const title = await page.title()
  if (!title.endsWith(' · Player')) throw new Error('window title: ' + title)
})
await step('settings', async () => {
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.waitForSelector('.settings')
})
await shot('11-settings')
await step('about: sentence, notice and fixed links that open only on a click', async () => {
  const about = page.locator('.settings > :last-child')
  if ((await about.getAttribute('aria-label')) !== 'About') throw new Error('About is not the last section')
  const text = await about.innerText()
  for (const t of ['Player for Music Assistant', 'by Tessellators', 'Version ', 'Open source. Free for everyone.', 'Built with agentic AI. No guarantee.']) if (!text.includes(t)) throw new Error('missing: ' + t)
  const repo = 'https://github.com/tessellators/tessellators-player'
  const want = { 'Source code': repo, 'Release notes': repo + '/releases', 'Privacy policy': repo + '/blob/main/PRIVACY.md', Licence: repo + '/blob/main/LICENSE', 'Report a problem': repo + '/issues' }
  // record the address instead of opening the browser
  await page.evaluate(() => { window.__opened = []; window.__open = window.open; window.open = (u) => (window.__opened.push(u), null) })
  for (const [name, url] of Object.entries(want)) {
    const b = about.getByRole('button', { name, exact: true })
    await b.hover()
    if ((await page.textContent('.link-target')) !== 'Opens ' + url) throw new Error('address not shown before opening: ' + name)
    if ((await b.boundingBox()).height < 32) throw new Error('target too small: ' + name)
    await b.click()
    const opened = await page.evaluate(() => window.__opened.splice(0))
    if (opened.length !== 1 || opened[0] !== url) throw new Error(name + ' opened ' + JSON.stringify(opened))
  }
  await page.evaluate(() => { window.open = window.__open })
  await page.click('.segmented[aria-label="Theme"] button:has-text("Dark")')
  await about.scrollIntoViewIfNeeded()
  await about.getByRole('button', { name: 'Privacy policy' }).hover()
  await shot('27-about')
  await page.hover('.rail')
  if (await page.locator('.link-target').count()) throw new Error('address stays after leaving the link')
})
await step('light theme', async () => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  await page.click('[role=radiogroup][aria-label="Theme"] [role=radio]:has-text("Light")')
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 3000 })
  await shot('19-light-settings')
  await page.locator('.about').scrollIntoViewIfNeeded()
  await page.locator('.about').getByRole('button', { name: 'Privacy policy' }).hover()
  await shot('28-light-about')
  await page.locator('.settings .view-title').scrollIntoViewIfNeeded()
  await page.click('.rail-btn[aria-label="Now playing"]')
  await shot('20-light-now-playing')
  await page.click('.rail-btn[aria-label="Library"]')
  await shot('21-light-library')
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.click('[role=radiogroup][aria-label="Theme"] [role=radio]:has-text("Dark")')
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 3000 })
  if ((await theme()) !== 'dark') throw new Error('dark theme did not apply')
  await page.click('.rail-btn[aria-label="Now playing"]')
})
await shot('22-dark-now-playing')
await step('mini player minimises like any window', async () => {
  const state = () => app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    return { minimized: w.isMinimized(), bounds: w.getBounds() }
  })
  // a search to find again after the mini player round trip
  await page.click('.rail-btn[aria-label^="Search"]')
  await page.fill('.search-box input', 'neon')
  await page.waitForSelector('.view:not(.hidden) .top-card', { timeout: 6000 })
  await page.evaluate(() => window.desk.setMini(true))
  await page.waitForSelector('.mini', { timeout: 5000 })
  await page.hover('.mini')
  await shot('17-mini-minimise-button')
  const before = await state()
  await page.click('.mini-win button[title="Minimize"]')
  await page.waitForTimeout(500)
  if (!(await state()).minimized) throw new Error('mini window not minimised')
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.restore()
    w.show()
    // Electron lowers a pinned window while it is minimised and raises it again when macOS reports it
    // as restored. GitHub's Mac has no screen and never sends that event, so the test raises it.
    if (process.platform === 'darwin') w.setAlwaysOnTop(true, 'floating')
  })
  await page.waitForTimeout(400)
  const after = await state()
  if (after.minimized || !(await page.isVisible('.mini'))) throw new Error('did not come back as the mini player')
  if (after.bounds.x !== before.bounds.x || after.bounds.y !== before.bounds.y) throw new Error('mini moved: ' + JSON.stringify([before.bounds, after.bounds]))
  await page.hover('.mini')
  await page.click('.mini-win button[title^="Mini player stays on top"]')
  await page.mouse.move(0, 0)
  await page.hover('.mini')
  await shot('18-mini-unpinned')
  await page.click('.mini-win button[title^="Keep mini player on top"]')
  await page.evaluate(() => window.desk.setMini(false))
  // the search from before survives the mini player round trip
  await page.click('.rail-btn[aria-label^="Search"]')
  if ((await page.inputValue('.search-box input')) !== 'neon') throw new Error('search text lost')
  await page.waitForSelector('.view:not(.hidden) .top-card', { timeout: 3000 })
})
await step('mini mode', async () => {
  await page.click('.rail-btn[aria-label="Now playing"]')
  await page.waitForTimeout(400)
  await shot('16-now-playing-episode')
  await page.keyboard.press('Control+m')
  await page.waitForSelector('.mini', { timeout: 5000 })
  const q = await page.textContent('.mini-q')
  if (!/MP3/.test(q ?? '')) throw new Error('quality text: ' + q)
  for (const t of ['Back 15 seconds', 'Forward 15 seconds']) if (!(await page.isEnabled(`.mini button[title="${t}"]`))) throw new Error('missing: ' + t)
})
await shot('12-mini-episode')
await step('mini shows hi-res track quality', async () => {
  await page.click('.mini button[title="Next"]')
  await page.waitForTimeout(800)
  await page.click('.mini button[title="Next"]')
  await page.waitForTimeout(800)
  const cls = await page.getAttribute('.mini-q', 'class')
  if (!/hires/.test(cls ?? '')) throw new Error('not marked hi-res: ' + cls)
  if (await page.locator('button[title$="15 seconds"]').count()) throw new Error('podcast buttons on a music track')
})
await shot('12b-mini-track')
await step('keyboard: every mini player control shows its focus', () => tabThrough('mini player'))
await page.hover('.mini')
await shot('12c-mini-hover')
await step('pins are separate per window', async () => {
  // default: mini pinned, full not
  const onTop = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isAlwaysOnTop())
  if (!(await onTop())) throw new Error('mini should be on top by default')
  await page.hover('.mini')
  await page.click('.mini-win button[title^="Mini player stays on top"]')
  await page.waitForTimeout(300)
  if (await onTop()) throw new Error('mini unpin failed')
  await page.click('.mini-win button[title^="Keep mini player on top"]')
  await page.waitForTimeout(300)
  await page.click('.mini-win button[title^="Full player"]')
  await page.waitForSelector('.now-title')
  if (await onTop()) throw new Error('full window inherited the mini pin')
})
await step('minimize to mini player', async () => {
  await page.click('.rail-btn[aria-label="Settings"]')
  await page.click('button[aria-label="Minimize to mini player"]')
  await page.waitForTimeout(300)
  await page.click('.win-btn[title="Minimize"]')
  await page.waitForSelector('.mini', { timeout: 5000 })
  await page.click('.mini-win button[title^="Full player"]', { force: true })
  await page.waitForSelector('.settings')
  await page.click('button[aria-label="Minimize to mini player"]')
})
await shot('11-settings')
await step('move here and join', async () => {
  await page.click('.rail-btn[aria-label="Now playing"]')
  const title = (await page.textContent('.now-title'))?.trim()
  const selected = () => page.evaluate(async () => (await window.desk.getConfig()).settings.selectedPlayerId)
  await page.click('.picker-pill')
  await page.hover('.picker-row:has-text("Living Room")')
  await shot('23-move-here')
  // Living Room has its own paused queue: the first click asks, the second replaces
  await page.click('.picker-row:has-text("Living Room") .move-btn')
  await page.waitForSelector('.move-btn.confirm')
  await page.click('.picker-row:has-text("Living Room") .move-btn')
  await page.waitForFunction(() => document.querySelector('.picker-pill .name')?.textContent === 'Living Room', null, { timeout: 5000 })
  if ((await page.textContent('.now-title'))?.trim() !== title) throw new Error('track did not move along')
  if ((await selected()) !== 'kitchen') throw new Error('target not selected')
  // Living Room (Sonos) can sync with Office (Sonos), not with Studio: a Group button on Office's own row
  await page.click('.picker-pill')
  await page.waitForSelector('.picker-row:has-text("Office") .group-btn', { state: 'visible' })
  if (await page.locator('.picker-row:has-text("Studio") .group-btn').count()) throw new Error('offered a player that cannot be grouped')
  // Group sits left of Move here, as on Android
  const order = await page.$$eval('.picker-row:has-text("Office") .pill-btn', (b) => b.map((x) => x.textContent?.trim()))
  if (order.join('|') !== 'Group|Move here') throw new Error('buttons ' + order.join('|'))
  await page.click('.picker-row:has-text("Office") .group-btn')
  await page.waitForTimeout(150)
  if ((await page.getAttribute('.picker-row:has-text("Office") .group-btn', 'aria-pressed')) !== 'true') throw new Error('Office did not group at once')
  await page.waitForTimeout(900)
  if ((await page.getAttribute('.picker-row:has-text("Office") .group-btn', 'aria-pressed')) !== 'true') throw new Error('Office did not stay grouped')
  if ((await page.textContent('.picker-row:has-text("Office") .group-btn'))?.trim() !== 'Grouped') throw new Error('no Grouped label')
  await shot('24-group-player')
  await page.click('.picker-row:has-text("Office") .group-btn')
  await page.waitForTimeout(900)
  if ((await page.getAttribute('.picker-row:has-text("Office") .group-btn', 'aria-pressed')) !== 'false') throw new Error('Office did not leave')
  await page.keyboard.press('Escape')
})
await step('check now finds an update; skip hides it', async () => {
  await page.click('.rail-btn[aria-label="Settings"]')
  if (updateRequests !== 0) throw new Error('automatic check while off')
  await page.click('button:has-text("Check now")')
  // a manual check shows that it runs, however fast GitHub answers
  if (!(await page.textContent('.update-line'))?.includes('Checking')) throw new Error('no visible check')
  await page.waitForSelector('.notice-card[aria-label="Update available"]', { timeout: 5000 })
  const card = await page.textContent('.notice-card')
  if (!card.includes('9.9.9') || card.includes('**') || card.includes('<b>') || card.includes('example.invalid')) throw new Error('summary not plain text: ' + card)
  if (!(await page.isVisible('.rail-btn .update-dot'))) throw new Error('no update dot')
  await shot('26-update-available')
  await page.click('.notice-card button:has-text("Skip this version")')
  await page.waitForSelector('.notice-card', { state: 'detached' })
  if (await page.isVisible('.rail-btn .update-dot')) throw new Error('dot stays after skip')
  if (updateRequests !== 1) throw new Error('expected one request, got ' + updateRequests)
})
// these replace the queue, so they come after the steps that need it
const bookAt = async () => (await page.textContent('.now .seek .time')).split(':').reduce((n, x) => n * 60 + Number(x), 0)
await step('audiobooks: continue where it stopped, chapters and 15 s jumps', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.click('.tab:has-text("Audiobooks")')
  await page.locator('.view:not(.hidden) .grid .card-open', { hasText: 'Lighthouse' }).click()
  await page.click('.view:not(.hidden) .btn.primary:has-text("Continue")')
  await page.waitForSelector('.view:not(.hidden) .row.chapter.current:has-text("Salt and rope")', { timeout: 4000 })
  await page.click('.view:not(.hidden) .btn.primary:has-text("Pause")')
  await page.waitForSelector('.view:not(.hidden) .btn.primary:has-text("Continue")', { timeout: 2000 })
  await page.click('.view:not(.hidden) .btn.primary:has-text("Continue")')
  await page.click('.rail-btn[aria-label="Now playing"]')
  await page.waitForSelector('.now-album button:has-text("Salt and rope")', { timeout: 4000 })
  if ((await page.textContent('.now-artist')).trim() !== 'Ada Merrow') throw new Error('author: ' + (await page.textContent('.now-artist')))
  const from = await bookAt()
  if (from < 1500 || from > 1520) throw new Error('did not resume: ' + from)
  await page.click('.now button[title="Forward 15 seconds"]')
  await jumped(bookAt, from, 15, 'Forward 15 seconds')
  await page.locator('.now-right .row.chapter', { hasText: 'A visitor' }).dblclick()
  await page.waitForSelector('.now-right .row.chapter.current:has-text("A visitor")', { timeout: 3000 })
  const at = await bookAt()
  if (at < 2700 || at > 2710) throw new Error('chapter starts at ' + at)
  await shot('39-now-playing-audiobook')
  await page.click('.now-album button')
  await page.waitForSelector('.view:not(.hidden) .detail-title:has-text("Lighthouse")', { timeout: 3000 })
})
await step('audiobooks: start another book at a chapter', async () => {
  await page.click('.rail-btn[aria-label="Library"]')
  await page.locator('.view:not(.hidden) .grid .card-open', { hasText: 'Fog' }).click()
  await page.locator('.view:not(.hidden) .row.chapter', { hasText: 'Harbours' }).dblclick({ timeout: 4000 })
  await page.waitForSelector('.view:not(.hidden) .row.chapter.current:has-text("Harbours")', { timeout: 4000 })
})
await step('forget token and delete all data ask first', async () => {
  await page.click('.rail-btn[aria-label="Settings"]')
  const cfg = () => page.evaluate(() => window.desk.getConfig())
  const forget = page.locator('.set-row:has-text("Forget token") button')
  await forget.click()
  await page.waitForSelector('dialog.confirm[open]')
  if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Cancel') throw new Error('focus is not on Cancel')
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog.confirm', { state: 'detached' })
  if (!(await cfg()).hasToken) throw new Error('token gone after Escape')
  if (!(await forget.evaluate((b) => b === document.activeElement))) throw new Error('focus did not go back')

  await page.evaluate(() => localStorage.setItem('recentSearches', '["demo"]'))
  await page.click('.set-row:has-text("Delete all app data") button')
  const text = await page.innerText('dialog.confirm')
  for (const t of ['token', 'server address', 'recent searches', 'settings']) if (!text.includes(t)) throw new Error('dialog does not name: ' + t)
  await shot('29-delete-all-data')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await shot('30-light-delete-all-data')
  await page.click('dialog.confirm button:has-text("Delete all")')
  await page.waitForSelector('.setup-card', { timeout: 10000 })
  const c = await cfg()
  if (c.hasToken || c.settings.serverUrl || c.settings.updateSkipped || c.settings.updateCheck !== 'ask') throw new Error('left behind: ' + JSON.stringify(c.settings))
  if (await page.evaluate(() => localStorage.length)) throw new Error('recent searches left behind')
  if (existsSync(join(profile, 'token.bin'))) throw new Error('token file left behind')
})
releases.close()
other.close()
console.log('errors:', JSON.stringify(errors, null, 1))
await app.close()
if (errors.length) process.exitCode = 1
