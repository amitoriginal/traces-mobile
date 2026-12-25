import { describe, expect, it } from 'vitest'
import { formatVersion } from '../src/ui/format'

describe('the version, as About Traces shows it', () => {
  it("is the time of the build as one number, in the phone's own time", () => {
    expect(formatVersion(new Date(2026, 11, 22, 10, 12).toISOString())).toBe('2026.12.22.1012')
    expect(formatVersion(new Date(2027, 0, 3, 9, 5).toISOString())).toBe('2027.01.03.0905')
  })
})
