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

/** Rounds as every browser writes a number: a half goes up, and what counts is the number as it is written, such as 5.65. */
export function roundHalfUp(value: number, digits: number): number {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e15) return value
  const [number, power = '0'] = String(Math.abs(value)).split('e')
  return Math.sign(value) * Number(`${Math.round(Number(`${number}e${Number(power) + digits}`))}e${-digits}`)
}

// On an iPhone, Hermes leaves this to Apple, and there a half goes to the even neighbor: 5.65 km were 5.6 there and 5.7 in the web app
// and on Android. The rules write every number with a point through this one function.
const write = Number.prototype.toLocaleString
Number.prototype.toLocaleString = function (this: number, languages?: Intl.LocalesArgument, options?: Intl.NumberFormatOptions) {
  const digits = options?.maximumFractionDigits
  return write.call(digits === undefined ? this : roundHalfUp(Number(this), digits), languages, options)
}
