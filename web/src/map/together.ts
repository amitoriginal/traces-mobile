import type { Box } from './names'

/** A marker on the screen, in pixels: its left edge and its middle, and its size. */
export interface Footprint {
  x: number
  y: number
  width: number
  height: number
  /** How much wider it gets with "+2", and with "+12". */
  wider: [number, number]
  /** Its name stands on the left of its number, so "+2" makes it wider on that side. */
  toLeft?: boolean
}

/** Room kept free around each marker, so two never quite touch. */
const MARGIN = 4

const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * Which marker each one is shown with, so that none covers another. When two meet, the one earlier in the order stays
 * and says how many more are there. That makes it wider, so this repeats until nothing covers anything.
 */
export function together(markers: Footprint[], order = markers.map((_, i) => i)) {
  const shownWith = markers.map((_, i) => i)
  const more = markers.map(() => 0)
  const box = (i: number): Box => {
    const { x, y, width, height, wider, toLeft } = markers[i]!
    const others = more[i]!
    const extra = others === 0 ? 0 : wider[others < 10 ? 0 : 1]
    return { left: x - (toLeft ? extra : 0) - MARGIN, right: x + width + (toLeft ? 0 : extra) + MARGIN, top: y - height / 2 - MARGIN, bottom: y + height / 2 + MARGIN }
  }
  const firstMeeting = (): [stays: number, joins: number] | undefined => {
    const shown = order.filter(i => shownWith[i] === i)
    for (const [n, i] of shown.entries()) for (const j of shown.slice(n + 1)) if (meet(box(i), box(j))) return [i, j]
    return undefined
  }
  for (let pair = firstMeeting(); pair; pair = firstMeeting()) {
    const [stays, joins] = pair
    shownWith.forEach((lead, k) => {
      if (lead === joins) shownWith[k] = stays
    })
    more[stays]! += more[joins]! + 1
    more[joins] = 0
  }
  return { shownWith, more }
}
