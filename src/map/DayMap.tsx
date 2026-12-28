import { GeoJSONSource, Layer, Marker } from '@maplibre/maplibre-react-native'
import type { Feature, FeatureCollection } from 'geojson'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { distanceKm } from '@web/data/parse'
import { together } from '@web/map/together'
import { placeAt, type DayStory, type RoutePoint, type Stop } from '@web/stats/day'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { BaseMap, type MapHandle, type Seen } from './BaseMap'
import { projector, rolled, unrolled, type Covered, type Position } from './camera'
import { Reachable } from './Reachable'
import { boxAt } from './touch'
import { useTaps } from './useTaps'

/** How far the map zooms in by itself, on a day and on a stop that is tapped. */
const CLOSEST = 15
/** How close a tap on stops shown as one may zoom: as close as the map goes, so even stops a few steps apart come apart. */
const APART = 18
/** The size of a number, and what it needs around it before the next one is too close. */
const DOT = 24
/** Between a name and the edge of the map. */
const MARGIN = 6

const at = (p: Position): [number, number] => [p.lon, p.lat]
const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
const line = (route: RoutePoint[]) => collection(route.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.map(at) } }] : [])
const points = (route: RoutePoint[]) => collection(route.map((p): Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: at(p) } })))

/** What the map needs of a day, or of a whole trip, whose days run on in one line of time. */
export type MapStory = Pick<DayStory, 'day' | 'route' | 'stops'>

/** The saves of a day or a trip in order. The line joins them; it is not the exact way that was taken. */
export function DayMap({ story, minute, focus, open, onStop, covered, still, fine = false }: {
  story: MapStory
  minute: number
  /** The map flies there, once for each one that is handed over. */
  focus?: Position
  /** The place whose number is open below the map. */
  open?: string
  /** A tap on the number of a place. */
  onStop: (stop: Stop) => void
  covered: Covered
  still: boolean
  /** A trip has many more lines, so they are thinner. */
  fine?: boolean
}) {
  const map = useRef<MapHandle>(null)
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const taps = useTaps()
  const { day, route, stops } = story
  const [seen, setSeen] = useState<Seen>()
  /** The last view in which the map stood still. */
  const [settled, setSettled] = useState<Seen>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  /** As it is drawn, across the Pacific and not once around the world. */
  const way = useMemo(() => unrolled(route), [route])
  // Places visited twice keep one number, that of the first visit.
  const places = useMemo(() => stops.filter((s, i) => stops.findIndex(other => other.spot.id === s.spot.id) === i), [stops])

  const opened = places.find(p => p.spot.id === open)
  /** The place that was tapped last. Among those that would cover each other, it is the one that stays in sight. */
  const first = opened ?? focus

  // The day is read again after any change, such as a new name. Only a different route moves the map, or a panel below it that has
  // grown or shrunk. Every number stays in sight then, or at least the open one once someone looks at a part of the map.
  const extent = `${day}: ${route.length} places`
  const room = `${covered.top} ${covered.bottom} ${open}`
  const fitted = useRef<{ extent: string; room: string }>(undefined)
  const moved = useRef(false)
  const isReady = seen !== undefined
  useEffect(() => {
    if (!isReady) return
    const before = fitted.current
    fitted.current = { extent, room }
    if (before?.extent !== extent) moved.current = false
    else if (before.room === room) return
    if (!moved.current) map.current?.fit(route, { duration: before ? 300 : 0 })
    else if (opened) map.current?.reveal(opened)
  }, [isReady, extent, room, route, opened])

  const visited = useRef<Position>(undefined)
  useEffect(() => {
    if (!isReady || !focus || visited.current === focus) return
    visited.current = focus
    moved.current = true
    map.current?.flyTo(focus, CLOSEST + 0.5)
  }, [isReady, focus])

  const height = Math.max(DOT, 20 * fontScale + 6)
  const keyOf = (i: number) => `${day} ${i} ${places[i]!.spot.id}`
  const widthOf = (i: number) => widths[keyOf(i)] ?? DOT
  const drawn = useMemo(() => {
    if (!seen) return undefined
    const project = projector(seen.view, seen.size)
    const footprints = places.map((place, i) => {
      const { x, y } = project(place)
      const width = widths[`${day} ${i} ${place.spot.id}`] ?? DOT
      // A name that would run out of the picture on the right stands on the left of its number, if there is room.
      const toLeft = x - DOT / 2 + width > seen.size.width - MARGIN && x + DOT / 2 - width >= MARGIN
      return { x: toLeft ? x + DOT / 2 - width : x - DOT / 2, y, width, height, wider: [26 * fontScale, 34 * fontScale] as [number, number], toLeft }
    })
    const away = (i: number) => (first ? distanceKm(places[i]!.lat, places[i]!.lon, first.lat, first.lon) : i)
    const nearest = places.reduce((best, _, i) => (away(i) < away(best) ? i : best), 0)
    const order = [nearest, ...places.map((_, i) => i).filter(i => i !== nearest)]
    return { ...together(footprints, places.length ? order : []), boxes: footprints }
  }, [seen, places, widths, day, first, height, fontScale])

  /** Places that would cover each other are one, with how many more it stands for. */
  const signs = places.flatMap((place, i) => {
    if (drawn && drawn.shownWith[i] !== i) return []
    const others = drawn?.more[i] ?? 0
    const shows = place.spot.named ? `${i + 1} ${place.spot.name}` : String(i + 1)
    // Several places in one spot come apart when the map comes closer. As close as it goes, the first of them opens.
    const comesApart = others > 0 && seen !== undefined && seen.view.zoom < APART - 0.01
    return [{
      i, place, others, isOpen: !others && place === opened,
      // It starts with what is written on it, so it is found by those words.
      label: others ? `${shows} +${others}, zoom in on these ${others + 1} places` : `${i + 1} ${place.spot.name}`,
      onPress: () => {
        if (!comesApart) return onStop(place)
        moved.current = true
        map.current?.fit(places.filter((_, k) => drawn?.shownWith[k] === i), { duration: 600, closest: APART })
      },
    }]
  })
  /** A finger that hits none of them, but comes close to one. */
  const press = (point: [number, number]) => {
    const hit = boxAt(signs.map(({ i, others }) => {
      const box = drawn?.boxes[i]
      if (!box) return undefined
      const extra = others === 0 ? 0 : box.wider[others < 10 ? 0 : 1]
      return { left: box.x - (box.toLeft ? extra : 0), right: box.x + box.width + (box.toLeft ? 0 : extra), top: box.y - box.height / 2, bottom: box.y + box.height / 2 }
    }), point)
    if (hit !== undefined) signs[hit]!.onPress()
  }
  const now = placeAt(way, minute)
  const here = now && rolled(now)
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const
  return (
    <BaseMap
      ref={map}
      places={route}
      closest={CLOSEST}
      covered={covered}
      still={still}
      onTouch={taps.begin}
      onMoves={taps.moved}
      onPress={point => { if (taps.isFirst()) press(point) }}
      onSeen={(view, byHand, isOver) => {
        setSeen(view)
        if (isOver || !settled) setSettled(view)
        if (byHand) moved.current = true
      }}
      over={<Reachable seen={settled} spots={signs.map(s => ({ id: keyOf(s.i), lat: s.place.lat, lon: s.place.lon, label: s.label, selected: s.isOpen, onPress: s.onPress }))} />}
    >
      {/* Each layer names the one below it. Without that, Android mixes them up when the streets are switched on or off. */}
      <GeoJSONSource id="route" data={line(way)}>
        <Layer id="route-line" type="line" paint={{ 'line-color': theme.data.axis, 'line-width': fine ? 2 : 3 }} layout={round} />
      </GeoJSONSource>
      <GeoJSONSource id="walked" data={line(way.filter(p => p.minute <= minute))}>
        {/* A light edge keeps the route readable on top of colored streets. */}
        <Layer id="walked-edge" afterId="route-line" type="line" paint={{ 'line-color': '#ffffff', 'line-width': fine ? 5 : 8 }} layout={round} />
        <Layer id="walked-line" afterId="walked-edge" type="line" paint={{ 'line-color': theme.data.places, 'line-width': fine ? 2.5 : 5 }} layout={round} />
      </GeoJSONSource>
      <GeoJSONSource id="photos" data={points(way.filter(p => p.photo))}>
        <Layer id="photos-dot" afterId="walked-line" type="circle" paint={{ 'circle-color': theme.data.photos, 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }} />
      </GeoJSONSource>
      {here && <Marker id="now" lngLat={at(here)} style={{ zIndex: 0 }}><View style={[styles.now, { borderColor: theme.data.places }]} /></Marker>}
      {signs.map(({ i, place, others, isOpen, onPress }) => {
        const toLeft = drawn?.boxes[i]?.toLeft ?? false
        return (
          <Marker key={keyOf(i)} id={keyOf(i)} lngLat={at(place)} anchor={toLeft ? 'right' : 'left'} offset={[toLeft ? DOT / 2 : -DOT / 2, 0]} style={{ zIndex: i + 1 }} onPress={() => { if (taps.isFirst() || !isOpen) onPress() }}>
            <View style={[styles.stop, toLeft && styles.toLeft]}>
              <View
                style={[styles.stop, toLeft && styles.toLeft]}
                onLayout={({ nativeEvent: { layout } }) => {
                  // With "+2" it is wider, and that is counted apart.
                  if (!others && Math.abs(layout.width - widthOf(i)) > 1) setWidths(now => ({ ...now, [keyOf(i)]: layout.width }))
                }}
              >
                <View style={styles.dot}>{isOpen && <View style={styles.ring} />}<Text look="note" bold maxFontSizeMultiplier={1.15} style={styles.number}>{i + 1}</Text></View>
                {place.spot.named && <Text look="note" bold numberOfLines={1} style={styles.name}>{place.spot.name}</Text>}
              </View>
              {others > 0 && <Text look="note" bold style={styles.name}>+{others}</Text>}
            </View>
          </Marker>
        )
      })}
    </BaseMap>
  )
}

const styles = StyleSheet.create({
  // The street map is light also in the dark, and so is what stands directly on it.
  now: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, backgroundColor: 'rgba(255, 255, 255, 0.45)' },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  toLeft: { flexDirection: 'row-reverse' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: '#ffffff', backgroundColor: '#191919', alignItems: 'center', justifyContent: 'center' },
  /** Around the number whose place is open. */
  ring: { position: 'absolute', width: DOT + 6, height: DOT + 6, borderRadius: DOT / 2 + 3, borderWidth: 3, borderColor: '#191919' },
  number: { color: '#ffffff', lineHeight: 16 },
  name: { color: '#191919', backgroundColor: '#ffffff', borderRadius: 8, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 1, maxWidth: 190 },
})
