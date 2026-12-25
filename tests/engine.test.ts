import { expect, it } from 'vitest'
import { rangeOf } from '../src/engine'

const at = (day: string) => new Date(`${day}T00:00:00Z`)
const range = (language: string, from: string, to: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  rangeOf(new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }), at(from), at(to)).replace(/\s/g, ' ')

it('writes what two dates share only once', () => {
  expect(range('en-GB', '2026-11-14', '2026-11-17')).toBe('14 – 17 Nov 2026')
  expect(range('en-US', '2026-11-14', '2026-11-17')).toBe('Nov 14 – 17, 2026')
  expect(range('en-US', '2026-11-14', '2026-11-17', { day: 'numeric', month: 'short' })).toBe('Nov 14 – 17')
})

it('writes the month twice when it changes, also when the day is the same', () => {
  expect(range('en-GB', '2026-11-30', '2026-12-02')).toBe('30 Nov – 2 Dec 2026')
  expect(range('en-US', '2026-11-14', '2026-12-14')).toBe('Nov 14 – Dec 14, 2026')
})

it('writes both dates in full when the year changes, and one date alone when both are the same', () => {
  expect(range('en-GB', '2026-12-30', '2027-01-02')).toBe('30 Dec 2026 – 2 Jan 2027')
  expect(range('en-GB', '2026-12-30', '2027-12-30')).toBe('30 Dec 2026 – 30 Dec 2027')
  expect(range('en-GB', '2026-12-30', '2026-12-30')).toBe('30 Dec 2026')
})

it('writes the same words and numbers as an engine that can write ranges', () => {
  const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu)!.join(' ')
  for (const language of ['en-IN', 'en-GB', 'en-US', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl']) {
    const format = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    for (const [from, to] of [['2026-11-14', '2026-11-17'], ['2026-11-30', '2026-12-02'], ['2026-12-30', '2027-01-02']]) {
      expect(words(rangeOf(format, at(from), at(to))), `${language} ${from}`).toBe(words(format.formatRange(at(from), at(to))))
    }
  }
})
