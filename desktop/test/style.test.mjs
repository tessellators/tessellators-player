// One set of corner sizes, font weights and durations (docs/DESIGN.md).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const values = (property) => [...css.matchAll(new RegExp(`(?<![\\w-])${property}: ([^;}]+)`, 'g'))].map((m) => m[1].trim())

test('corners use the shared sizes or are fully round', () => {
  for (const v of values('border-radius')) assert.match(v, /^(var\(--r-(sm|md|lg|xl|2xl)\)|50%|999px|inherit)$/)
  assert.deepEqual([...css.matchAll(/--r-\w+: (\d+)px/g)].map((m) => +m[1]), [8, 12, 16, 24, 28])
})

test('font weights are 400, 500, 600 or 700', () => {
  for (const v of values('font-weight')) assert.match(v, /^[4567]00$/)
})

test('only opacity and transform move, in the shared durations', () => {
  for (const v of values('transition')) {
    if (/^none/.test(v)) continue
    for (const part of v.split(/,\s*(?![^(]*\))/)) assert.match(part, /^(opacity|transform) (var\(--(fast|medium|slow)\)|1200ms)( var\(--ease\))?$/)
  }
  for (const [, name, body] of css.matchAll(/@keyframes (\w+) \{((?:[^{}]*\{[^{}]*\})*)/g))
    for (const [, property] of body.matchAll(/([\w-]+):/g)) assert.match(property, /^(opacity|transform)$/, name)
  // endless loops (spinner, loading, playing bars) have their own pace
  for (const v of values('animation')) assert.match(v, /^none|infinite|var\(--(fast|medium|slow)\)/)
})
