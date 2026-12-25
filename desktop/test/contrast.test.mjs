import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accentFor, contrast, PAGE } from '../src/renderer/src/contrast.ts'

test('contrast matches the WCAG reference values', () => {
  assert.equal(contrast([0, 0, 0], [255, 255, 255]).toFixed(1), '21.0')
  assert.equal(contrast([255, 255, 255], [119, 119, 119]).toFixed(2), '4.48')
})

test('text on the accent and accent as text reach 4.5:1 for every cover colour', () => {
  for (const scheme of ['dark', 'light'])
    for (let r = 0; r <= 255; r += 17)
      for (let g = 0; g <= 255; g += 17)
        for (let b = 0; b <= 255; b += 17) {
          const a = accentFor([r, g, b], scheme)
          const at = `${scheme} ${r},${g},${b}`
          assert.ok(contrast(a.fill, a.on) >= 4.5, `text on accent, ${at}: ${contrast(a.fill, a.on)}`)
          assert.ok(contrast(a.text, PAGE[scheme]) >= 4.5, `accent as text, ${at}`)
        }
})
