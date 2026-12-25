import { expect, it } from 'vitest'
import { makeSample } from '@web/data/sample'
import { buildModel } from '@web/model'
import type { Range } from '@web/stats/daily'
import { inPeriod } from '../src/period'

it('gives every period just as the web app does', () => {
  const data = makeSample('2026-12-16')
  const model = buildModel(data)!
  for (const range of [30, 90, 365, 'all', '2025', '2026', '1999'] as Range[]) {
    const web = buildModel(data, range)!
    expect([range, inPeriod(model, range).range, inPeriod(model, range).period]).toEqual([range, web.range, web.period])
  }
})
