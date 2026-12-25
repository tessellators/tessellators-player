import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readLimited } from '../src/main/limit.ts'

/** A response that never ends by itself and counts what was taken from it. */
function endless(chunk = 1000) {
  const seen = { chunks: 0, cancelled: false }
  const body = new ReadableStream({
    pull(c) {
      seen.chunks++
      c.enqueue(new Uint8Array(chunk))
    },
    cancel() {
      seen.cancelled = true
    }
  })
  return { res: new Response(body), seen }
}

test('returns the text of a small response, also with characters split across chunks', async () => {
  const bytes = new TextEncoder().encode('{"a":"ü €"}')
  const body = new ReadableStream({
    start(c) {
      for (const b of bytes) c.enqueue(new Uint8Array([b]))
      c.close()
    }
  })
  assert.equal(await readLimited(new Response(body), 100), '{"a":"ü €"}')
})

test('exactly the limit is allowed', async () => {
  assert.equal((await readLimited(new Response('x'.repeat(100)), 100)).length, 100)
  await assert.rejects(readLimited(new Response('x'.repeat(101)), 100), /too large/)
})

test('stops an endless download at the limit', async () => {
  const { res, seen } = endless()
  await assert.rejects(readLimited(res, 5000), /too large/)
  assert.equal(seen.cancelled, true)
  assert.ok(seen.chunks <= 8, `${seen.chunks} chunks read`)
})

test('a declared size above the limit is refused before reading', async () => {
  const { res, seen } = endless()
  const big = new Response(res.body, { headers: { 'content-length': '9999999' } })
  await assert.rejects(readLimited(big, 5000), /too large/)
  assert.ok(seen.chunks <= 1)
})
