// Checks the packed apps in dist/: the package.json inside must keep the old productName. The
// settings folder and the macOS Keychain entry come from it (see src/main/index.ts), so with
// another name an update would lose the settings and sign people out.
//   node scripts/check-name.mjs        after electron-builder
import { extractFile } from '@electron/asar'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const NAME = 'Tessellators Player for Music Assistant'
const packed = readdirSync('dist', { recursive: true }).filter((f) => /[\\/]app\.asar$/.test(f))
if (packed.length === 0) {
  console.error('no packed app in dist')
  process.exit(1)
}
let failed = false
for (const f of packed) {
  const { productName } = JSON.parse(extractFile(join('dist', f), 'package.json').toString())
  failed ||= productName !== NAME
  console.log(`${productName === NAME ? 'ok  ' : 'FAIL'}  ${f}  productName: ${productName}`)
}
process.exit(failed ? 1 : 0)
