import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chapterAt, chapterEnd, sortChapters } from '../src/renderer/src/ma/chapters.ts'

const list = sortChapters([{ position: 2, name: 'b', start: 100.5 }, { position: 1, name: 'a', start: 5, end: 90 }, { position: 3, name: 'c', start: 200 }])

test('chapters come in the order of the book', () => {
  assert.equal(list.map((c) => c.name).join(''), 'abc')
  assert.deepEqual(sortChapters(null), [])
})

test('the chapter at a position', () => {
  assert.equal(chapterAt(list, 0), -1)
  assert.equal(chapterAt(list, 5), 0)
  // the gap after a chapter still belongs to it
  assert.equal(chapterAt(list, 95), 0)
  // a jump to a chapter is rounded up to a whole second, so it lands inside
  assert.equal(chapterAt(list, Math.ceil(100.5)), 1)
  assert.equal(chapterAt(list, 9999), 2)
  assert.equal(chapterAt([], 10), -1)
})

test('a chapter ends at its own end, at the next one or with the book', () => {
  assert.deepEqual([0, 1, 2].map((i) => chapterEnd(list, i, 300)), [90, 200, 300])
})
