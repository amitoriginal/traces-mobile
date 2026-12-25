import { describe, expect, it } from 'vitest'
import { together, type Footprint } from '../src/map/together'

/** A marker 60 wide and 22 high with its left edge at x. "+2" makes it 30 wider, and "+12" 36. */
const at = (x: number, y = 300): Footprint => ({ x, y, width: 60, height: 22, wider: [30, 36] })

describe('stops on the day map', () => {
  it('each keep their marker when none covers another', () => {
    expect(together([at(0), at(100), at(0, 340)])).toEqual({ shownWith: [0, 1, 2], more: [0, 0, 0] })
  })

  it('show as the first of them when they would cover each other, which says how many more are there', () => {
    expect(together([at(0), at(40), at(50, 310)])).toEqual({ shownWith: [0, 0, 0], more: [2, 0, 0] })
  })

  it('make room for "+2"', () => {
    // The third covers the first. With "+1" the first then reaches the second, which was clear of it before.
    expect(together([at(0), at(90), at(20, 290)])).toEqual({ shownWith: [0, 0, 0], more: [2, 0, 0] })
    // From ten on, the count takes one more digit.
    const ten = (count: number) => [...Array.from({ length: count }, () => at(0)), at(98)]
    expect(together(ten(10)).more[0]).toBe(9)
    expect(together(ten(11)).more[0]).toBe(11)
  })

  it('keep a little space between them', () => {
    expect(together([at(0), at(66)]).more).toEqual([1, 0])
    expect(together([at(0), at(68)]).more).toEqual([0, 0])
    // Above each other, too: 22 for the marker, and 4 on each side.
    expect(together([at(0), at(0, 329)]).more).toEqual([1, 0])
    expect(together([at(0), at(0, 330)]).more).toEqual([0, 0])
  })

  it('grow to the left when the name stands there', () => {
    const left = (x: number) => ({ ...at(x), toLeft: true })
    // The second one covers the first, which then says "+1" and reaches 30 farther to one side.
    expect(together([left(100), left(130), at(10)]).more).toEqual([2, 0, 0])
    expect(together([at(100), at(130), at(10)]).more).toEqual([1, 0, 0])
    expect(together([left(100), left(130), at(185)]).more).toEqual([1, 0, 0])
    // Alone, it needs no room for that.
    expect(together([left(100), at(30)]).more).toEqual([0, 0])
  })

  it('let the place tapped in the list go first', () => {
    expect(together([at(0), at(40)], [1, 0])).toEqual({ shownWith: [1, 1], more: [0, 1] })
  })
})
