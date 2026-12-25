import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NOT_CONNECTED, NO_ANSWER, errorText } from '../src/renderer/src/ma/errors.ts'

const maError = (code) => Object.assign(new Error(`E${code}: Traceback (most recent call last)`), { name: 'MAError', code })

test('every code of Music Assistant gets two or more plain sentences, never the raw text', () => {
  for (const code of [NOT_CONNECTED, NO_ANSWER, ...Array(27).keys(), 999]) {
    const text = errorText(maError(code))
    assert.doesNotMatch(text, /\d|Traceback|error/i, `code ${code}`)
    assert.ok(text.split('. ').length >= 2, `code ${code}: ${text}`)
  }
})

test('an unknown error does not show its message', () => {
  assert.doesNotMatch(errorText(new TypeError('x is undefined')), /undefined/)
  assert.equal(errorText('boom'), errorText(null))
})
