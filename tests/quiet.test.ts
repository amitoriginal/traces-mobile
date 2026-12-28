import { expect, it } from 'vitest'
import { quietDays } from '../src/collect/quiet'

const TODAY = '2026-12-16'
const LONG_AGO = '2026-10-01'
const HOME = { lat: 48.2082, lon: 16.3738 }
const OFFICE = { lat: 48.25, lon: 16.4 }
const save = (day: string, place = HOME, source: 'log' | 'photo' = 'log') => ({ day, time: `${day}T08:00:00Z`, ...place, source })
const NOON = Date.parse(`${TODAY}T12:00:00Z`)

it('notices the days on which the phone saved no place', () => {
  expect(quietDays([save('2026-12-12'), save(TODAY)], TODAY, LONG_AGO, false)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
  // Today doesn't count, because opening the app saves a place, and neither does a photo.
  expect(quietDays([save('2026-12-12'), save('2026-12-15', OFFICE, 'photo')], TODAY, LONG_AGO, false)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
})

it('says nothing while places come in', () => {
  expect(quietDays([save('2026-12-12'), save('2026-12-15'), save(TODAY)], TODAY, LONG_AGO, false)).toBeUndefined()
})

it('counts only from the day on which places were turned on', () => {
  // Someone has just loaded an old folder, and turned places on today or yesterday.
  expect(quietDays([save('2026-11-02'), save(TODAY)], TODAY, TODAY, false)).toBeUndefined()
  expect(quietDays([save('2026-11-02'), save(TODAY)], TODAY, '2026-12-15', false)).toBeUndefined()
  expect(quietDays([save('2026-11-02'), save(TODAY)], TODAY, '2026-12-13', false)).toEqual({ from: '2026-12-14', to: '2026-12-15' })
  // Nothing at all has come since.
  expect(quietDays([], TODAY, '2026-12-13', false)).toEqual({ from: '2026-12-14', to: '2026-12-15' })
  expect(quietDays([save('2026-11-02'), save(TODAY)], TODAY, undefined, false)).toBeUndefined()
})

it('takes no quiet days at home for a mistake on a phone that only tells when someone comes and goes', () => {
  expect(quietDays([save('2026-12-12'), save(TODAY, { lat: 48.2083, lon: 16.374 })], TODAY, LONG_AGO, true, NOON)).toBeUndefined()
  // Until the phone knows where it is now, nobody can tell.
  expect(quietDays([save('2026-12-12')], TODAY, LONG_AGO, true, NOON)).toBeUndefined()
  // Whoever is somewhere else has left, and that was missed.
  const elsewhere = [save('2026-12-12'), save(TODAY, OFFICE)]
  expect(quietDays(elsewhere, TODAY, LONG_AGO, true, NOON)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
  // On the way to work, iOS hasn't reported yet that the weekend at home is over.
  expect(quietDays(elsewhere, TODAY, LONG_AGO, true, NOON - 3 * 3_600_000)).toBeUndefined()
})

it('also notices it for someone who only ever looks in briefly', () => {
  const [early, late] = [Date.parse(`${TODAY}T08:05:00Z`), NOON]
  const briefly = [save('2026-11-29'), save('2026-12-07', OFFICE), save(TODAY)]
  expect(quietDays(briefly, TODAY, LONG_AGO, true, early)).toEqual({ from: '2026-11-30', to: '2026-12-06' })
  expect(quietDays(briefly, TODAY, LONG_AGO, true, late)).toEqual({ from: '2026-12-08', to: '2026-12-15' })
  // Once places come in again, what was missed long ago is no news.
  expect(quietDays([save('2026-11-29'), save('2026-12-07', OFFICE), save('2026-12-08'), save(TODAY, OFFICE)], TODAY, LONG_AGO, true, early)).toBeUndefined()
})
