/** Half of what a finger needs, in points. */
const REACH = 22

/**
 * Which circle someone meant who tapped the map at a point. The later ones lie on top. A finger is less exact than the smallest
 * circles, so right next to one counts, too, unless it is on another one.
 */
export function circleAt(circles: { x: number; y: number; radius: number }[], [x, y]: readonly [x: number, y: number]): number | undefined {
  const away = circles.map(c => Math.hypot(c.x - x, c.y - y))
  const on = circles.findLastIndex((c, i) => away[i]! <= c.radius)
  if (on >= 0) return on
  const nearest = away.indexOf(Math.min(...away))
  return away[nearest]! <= REACH ? nearest : undefined
}

/** Which box is nearest to the finger, if it is on one or close to it. */
export function boxAt(boxes: ({ left: number; right: number; top: number; bottom: number } | undefined)[], [x, y]: readonly [x: number, y: number]): number | undefined {
  const away = boxes.map(b => (b ? Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0)) : Infinity))
  const nearest = away.indexOf(Math.min(...away))
  return away[nearest]! <= REACH / 2 ? nearest : undefined
}

/** How long after a finger came down the map can still tell about it, in milliseconds. */
const PATIENCE = 1000

/**
 * One answer for one tap. An iPhone can tell about the same one twice, once for the circle and once for the map below it, so the second
 * would undo the first. It even tells the map about an old tap again, when a circle that was tapped changes its size.
 */
export function oneAnswer() {
  let began = -Infinity
  let answered = -Infinity
  return {
    begin: (now: number) => { began = now },
    /** The map moves now. So the finger did that, and what the map still tells about it is no tap. */
    moved: () => { answered = Math.max(answered, began) },
    /** Whether this is the first that is heard of the last tap. */
    isFirst: (now: number) => {
      if (answered >= began || now - began > PATIENCE) return false
      answered = now
      return true
    },
  }
}
