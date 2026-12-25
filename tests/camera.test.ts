import { describe, expect, it } from 'vitest'
import { EDGE, lookAt, lookAtAll, projector, rolled, shownBy, tiltAt, unrolled, type Position } from '../src/map/camera'

const size = { width: 402, height: 640 }
const LISBON = { lat: 38.7223, lon: -9.1393 }
const PORTO = { lat: 41.1496, lon: -8.611 }
const PARIS = { lat: 48.8566, lon: 2.3522 }

describe('where a map looks', () => {
  for (const tilted of [false, true]) {
    for (const covered of [{ top: 0, bottom: 0 }, { top: 130, bottom: 210 }]) {
      const name = `${tilted ? 'tilted' : 'flat'}, with ${covered.top + covered.bottom} points covered`
      it(`puts a place into the middle of the free part, ${name}`, () => {
        const seen = projector(lookAt(LISBON, 14, { size, covered, tilted }), size)(LISBON)
        expect(seen.x).toBeCloseTo(201, 6)
        expect(seen.y).toBeCloseTo((covered.top + size.height - covered.bottom) / 2, 6)
      })
      it(`shows all places between the controls, ${name}`, () => {
        const sets: Position[][] = [[LISBON, PORTO], [LISBON, PORTO, PARIS], [LISBON, { lat: 38.7405, lon: -9.153 }], [LISBON]]
        for (const places of sets) {
          const project = projector(lookAtAll(places, 15, { size, covered, tilted })!, size)
          for (const { x, y } of places.map(project)) {
            expect(x).toBeGreaterThan(EDGE / 2)
            expect(x).toBeLessThan(size.width - EDGE / 2)
            expect(y).toBeGreaterThan(covered.top)
            expect(y).toBeLessThan(size.height - covered.bottom)
          }
        }
      })
    }
  }

  it('never comes closer than it may, and tilts only near the ground', () => {
    expect(lookAtAll([LISBON], 15, { size, covered: { top: 0, bottom: 0 }, tilted: false })!.zoom).toBe(15)
    expect([5, 9.5, 11.25, 13, 18].map(tiltAt)).toEqual([0, 0, 28, 55, 55])
  })

  it('says nothing without places, or before the map has a size', () => {
    expect(lookAtAll([], 15, { size, covered: { top: 0, bottom: 0 }, tilted: false })).toBeUndefined()
    expect(lookAtAll([LISBON], 15, { size: { width: 0, height: 0 }, covered: { top: 0, bottom: 0 }, tilted: false })).toBeUndefined()
  })

  it('turns with the map', () => {
    const north = projector({ center: [LISBON.lon, LISBON.lat], zoom: 10, bearing: 0, pitch: 0 }, size)(PORTO)
    const east = projector({ center: [LISBON.lon, LISBON.lat], zoom: 10, bearing: 90, pitch: 0 }, size)(PORTO)
    // What was above the middle is at its left once the map looks to the east.
    expect(north.y).toBeLessThan(size.height / 2)
    expect(east.x).toBeLessThan(size.width / 2)
    expect(size.width / 2 - east.x).toBeCloseTo(size.height / 2 - north.y, 6)
  })
})

describe('around the world', () => {
  const [TOKYO, LOS_ANGELES, SAN_FRANCISCO, SYDNEY, AUCKLAND, HONOLULU] = [[35.68, 139.69], [34.05, -118.24], [37.77, -122.42], [-33.87, 151.21], [-36.85, 174.76], [21.31, -157.86]].map(([lat, lon]) => ({ lat, lon })) as [Position, Position, Position, Position, Position, Position]

  it('shows places at both sides of the Pacific, also on a narrow phone', () => {
    for (const places of [[TOKYO, LOS_ANGELES], [SAN_FRANCISCO, SYDNEY], [AUCKLAND, HONOLULU], [TOKYO, HONOLULU, LOS_ANGELES]]) {
      for (const narrow of [{ width: 360, height: 640 }, size]) {
        const view = lookAtAll(places, 15, { size: narrow, covered: { top: 130, bottom: 160 }, tilted: false })!
        expect(Math.abs(view.center[0])).toBeLessThanOrEqual(180)
        for (const { x, y } of places.map(projector(view, narrow))) {
          expect(x).toBeGreaterThan(20)
          expect(x).toBeLessThan(narrow.width - 20)
          expect(y).toBeGreaterThan(130)
          expect(y).toBeLessThan(narrow.height - 160)
        }
      }
    }
  })

  it('still puts Europe between America and Asia', () => {
    const view = lookAtAll([LOS_ANGELES, LISBON, { lat: 28.6, lon: 77.2 }], 15, { size, covered: { top: 0, bottom: 0 }, tilted: false })!
    expect(view.center[0]).toBeCloseTo((LOS_ANGELES.lon + 77.2) / 2, 6)
  })

  it('knows where a place just behind the date line stands', () => {
    const { x } = projector({ center: [179, 0], zoom: 5, bearing: 0, pitch: 0 }, size)({ lat: 0, lon: -179 })
    expect(x).toBeCloseTo(size.width / 2 + (2 / 360) * 512 * 2 ** 5, 6)
  })

  it('draws a way across the Pacific and not once around the world, and back again', () => {
    const way = [TOKYO, HONOLULU, LOS_ANGELES, HONOLULU, TOKYO]
    expect(unrolled(way).map(p => Math.round(p.lon))).toEqual([140, 202, 242, 202, 140])
    expect(unrolled(way).map(rolled).map(p => p.lon.toFixed(2))).toEqual(way.map(p => p.lon.toFixed(2)))
    expect(unrolled([LISBON, PORTO])).toEqual([LISBON, PORTO])
  })

  it('knows how far north and south a map reaches, also from afar', () => {
    const view = { center: [10, 50] as [number, number], zoom: 3, bearing: 0, pitch: 0 }
    const { north, south, west, east } = shownBy(view, size)
    const project = projector(view, size)
    expect(project({ lat: north, lon: west })).toEqual({ x: expect.closeTo(0, 6), y: expect.closeTo(0, 6) })
    expect(project({ lat: south, lon: east })).toEqual({ x: expect.closeTo(size.width, 6), y: expect.closeTo(size.height, 6) })
    // Counted as if a degree were as high everywhere, it would end at 32 degrees, and what lies south of that would be missing.
    expect(south).toBeLessThan(29)
  })
})
