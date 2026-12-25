import { Marker } from '@maplibre/maplibre-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import { placeNames, type Box } from '@web/map/names'
import type { Bubble, MapWindow } from '@web/stats/mapData'
import { Text } from '../ui/Text'
import { BaseMap, type MapHandle, type Seen } from './BaseMap'
import { projector, type Covered, type Position } from './camera'
import { Reachable } from './Reachable'
import { circleAt } from './touch'

/** From this zoom on, a city no longer fits on the screen, so single places are more useful than whole areas. */
const CLOSE_ZOOM = 8.5
/** How far the map zooms in on a single area. */
export const AREA_CLOSEST = 11
const [SMALLEST, LARGEST] = [18, 64]
/** Between a name and the edge of the screen. */
const MARGIN = 6
/** Where the street map writes the names of cities itself, only the person's own names are added. */
const MOST_NAMES = 8

const at = (p: Position): [number, number] => [p.lon, p.lat]
/** The part of the world on screen. Tilted, the map shows more at the top, and that much too much does no harm. */
const windowOf = ({ view, size }: Seen): MapWindow => {
  const perPoint = 360 / (512 * 2 ** view.zoom)
  const [wide, tall] = [(size.width / 2) * perPoint, (size.height / 2) * perPoint * Math.cos((view.center[1] * Math.PI) / 180)]
  const far = 1 + view.pitch / 40
  return { close: view.zoom >= CLOSE_ZOOM, west: view.center[0] - wide * far, east: view.center[0] + wide * far, south: view.center[1] - tall, north: view.center[1] + tall * far }
}

/** Circles whose area shows the value, so twice the value looks twice as large. */
export function DataMap({ ref, bubbles, areas, color, chosen, closest = AREA_CLOSEST, covered, still = false, onChoose, onMove }: {
  ref: React.RefObject<MapHandle | null>
  bubbles: Bubble[]
  /** All areas of the chosen period. The map moves to show them when they change. */
  areas: (Position & { id: string })[]
  color: string
  chosen?: string
  closest?: number
  covered: Covered
  still?: boolean
  onChoose: (bubble: Bubble | undefined) => void
  onMove?: (window: MapWindow) => void
}) {
  const { fontScale } = useWindowDimensions()
  const [seen, setSeen] = useState<Seen>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  const nameHeight = 19 * fontScale

  const extent = areas.map(a => a.id).sort().join()
  const fitted = useRef<string>(undefined)
  const isReady = seen !== undefined
  useEffect(() => {
    if (!isReady || !areas.length || fitted.current === extent) return
    ref.current?.fit(areas, { duration: fitted.current === undefined ? 0 : 400, closest })
    fitted.current = extent
  }, [ref, isReady, areas, extent, closest])

  // The panel grows with the details of a place, and must not cover the circle they belong to.
  const place = bubbles.find(b => b.id === chosen)
  const revealed = useRef<string>(undefined)
  useEffect(() => {
    if (!chosen) revealed.current = undefined
    if (!isReady || !place || revealed.current === `${chosen} ${covered.bottom}`) return
    revealed.current = `${chosen} ${covered.bottom}`
    ref.current?.reveal(place)
  }, [ref, isReady, place, chosen, covered.bottom])

  const most = Math.max(...bubbles.map(b => b.value), 1)
  const sizeOf = (b: Bubble) => Math.max(SMALLEST, LARGEST * Math.sqrt(b.value / most))
  const press = (point: [number, number]) => {
    if (!seen) return
    const project = projector(seen.view, seen.size)
    onChoose(bubbles[circleAt(bubbles.map(b => ({ ...project(b), radius: sizeOf(b) / 2 })), point) ?? -1])
  }
  return (
    <BaseMap
      ref={ref}
      places={areas}
      closest={closest}
      covered={covered}
      still={still}
      onPress={press}
      onSeen={now => {
        setSeen(now)
        onMove?.(windowOf(now))
      }}
      over={<Reachable seen={seen} spots={bubbles.map(b => ({ id: b.id, lat: b.lat, lon: b.lon, label: `${b.name}: ${b.shown}`, size: sizeOf(b), selected: b.id === chosen, onPress: () => onChoose(b) }))} />}
    >
      {({ streets }) => (
        <Circles
          {...{ bubbles, color, chosen, covered, seen, widths, nameHeight, sizeOf, press, onChoose }}
          named={bubbles.filter((b, i) => b.ownName || b.id === chosen || (i < MOST_NAMES && b.kind === 'area' && !streets))}
          onWidth={(id, width) => setWidths(now => (now[id] === width ? now : { ...now, [id]: width }))}
        />
      )}
    </BaseMap>
  )
}

function Circles({ bubbles, named, color, chosen, covered, seen, widths, nameHeight, sizeOf, press, onChoose, onWidth }: {
  bubbles: Bubble[]
  named: Bubble[]
  color: string
  chosen?: string
  covered: Covered
  seen?: Seen
  widths: Record<string, number>
  nameHeight: number
  sizeOf: (bubble: Bubble) => number
  press: (point: [number, number]) => void
  onChoose: (bubble: Bubble) => void
  onWidth: (id: string, width: number) => void
}) {
  const places = useMemo(() => {
    if (!seen) return new Map<string, { x: number; y: number }>()
    const project = projector(seen.view, seen.size)
    const circles = new Map(bubbles.map(b => [b.id, { ...project(b), radius: sizeOf(b) / 2 }]))
    const room: Box = { left: MARGIN, right: seen.size.width - MARGIN, top: covered.top, bottom: seen.size.height - covered.bottom }
    // The chosen place keeps its name in any case, and then the largest ones.
    const order = [...named].sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen))
    const found = placeNames(order.map(b => ({ circle: circles.get(b.id)!, width: widths[b.id] ?? 80, height: nameHeight, wanted: b.ownName || b.id === chosen })), [...circles.values()], room)
    return new Map(order.flatMap((b, i) => (found[i] ? [[b.id, found[i]] as const] : [])))
  }, [seen, bubbles, named, chosen, covered, widths, nameHeight, sizeOf])

  return (
    <>
      {/* The largest first, so small circles lie on top and can always be tapped. */}
      {bubbles.map((b, i) => {
        const size = sizeOf(b)
        const isChosen = b.id === chosen
        return (
          <Marker
            key={b.id}
            id={`circle ${b.id}`}
            lngLat={at(b)}
            // From its corner and not from its middle, because Android would leave it where it was when it grows.
            anchor="top-left"
            offset={[-size / 2, -size / 2]}
            style={{ zIndex: i }}
            // The iPhone knows which one was tapped. Android takes the first one that it finds there, which can lie below another.
            onPress={({ nativeEvent: { point } }) => (Platform.OS === 'ios' ? onChoose(b) : press([point[0], point[1]]))}
          >
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`${b.name}: ${b.shown}`}
              accessibilityState={{ selected: isChosen }}
              onAccessibilityTap={() => onChoose(b)}
              style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}d9` }, isChosen && styles.chosen]}
            />
          </Marker>
        )
      })}
      {named.map((b, i) => {
        const place = places.get(b.id)
        const width = widths[b.id]
        return (
          <Marker key={`name ${b.id}`} id={`name ${b.id}`} lngLat={at(b)} anchor="top-left" offset={place ? [Math.round(place.x), Math.round(place.y)] : [0, 0]} style={{ zIndex: bubbles.length + i }}>
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ opacity: place && width ? 1 : 0 }} onLayout={({ nativeEvent: { layout } }) => onWidth(b.id, Math.round(layout.width))}>
              <Text look="note" bold numberOfLines={1} style={styles.name}>{b.name}</Text>
            </View>
          </Marker>
        )
      })}
    </>
  )
}

const styles = StyleSheet.create({
  circle: { borderWidth: 2, borderColor: '#ffffff' },
  chosen: { borderWidth: 4, borderColor: '#191919' },
  // The street map is light also in the dark, and so is what stands directly on it.
  name: { color: '#191919', backgroundColor: 'rgba(255, 255, 255, 0.88)', borderRadius: 7, overflow: 'hidden', paddingHorizontal: 5, maxWidth: 200 },
})
