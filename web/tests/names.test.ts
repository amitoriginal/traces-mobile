import { describe, expect, it } from 'vitest'
import { placeNames, type Circle } from '../src/map/names'

const room = { left: 6, right: 396, top: 150, bottom: 600 }
const circle = (x: number, y: number, radius = 10): Circle => ({ x, y, radius })

/** On which side of its circle each name stands. Every name is 80 wide and 20 high. */
function sides(circles: Circle[], named = circles, within = room) {
  return placeNames(named.map(c => ({ circle: c, width: 80, height: 20 })), circles, within).map((place, i) => {
    if (!place) return 'nowhere'
    const { radius } = named[i]
    return place.y >= radius ? 'below' : place.y + 20 <= -radius ? 'above' : place.x >= radius ? 'right' : 'left'
  })
}

describe('names on the map', () => {
  it('stand below their circles, with a little space', () => {
    expect(sides([circle(100, 300), circle(300, 300)])).toEqual(['below', 'below'])
    expect(placeNames([{ circle: circle(100, 300), width: 80, height: 20 }], [], room)).toEqual([{ x: -40, y: 12 }])
  })

  it('never cover each other, and the most important one keeps its place', () => {
    expect(sides([circle(150, 300), circle(170, 300)], undefined)).toEqual(['below', 'above'])
  })

  it('make room for other circles, also for those without a name', () => {
    // The small city lies on the edge of the large one, so only its right side is free.
    expect(sides([circle(150, 300, 35), circle(190, 320, 12)])).toEqual(['below', 'right'])
    const [city, spot] = [circle(150, 300), circle(150, 322)]
    expect(sides([city, spot], [city])).toEqual(['above'])
  })

  it('are left out when they would hide another circle, unless the person wants them', () => {
    const [town, ...others] = [circle(200, 300), circle(200, 325), circle(200, 275), circle(250, 300), circle(150, 300)]
    const place = (wanted: boolean) => placeNames([{ circle: town, width: 80, height: 20, wanted }], [town, ...others], room)[0]
    expect(place(false)).toBeUndefined()
    expect(place(true)).toEqual({ x: -40, y: 12 })
  })

  it('are left out when other names take every side', () => {
    expect(sides(Array.from({ length: 5 }, () => circle(200, 300)))).toEqual(['below', 'above', 'right', 'left', 'nowhere'])
  })

  it('do not hide behind the panel', () => {
    expect(sides([circle(200, 580)])).toEqual(['above'])
    // Covered on every side, a name still stands where the most of it can be read.
    expect(sides([circle(200, 590)], undefined, { ...room, top: 565 })).toEqual(['right'])
  })

  it('do not run into the scale of the map', () => {
    const scale = { left: 0, right: 90, top: 560, bottom: 600 }
    const [place] = placeNames([{ circle: circle(60, 540, 20), width: 80, height: 20 }], [], room, [scale])
    expect(place).toEqual({ x: -40, y: -42 })
  })

  it('move sideways at the edge of the screen, but not away from their circle', () => {
    const x = (at: number) => placeNames([{ circle: circle(at, 300), width: 90, height: 20 }], [], { ...room, top: 300, bottom: 330 })[0]?.x
    expect([x(200), x(380), x(20)]).toEqual([-45, -74, -14])
    expect(x(-200)).toBe(-10)
  })
})
