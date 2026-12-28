import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { announcedUrl } from '../src/shared/netpolicy.ts'

// the same list as android/.../NetworkPolicyTest.kt
const { cases } = JSON.parse(readFileSync(new URL('../../testdata/discovery-rule.json', import.meta.url), 'utf8'))

for (const c of cases) test(`found server: ${c.name}`, () => assert.equal(announcedUrl(c.base, c.from, c.port), c.url))
