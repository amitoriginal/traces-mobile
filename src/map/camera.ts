/** Where a map looks, worked out here and not by the map, so both systems show the same and tests can hold it to that. */
export interface Position { lat: number; lon: number }
export interface Size { width: number; height: number }
/** How much of the map is covered by what floats on it. */
export interface Covered { top: number; bottom: number }
export interface View { center: [lon: number, lat: number]; zoom: number; bearing: number; pitch: number }

/** The world is this wide at zoom 0, in points. */
const WORLD = 512
/** The map library looks at the ground from 1.5 heights of the map above it. */
const DISTANCE = 1.5
/** How far a map zooms. The library knows nothing farther than 0, where the world is a little wider than a phone. */
export const FARTHEST = 0
export const CLOSEST = 18
/** Free space around the places, when the map moves to show them. */
export const EDGE = 44

const RAD = Math.PI / 180
const xOf = (lon: number) => (lon + 180) / 360
const yOf = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * RAD) / 2)) / Math.PI) / 2
const latOf = (y: number) => (Math.atan(Math.exp((1 - 2 * y) * Math.PI)) * 2 - Math.PI / 2) / RAD

/** A share of the way around the world, from 0 to 1, however often it goes around. */
const around = (x: number) => x - Math.floor(x)

/**
 * From where to where these places reach, the shorter way around the world. So Tokyo and Los Angeles lie at the two sides of the Pacific, and
 * not at the two ends of the map.
 */
function reach(places: Position[]): [west: number, east: number] {
  const xs = places.map(p => around(xOf(p.lon))).sort((a, b) => a - b)
  // What stays out of the picture is the widest stretch without any of them. At first that is the one around the date line.
  let [first, widest] = [0, xs[0]! + 1 - xs.at(-1)!]
  for (let i = 1; i < xs.length; i++) if (xs[i]! - xs[i - 1]! > widest + 1e-9) [first, widest] = [i, xs[i]! - xs[i - 1]!]
  return [xs[first]!, xs[first]! + 1 - widest]
}

/**
 * A way on which each place follows the one before it, the shorter way around the world. Its longitudes can go beyond 180 degrees, and
 * the map draws them there. Otherwise a line across the Pacific would go once around the world.
 */
export function unrolled<T extends Position>(way: T[]): T[] {
  let last: number | undefined
  return way.map(place => {
    const turns = last === undefined ? 0 : Math.round((last - place.lon) / 360)
    last = place.lon + turns * 360
    return turns ? { ...place, lon: last } : place
  })
}
/** The same place with a longitude that everything else knows. */
export const rolled = <T extends Position>(place: T): T => (Math.abs(place.lon) > 180 ? { ...place, lon: around(xOf(place.lon)) * 360 - 180 } : place)

/** Looks straight down from afar and tilts while coming closer, so buildings stand up where they are drawn. */
export const tiltAt = (zoom: number) => Math.round(Math.min(1, Math.max(0, (zoom - 9.5) / 3.5)) * 55)

/** How far on the ground something lies from the middle, when it is seen so far below the middle of a tilted map. */
const groundBelow = (seen: number, pitch: number, height: number) => {
  const [tilt, away] = [pitch * RAD, DISTANCE * height]
  return (seen * away) / (away * Math.cos(tilt) + seen * Math.sin(tilt))
}

/** Puts a place into the middle of what is left free of the map. */
export function lookAt(place: Position, zoom: number, { size, covered, tilted }: { size: Size; covered: Covered; tilted: boolean }): View {
  const pitch = tilted ? tiltAt(zoom) : 0
  const below = groundBelow((covered.top - covered.bottom) / 2, pitch, size.height) / (WORLD * 2 ** zoom)
  return { center: [place.lon, latOf(yOf(place.lat) - below)], zoom, bearing: 0, pitch }
}

/** Shows all of these places in what is left free, but never closer than `closest`. */
export function lookAtAll(places: Position[], closest: number, { size, covered, tilted }: { size: Size; covered: Covered; tilted: boolean }): View | undefined {
  if (!places.length || !size.width || !size.height) return undefined
  const ys = places.map(p => yOf(p.lat))
  const [[west, east], north, south] = [reach(places), Math.min(...ys), Math.max(...ys)]
  const free = size.height - covered.top - covered.bottom
  // With little room left, a smaller margin is better than places that are not shown at all.
  const edge = Math.max(0, Math.min(EDGE, free / 4))
  const room = { width: Math.max(1, size.width - 2 * EDGE), height: Math.max(1, free - 2 * edge) }
  const fits = Math.min(Math.log2(room.width / (WORLD * Math.max(east - west, 1e-9))), Math.log2(room.height / (WORLD * Math.max(south - north, 1e-9))))
  const flat = Math.max(FARTHEST, Math.min(closest, fits))
  // A tilted view shows less at the bottom and at the sides, so it steps back a little.
  const zoom = Math.max(FARTHEST, flat - (tilted ? (tiltAt(flat) / 55) * 0.45 : 0))
  return lookAt({ lon: around((west + east) / 2) * 360 - 180, lat: latOf((north + south) / 2) }, zoom, { size, covered, tilted })
}

/** The part of the world that a map shows, in degrees. Tilted, it shows more at the top, and that much too much does no harm. */
export function shownBy({ center, zoom, pitch }: View, { width, height }: Size) {
  const scale = WORLD * 2 ** zoom
  const far = 1 + pitch / 40
  const [wide, tall] = [((width / 2) * far * 360) / scale, height / 2 / scale]
  return { west: center[0] - wide, east: center[0] + wide, north: latOf(yOf(center[1]) - tall * far), south: latOf(yOf(center[1]) + tall) }
}

/** Where places are on the screen, as the map draws them. */
export function projector({ center, zoom, bearing, pitch }: View, { width, height }: Size) {
  const scale = WORLD * 2 ** zoom
  const [middleX, middleY] = [xOf(center[0]), yOf(center[1]) * scale]
  const [turn, tilt, away] = [-bearing * RAD, pitch * RAD, DISTANCE * height]
  return ({ lat, lon }: Position) => {
    // The shorter way around, as the map does it for what stands on it.
    const across = xOf(lon) - middleX
    const [east, south] = [(across - Math.round(across)) * scale, yOf(lat) * scale - middleY]
    const [x, y] = [east * Math.cos(turn) - south * Math.sin(turn), east * Math.sin(turn) + south * Math.cos(turn)]
    // What lies farther up is farther away, so it is drawn smaller and closer together.
    const nearer = away / (away - y * Math.sin(tilt))
    return { x: width / 2 + x * nearer, y: height / 2 + y * Math.cos(tilt) * nearer }
  }
}
