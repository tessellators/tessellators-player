import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sortEpisodes } from '../src/renderer/src/ma/episodes.ts'
import { filterByName } from '../src/renderer/src/ma/rank.ts'

const ep = (name, release_date) => ({ name, metadata: { release_date } })
const names = (l) => l.map((e) => e.name).join('|')

test('by date, both ways; episodes without a date stay last in their order', () => {
  const list = [ep('x', null), ep('b', '2026-02-01T10:00:00+02:00'), ep('c', '2026-03-01'), ep('y'), ep('a', '2026-01-01T00:00:00Z')]
  assert.equal(names(sortEpisodes(list, 'newest')), 'c|b|a|x|y')
  assert.equal(names(sortEpisodes(list, 'oldest')), 'a|b|c|x|y')
})

test('no dates at all: the order of the server', () => {
  const list = [ep('2'), ep('1'), ep('3')]
  assert.equal(names(sortEpisodes(list, 'oldest')), '2|1|3')
})

test('search: every word, any order, any case, accents optional', () => {
  const list = [ep('Folge 12: Über Züge'), ep('Late trains'), ep('Trains')]
  assert.equal(names(filterByName(list, 'zuge 12')), 'Folge 12: Über Züge')
  assert.equal(names(filterByName(list, 'TRAIN')), 'Late trains|Trains')
  assert.equal(names(filterByName(list, '  ')), names(list))
  assert.equal(names(filterByName(list, 'plane')), '')
})
