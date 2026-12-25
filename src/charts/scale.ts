import type { Bucket } from '@web/stats/daily'

/** The highest line of an axis and the step between two of them, in round numbers of the unit. At most four steps. */
export function axisFor(buckets: Bucket[], unit: number) {
  // The average of the first days reaches back before them, so it can lie above every bar.
  const top = Math.max(...buckets.flatMap(b => [b.value ?? 0, b.average ?? 0]), unit)
  const step = [1, 2, 5, 10, 20].map(m => m * unit).find(s => top / s <= 4) ?? unit * 50
  return { step, top: Math.ceil(top / step) * step }
}

/** A line through the known values. Where one is missing, it breaks off and starts again. */
export function pathThrough(points: ({ x: number; y: number } | undefined)[]) {
  let isDrawing = false
  return points.map(p => {
    if (!p) { isDrawing = false; return '' }
    const step = `${isDrawing ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    isDrawing = true
    return step
  }).join('')
}
