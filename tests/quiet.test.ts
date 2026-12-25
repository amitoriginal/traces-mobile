import { expect, it } from 'vitest'
import { quietDays } from '../src/collect/quiet'

const TODAY = '2026-12-16'
const HOME = { lat: 48.2082, lon: 16.3738 }
const OFFICE = { lat: 48.25, lon: 16.4 }
const save = (day: string, place = HOME, source: 'log' | 'photo' = 'log') => ({ day, ...place, source })

it('notices the days on which the phone saved no place', () => {
  expect(quietDays([save('2026-12-12'), save(TODAY)], TODAY, false)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
  // Today doesn't count, because opening the app saves a place, and neither does a photo.
  expect(quietDays([save('2026-12-12'), save('2026-12-15', OFFICE, 'photo')], TODAY, false)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
})

it('says nothing while places come in, or before there are any', () => {
  expect(quietDays([save('2026-12-12'), save('2026-12-15'), save(TODAY)], TODAY, false)).toBeUndefined()
  expect(quietDays([save(TODAY)], TODAY, false)).toBeUndefined()
  expect(quietDays([], TODAY, false)).toBeUndefined()
})

it('takes no quiet days at home for a mistake on a phone that only tells when someone comes and goes', () => {
  expect(quietDays([save('2026-12-12'), save(TODAY, { lat: 48.2083, lon: 16.374 })], TODAY, true)).toBeUndefined()
  // Until the phone knows where it is now, nobody can tell.
  expect(quietDays([save('2026-12-12')], TODAY, true)).toBeUndefined()
  // Whoever is somewhere else has left, and that was missed.
  expect(quietDays([save('2026-12-12'), save(TODAY, OFFICE)], TODAY, true)).toEqual({ from: '2026-12-13', to: '2026-12-15' })
})
