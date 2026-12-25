/** In pixels on the screen, like everything here. */
export interface Circle { x: number; y: number; radius: number }
export interface Named {
  circle: Circle
  width: number
  height: number
  /** Shown even if it hides another circle, because the person chose the name or the place. */
  wanted?: boolean
}
export interface Box { left: number; right: number; top: number; bottom: number }

/** Space between a circle and its name, and between two names. */
const GAP = 2

const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
const around = ({ x, y, radius }: Circle): Box => ({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius })

/**
 * Finds a place for every name, the most important one first, and returns its upper left corner from the middle of its circle.
 * A name stands below its circle, or above, right or left if less of it is covered there: by other circles, by something that
 * floats on the map, or by the edge of the free room. It never covers another name, or most of another circle. Without room on
 * any side there is no place, and the name waits until the map is closer.
 */
export function placeNames(names: Named[], circles: Circle[], room: Box, floating: Box[] = []): ({ x: number; y: number } | undefined)[] {
  const taken: Box[] = []
  return names.map(({ circle, width, height, wanted }) => {
    const { x, y, radius } = circle
    // At the edge of the screen a name moves sideways, but never away from its circle.
    const most = Math.max(0, width / 2 - radius)
    const past = Math.max(0, room.left - (x - width / 2)) || Math.min(0, room.right - (x + width / 2))
    const middle = x - width / 2 + Math.min(most, Math.max(-most, past))
    const away = radius + GAP
    let best: { box: Box; covered: number } | undefined
    for (const [left, top] of [[middle, y + away], [middle, y - away - height], [x + away, y - height / 2], [x - away - width, y - height / 2]] as const) {
      const box = { left, right: left + width, top, bottom: top + height }
      if (taken.some(t => shared(t, { left: left - GAP, right: box.right + GAP, top: top - GAP, bottom: box.bottom + GAP }))) continue
      const hits = circles.map(c => (c === circle ? 0 : shared(box, around(c))))
      if (!wanted && hits.some((area, i) => area > 2 * circles[i]!.radius ** 2)) continue
      const covered = [...hits, ...floating.map(f => shared(box, f))].reduce((sum, area) => sum + area, width * height - shared(box, room))
      // One pixel of tolerance, so rounding does not decide between two free sides.
      if (!best || covered < best.covered - 1) best = { box, covered }
    }
    if (!best) return undefined
    taken.push(best.box)
    return { x: best.box.left - x, y: best.box.top - y }
  })
}
