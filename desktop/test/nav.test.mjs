import { test } from 'node:test'
import assert from 'node:assert/strict'
import { START, loadNav, saveNav, step, stepBack } from '../src/renderer/src/nav.ts'

const page = (id, kind = 'podcast') => ({ kind, item: { item_id: id, provider: 'library', name: `Name ${id}`, uri: `library://${kind}/${id}`, media_type: kind, publisher: 'x' } })
const at = (s, to) => ({ ...s, ...step(s, to) })
const place = ({ view, details, libTab }) => ({ view, details, libTab })

test('back undoes every step in turn, across views', () => {
  const seen = [START]
  let s = START
  for (const to of [{ view: 'library' }, { libTab: 'podcasts' }, { details: { search: [], library: [page('a')] } }, { view: 'search' }, { view: 'now' }]) seen.push((s = at(s, to)))
  for (const before of seen.slice(0, -1).reverse()) {
    s = { ...s, ...stepBack(s) }
    assert.deepEqual(place(s), place(before))
  }
  assert.equal(stepBack(s), null)
})

test('staying where you are is no step', () => {
  assert.deepEqual(step(START, { view: 'now' }), {})
})

test('the way back is limited', () => {
  let s = START
  for (let i = 0; i < 200; i++) s = at(s, { view: i % 2 ? 'now' : 'search' })
  assert.equal(s.history.length, 50)
})

test('the last place survives a restart, and its page still leads back to its list', () => {
  let s = at(at(START, { view: 'library', libTab: 'podcasts' }), { details: { search: [], library: [page('a')] } })
  s = { ...s, prefs: { ...s.prefs, order: 'play_count_desc', episodeOrder: 'oldest' } }
  const raw = saveNav(s, 'http://192.168.1.20:8095', () => null)
  const next = loadNav(raw, 'http://192.168.1.20:8095')
  assert.equal(next.view, 'library')
  assert.equal(next.libTab, 'podcasts')
  assert.deepEqual(next.prefs, s.prefs)
  assert.deepEqual(next.details.library[0].item, { item_id: 'a', provider: 'library', name: 'Name a', uri: 'library://podcast/a', media_type: 'podcast', image: null })
  assert.deepEqual({ ...next, ...stepBack(next) }.details.library, [])
  // pages of another server are dropped, the rest stays
  const other = loadNav(raw, 'http://192.168.1.30:8095')
  assert.deepEqual(other.details.library, [])
  assert.equal(other.libTab, 'podcasts')
})

test('an open audiobook and its section survive a restart', () => {
  const s = at(at(START, { view: 'library', libTab: 'audiobooks' }), { details: { search: [], library: [page('b', 'audiobook')] } })
  const next = loadNav(saveNav(s, 'x', () => null), 'x')
  assert.equal(next.libTab, 'audiobooks')
  assert.equal(next.details.library[0].kind, 'audiobook')
})

test('nothing or nonsense stored: the start values, with the library on For you', () => {
  for (const raw of [null, '', 'null', '{', '[]', '{"view":"settings","libTab":7,"details":{"library":[null,{"kind":"x"}]},"prefs":{"order":"drop"}}']) assert.deepEqual(loadNav(raw, ''), START, String(raw))
  assert.equal(START.libTab, 'foryou')
})
