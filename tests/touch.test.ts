import { expect, it } from 'vitest'
import { boxAt, circleAt, oneAnswer } from '../src/map/touch'

const large = { x: 100, y: 100, radius: 32 }
const small = { x: 120, y: 100, radius: 9 }

it('takes the circle on top where two lie over each other', () => {
  expect(circleAt([large, small], [122, 101])).toBe(1)
  expect(circleAt([large, small], [90, 100])).toBe(0)
})

it('takes a small circle that was missed by a little', () => {
  const alone = { x: 300, y: 300, radius: 9 }
  expect(circleAt([large, alone], [315, 310])).toBe(1)
  expect(circleAt([large, alone], [330, 300])).toBeUndefined()
})

it('takes the circle the finger is on rather than one next to it', () => {
  expect(circleAt([large, { x: 140, y: 100, radius: 9 }], [128, 100])).toBe(0)
})

it('takes nothing where nothing is', () => {
  expect(circleAt([large, small], [200, 200])).toBeUndefined()
  expect(circleAt([], [10, 10])).toBeUndefined()
})

it('takes the number nearest to the finger, also when it is missed by a little', () => {
  const boxes = [{ left: 0, right: 60, top: 0, bottom: 24 }, undefined, { left: 70, right: 120, top: 0, bottom: 24 }]
  expect(boxAt(boxes, [30, 12])).toBe(0)
  expect(boxAt(boxes, [63, 12])).toBe(0)
  expect(boxAt(boxes, [67, 12])).toBe(2)
  expect(boxAt(boxes, [30, 40])).toBeUndefined()
  expect(boxAt([undefined], [30, 40])).toBeUndefined()
  expect(boxAt([], [30, 40])).toBeUndefined()
})

it('one tap gets one answer, also when the phone tells about it twice or much later', () => {
  const taps = oneAnswer()
  expect(taps.isFirst(5)).toBe(false)
  taps.begin(100)
  expect(taps.isFirst(180)).toBe(true)
  expect(taps.isFirst(181)).toBe(false)
  // The same circle again closes it.
  taps.begin(900)
  expect(taps.isFirst(980)).toBe(true)
  // Another layer is chosen, and the circle gets smaller. No finger was on the map for that.
  taps.begin(2000)
  expect(taps.isFirst(9000)).toBe(false)
})

it('takes a finger that moves the map for no tap', () => {
  const taps = oneAnswer()
  // A double tap zooms in, and the circle that was chosen goes away. An iPhone then tells about an old tap.
  taps.begin(2000)
  taps.begin(2200)
  taps.moved()
  expect(taps.isFirst(2700)).toBe(false)
  taps.begin(3000)
  expect(taps.isFirst(3080)).toBe(true)
})
