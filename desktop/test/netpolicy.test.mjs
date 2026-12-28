import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkServerUrl, needsConfirmation, requestAllowed } from '../src/shared/netpolicy.ts'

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

test('the page only reaches the configured server', () => {
  const servers = ['http://homeassistant.local:8095', 'http://192.168.0.20:8095', '']
  for (const url of ['ws://192.168.0.20:8095/ws', 'http://192.168.0.20:8095/imageproxy/x?size=256', 'ws://homeassistant.local:8095/ws']) assert.equal(requestAllowed(url, servers), true, url)
  for (const url of ['http://192.168.0.20/', 'https://192.168.0.20:8095/', 'http://192.168.0.21:8095/', 'wss://example.com/', 'http://192.168.0.20:8095@example.com/', 'file:///c:/', 'about:blank']) assert.equal(requestAllowed(url, servers), false, url)
  assert.equal(requestAllowed('http://example.com/', ['']), false)
})
