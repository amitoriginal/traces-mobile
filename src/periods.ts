import type { Range } from '@web/stats/daily'

export const RANGES: [Range, string][] = [[30, '30 days'], [90, '90 days'], [365, '1 year'], ['all', 'All time']]
/** A period from the text that a menu knows it by. */
export const rangeOf = (key: string): Range => RANGES.find(([range]) => String(range) === key)?.[0] ?? (key as Range)
/** What a menu offers. The Map also has each calendar year, once there is more than one. */
export const rangeOptions = (years: string[] = []): [string, string][] => [...RANGES.map(([range, name]): [string, string] => [String(range), name]), ...(years.length > 1 ? years.map((year): [string, string] => [year, year]) : [])]
