import { GeoJSONSource, Layer, Marker } from '@maplibre/maplibre-react-native'
import type { Feature, FeatureCollection } from 'geojson'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { distanceKm } from '@web/data/parse'
import { together } from '@web/map/together'
import { placeAt, type DayStory, type RoutePoint } from '@web/stats/day'
import { Press } from '../ui/Press'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { BaseMap, type MapHandle, type Seen } from './BaseMap'
import { projector, type Covered, type Position } from './camera'

/** How far the map zooms in by itself, on a day and on a stop that is tapped. */
export const DAY_CLOSEST = 15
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
export function DayMap({ ref, story, minute, first, covered, still, fine = false }: {
  ref: React.RefObject<MapHandle | null>
  story: MapStory
  minute: number
  /** The place that was tapped last. Among stops that would cover each other, it is the one that stays in sight. */
  first?: Position
  covered: Covered
  still: boolean
  /** A trip has many more lines, so they are thinner. */
  fine?: boolean
}) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const { day, route, stops } = story
  const [seen, setSeen] = useState<Seen>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  // Places visited twice keep one number, that of the first visit.
  const places = useMemo(() => stops.filter((s, i) => stops.findIndex(other => other.spot.id === s.spot.id) === i), [stops])

  // The day is read again after any change, such as a new name. Only a different route moves the map.
  const extent = `${day}: ${route.length} places, ${covered.top}, ${covered.bottom}`
  const fitted = useRef<string>(undefined)
  const isReady = seen !== undefined
  useEffect(() => {
    if (!isReady || fitted.current === extent) return
    ref.current?.fit(route, { duration: fitted.current === undefined ? 0 : 350 })
    fitted.current = extent
  }, [ref, isReady, extent, route])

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
    return { ...together(footprints, places.length ? order : []), toLeft: footprints.map(f => f.toLeft) }
  }, [seen, places, widths, day, first, height, fontScale])

  const here = placeAt(route, minute)
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const
  return (
    <BaseMap ref={ref} places={route} closest={DAY_CLOSEST} covered={covered} still={still} onSeen={setSeen}>
      {/* Each layer names the one below it. Without that, Android mixes them up when the streets are switched on or off. */}
      <GeoJSONSource id="route" data={line(route)}>
        <Layer id="route-line" type="line" paint={{ 'line-color': theme.data.axis, 'line-width': fine ? 2 : 3 }} layout={round} />
      </GeoJSONSource>
      <GeoJSONSource id="walked" data={line(route.filter(p => p.minute <= minute))}>
        {/* A light edge keeps the route readable on top of colored streets. */}
        <Layer id="walked-edge" afterId="route-line" type="line" paint={{ 'line-color': '#ffffff', 'line-width': fine ? 5 : 8 }} layout={round} />
        <Layer id="walked-line" afterId="walked-edge" type="line" paint={{ 'line-color': theme.data.places, 'line-width': fine ? 2.5 : 5 }} layout={round} />
      </GeoJSONSource>
      <GeoJSONSource id="photos" data={points(route.filter(p => p.photo))}>
        <Layer id="photos-dot" afterId="walked-line" type="circle" paint={{ 'circle-color': theme.data.photos, 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }} />
      </GeoJSONSource>
      {here && <Marker id="now" lngLat={at(here)}><View style={[styles.now, { borderColor: theme.data.places }]} /></Marker>}
      {places.map((place, i) => {
        if (drawn && drawn.shownWith[i] !== i) return null
        const others = drawn?.more[i] ?? 0
        const toLeft = drawn?.toLeft[i] ?? false
        const shows = place.spot.named ? `${i + 1} ${place.spot.name}` : String(i + 1)
        const zoomIn = () => ref.current?.fit(places.filter((_, k) => drawn?.shownWith[k] === i), { duration: 600, closest: APART })
        return (
          <Marker key={keyOf(i)} id={keyOf(i)} lngLat={at(place)} anchor={toLeft ? 'right' : 'left'} offset={[toLeft ? DOT / 2 : -DOT / 2, 0]}>
            <Press
              disabled={!others}
              onPress={zoomIn}
              accessibilityRole={others ? 'button' : 'text'}
              // It starts with what is written on it, so Voice Control finds it by those words.
              accessibilityLabel={others ? `${shows} +${others}, zoom in on these ${others + 1} places` : shows}
              hitSlop={10}
              style={[styles.stop, toLeft && styles.toLeft]}
            >
              <View
                style={[styles.stop, toLeft && styles.toLeft]}
                onLayout={({ nativeEvent: { layout } }) => {
                  // With "+2" it is wider, and that is counted apart.
                  if (!others && Math.abs(layout.width - widthOf(i)) > 1) setWidths(now => ({ ...now, [keyOf(i)]: layout.width }))
                }}
              >
                <View style={[styles.dot, { backgroundColor: '#191919' }]}><Text look="note" bold maxFontSizeMultiplier={1.15} style={styles.number}>{i + 1}</Text></View>
                {place.spot.named && <Text look="note" bold numberOfLines={1} style={styles.name}>{place.spot.name}</Text>}
              </View>
              {others > 0 && <Text look="note" bold style={styles.name}>+{others}</Text>}
            </Press>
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
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  number: { color: '#ffffff', lineHeight: 16 },
  name: { color: '#191919', backgroundColor: '#ffffff', borderRadius: 8, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 1, maxWidth: 190 },
})
