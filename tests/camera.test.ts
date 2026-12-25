import { describe, expect, it } from 'vitest'
import { EDGE, lookAt, lookAtAll, projector, tiltAt, type Position } from '../src/map/camera'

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
