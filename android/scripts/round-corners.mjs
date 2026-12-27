// Rounds the corners of the Android screenshots and saves them as WebP for the README.
//   node android/scripts/round-corners.mjs <folder with PNG files> [outDir]
// Uses Playwright from desktop/ (run `npm ci` there first). CHROMIUM_PATH: a Chrome, Edge or
// Chromium binary when Playwright's own is not installed.
import { createRequire } from 'node:module'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const { chromium } = createRequire(new URL('../../desktop/package.json', import.meta.url))('playwright-core')
const dir = resolve(process.argv[2] ?? 'shots')
const out = resolve(process.argv[3] ?? dir)
mkdirSync(out, { recursive: true })

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const page = await browser.newPage()
for (const f of readdirSync(dir).filter((f) => f.endsWith('.png')).sort()) {
  const webp = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64
    await img.decode()
    const scale = Math.min(1, 720 / img.width, 1600 / img.height)
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) })
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.beginPath()
    g.roundRect(0, 0, c.width, c.height, c.width / 12)
    g.clip()
    g.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/webp', 0.88).split(',')[1]
  }, readFileSync(join(dir, f)).toString('base64'))
  const file = join(out, f.replace(/\.png$/, '.webp'))
  writeFileSync(file, Buffer.from(webp, 'base64'))
  console.log(file)
}
await browser.close()
