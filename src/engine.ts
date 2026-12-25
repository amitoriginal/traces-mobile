/** From the largest to the smallest. */
const UNITS = ['year', 'month', 'day']

/**
 * Two dates as one range, with what they share written once: "14 – 17 Nov", "30 Nov – 2 Dec 2026", or both in full when
 * their years differ. It follows the order of the phone's own way to write a date.
 */
export function rangeOf(format: Intl.DateTimeFormat, from: Date, to: Date): string {
  const [first, last] = [format.formatToParts(from), format.formatToParts(to)]
  const write = (parts: Intl.DateTimeFormatPart[]) => parts.map(p => p.value).join('')
  const valueOf = (parts: Intl.DateTimeFormatPart[], unit: string) => parts.find(p => p.type === unit)?.value
  const differs = UNITS.findIndex(unit => valueOf(first, unit) !== valueOf(last, unit))
  if (differs < 0) return write(last)
  // A smaller unit belongs to a larger one that differs: 14 Nov to 14 Dec isn't "14 Nov – Dec".
  const twice = first.flatMap((p, i) => (UNITS.slice(differs).includes(p.type) ? [i] : []))
  return `${write(first.slice(0, twice.at(-1)! + 1))} – ${write(last.slice(twice[0]))}`
}

// Hermes, the engine that runs this app, is the only one that can't write a range, and the rules need it for the days of a trip.
// It is always this one, also where an engine has its own, so every phone writes alike.
Intl.DateTimeFormat.prototype.formatRange = function (this: Intl.DateTimeFormat, from, to) {
  return rangeOf(this, new Date(from as Date), new Date(to as Date))
}
