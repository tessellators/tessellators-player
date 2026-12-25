import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkServerUrl } from '../src/shared/netpolicy.ts'

// the same list as android/.../NetworkPolicyTest.kt
const cases = JSON.parse(readFileSync(new URL('../../testdata/address-rule.json', import.meta.url), 'utf8'))

for (const url of cases.allowed) test(`allowed: ${url}`, () => assert.equal(checkServerUrl(url), null))
for (const url of cases.refused) test(`refused: ${url || '(empty)'}`, () => assert.equal(typeof checkServerUrl(url), 'string'))
