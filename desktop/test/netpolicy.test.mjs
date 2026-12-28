import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkServerUrl, needsConfirmation } from '../src/shared/netpolicy.ts'

// the same list as android/.../NetworkPolicyTest.kt
const cases = JSON.parse(readFileSync(new URL('../../testdata/address-rule.json', import.meta.url), 'utf8'))

for (const url of cases.allowed) test(`allowed: ${url}`, () => assert.equal(checkServerUrl(url), null))
for (const url of cases.refused) test(`refused: ${url || '(empty)'}`, () => assert.equal(typeof checkServerUrl(url), 'string'))

test('another server needs a confirmation, on plain http only', () => {
  const http = 'http://192.168.0.20:8095'
  assert.equal(needsConfirmation(http, null, 'a'), false)
  assert.equal(needsConfirmation(http, 'a', 'a'), false)
  assert.equal(needsConfirmation(http, 'a', 'b'), true)
  assert.equal(needsConfirmation(http, 'a', undefined), true)
  assert.equal(needsConfirmation('https://music.example.com', 'a', 'b'), false)
})
