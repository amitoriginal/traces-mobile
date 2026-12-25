import { useIsFocused, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { formatDay } from '@web/data/dates'
import { nameArea, nameSpot } from '@web/data/db'
import { kindBeside } from '@web/data/entries'
import type { DayKey } from '@web/data/types'
import type { Range } from '@web/stats/daily'
import { daysAt, yearsOf, type PlaceRef } from '@web/stats/diary'
import { inSight, lastVisit, mapBubbles, MOST_CIRCLES, type Bubble, type Layer, type MapWindow } from '@web/stats/mapData'
import { counted, formatCount } from '@web/ui/format'
import type { MapHandle } from '../map/BaseMap'
import type { Position } from '../map/camera'
import { AREA_CLOSEST, DataMap } from '../map/DataMap'
import { MapButton, StreetsQuestion, TiltButton } from '../map/MapParts'
import { inPeriod } from '../period'
import { rangeOf, rangeOptions } from '../periods'
import { makeStore, useStore } from '../store'
import { useTraces } from '../traces'
import { Choice } from '../ui/Choice'
import { NameForm } from '../ui/forms'
import { Glass } from '../ui/Glass'
import { GlassMenu } from '../ui/GlassMenu'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Page'
import { Button, Card, Lines, SmallButton } from '../ui/parts'
import { Press } from '../ui/Press'
import { Stage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { TOUCH, useTheme, type Theme } from '../ui/theme'
import { useOpen } from '../ui/useOpen'
import { UnnamedCard } from './NamePlaces'

const MOST_ROWS = 40
const LAYERS: Record<Layer, { name: string; title: string; color: (theme: Theme) => string; note: string; empty: string }> = {
  time: { name: 'Time', title: 'Where you spent your days', color: t => t.data.places, note: 'Days with a save or a photo there.', empty: 'No places in this period.' },
  steps: { name: 'Steps', title: 'Where you walk most', color: t => t.data.steps, note: 'The middle value for days spent mostly there. Steps are known per day, so this always shows whole areas.', empty: 'No days with both steps and places in this period.' },
  screen: { name: 'Screen', title: 'Where you use your phone', color: t => t.data.screen, note: 'The average for days you were there.', empty: 'No screen time with places in this period.' },
  photos: { name: 'Photos', title: 'Where you took photos', color: t => t.data.photos, note: 'Photos that have a location.', empty: 'No photo locations in this period.' },
}
const LAYER_NAMES = Object.fromEntries(Object.entries(LAYERS).map(([key, { name }]) => [key, name])) as Record<Layer, string>

const fullDay = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short', year: 'numeric' })
/** What a row adds to the name and the number. Many places without a name are called the same, so they say when it was. */
const rowNote = (b: Bubble, range: Range) => [b.few && `${counted(b.days, 'day')}, too few to rely on`, b.kind === 'spot' && !b.named && lastVisit(b, range)].filter(Boolean).join('. ')

/** What the Map shows, for the tab and for the page with the same as a list. A map is about where someone has ever been, so it begins with all time. */
interface MapView { layer: Layer; range: Range; pick?: PlaceRef; seen?: MapWindow; focus?: Position }
const mapView = makeStore<MapView>({ layer: 'time', range: 'all' })

function useShown() {
  const { model: whole } = useTraces()
  const view = useStore(mapView)
  const { layer, seen } = view
  // A year is only there as long as its days are. After everything was deleted, the map would stay empty.
  const range = rangeOptions(yearsOf(whole.daysWithData)).some(([key]) => key === String(view.range)) ? view.range : 'all'
  const model = useMemo(() => inPeriod(whole, range), [whole, range])
  const close = seen?.close ?? false
  const all = useMemo(() => mapBubbles(model, layer, close), [model, layer, close])
  const here = useMemo(() => {
    // At the date line, a map goes on at the other end of the world, and the rules only know one end.
    const found = new Set((seen ? [0, 360, -360] : [0]).flatMap(by => inSight(all, seen && { ...seen, west: seen.west + by, east: seen.east + by })))
    return all.filter(b => found.has(b))
  }, [all, seen])
  const bubbles = useMemo(() => here.slice(0, MOST_CIRCLES), [here])
  /** Why there is no circle. There can be places, only not in the part of the world that the map shows. */
  const nothing = all.length ? 'Nothing here. Move the map or zoom out.' : LAYERS[layer].empty
  return { view, model, close, here, bubbles, nothing, about: LAYERS[layer] }
}

/** Every place someone has been, over the whole screen. */
export function MapScreen() {
  const { view, model, close, here, bubbles, nothing, about } = useShown()
  const { layer, pick, focus } = view
  const theme = useTheme()
  const open = useOpen()
  const isFocused = useIsFocused()
  const map = useRef<MapHandle>(null)
  /** The place whose form is open. It must not open by itself for another one. */
  const [named, setNamed] = useState<string>()
  const areas = useMemo(() => mapBubbles(model, 'time', false), [model])
  // Looked up apart from the circles, because a chosen area stays open while the map zooms in to single places.
  const chosen = useMemo(() => pick && mapBubbles(model, layer, pick.kind === 'spot').find(b => b.id === pick.id), [model, layer, pick])
  // All of them, whatever the period, because a first and a last visit are only true over all time.
  const visits = useMemo(() => (pick ? [...daysAt(model, pick)].sort() : []), [model, pick])
  const naming = chosen !== undefined && named === chosen.id
  const setNaming = (is: boolean) => setNamed(is ? chosen?.id : undefined)
  const kind = chosen?.kind === 'spot' ? model.spots.get(chosen.id)?.kind : undefined
  const shownKind = chosen && kindBeside({ name: chosen.name, kind })
  const change = (to: Partial<MapView>) => mapView.set({ ...mapView.get(), ...to })

  // A place that was picked in the list is shown once someone is back on the map.
  useEffect(() => {
    if (!isFocused || !focus) return
    map.current?.flyTo(focus, AREA_CLOSEST)
    change({ focus: undefined })
  }, [isFocused, focus])

  const hint = here.length > MOST_CIRCLES ? `These are the ${MOST_CIRCLES} places with the most. Zoom in to see the others.`
    : bubbles.length ? (close || layer === 'steps' ? 'Tap a circle for details.' : 'Tap a circle for details, or zoom in to see single places.')
      : nothing
  return (
    <Stage
      whole
      map={covered => (
        <DataMap ref={map} bubbles={bubbles} areas={areas} color={about.color(theme)} chosen={chosen?.id} covered={covered} onMove={seen => change({ seen })} onChoose={b => {
          change({ pick: b && { id: b.id, kind: b.kind } })
          setNaming(false)
        }} />
      )}
      top={(
        <>
          <View style={styles.row}>
            <GlassMenu label="Period" value={String(model.range)} options={rangeOptions(yearsOf(model.daysWithData))} onChange={key => change({ range: rangeOf(key) })} />
            <View style={styles.buttons}>
              {/* Always there, because without seeing the map there is no way to leave a circle. */}
              <MapButton label="As a list" onPress={() => open('/map-list')}><Icon name="list" size={20} color={theme.ink} /></MapButton>
              <TiltButton />
            </View>
          </View>
          <Glass style={styles.layers}><Choice label="Show on the map" options={LAYER_NAMES} value={layer} onChange={next => change({ layer: next })} /></Glass>
          <StreetsQuestion />
        </>
      )}
      panel={chosen ? (
        <>
          <View style={styles.title}>
            <View style={styles.shrink}>
              <Text look="title">{chosen.name}</Text>
              <Text look="small" tone="soft">{shownKind ? `${shownKind}, ` : ''}{chosen.shown}{layer !== 'time' && `, over ${counted(chosen.days, 'day')}`}{chosen.few && ', too few to rely on'}</Text>
            </View>
            {!model.data.isSample && !naming && <SmallButton title={chosen.named ? 'Rename' : chosen.kind === 'area' ? 'Name this area' : 'Name this place'} onPress={() => setNaming(true)} />}
          </View>
          {naming && (
            <NameForm
              current={chosen.named ? chosen.name : ''}
              currentKind={kind}
              withKind={chosen.kind === 'spot'}
              placeholder={chosen.kind === 'area' ? 'Home town, work city…' : undefined}
              onSave={(name, k) => (chosen.kind === 'area' ? nameArea(chosen, name) : nameSpot(chosen, name, k))}
              onDone={() => setNaming(false)}
            />
          )}
          {visits.length > 1 && <Text look="small" tone="soft">First on {fullDay(visits[0]!)}, last on {fullDay(visits.at(-1)!)}</Text>}
          {visits.length > 1
            ? <Button wide title={`See all ${formatCount(visits.length)} days here`} onPress={() => open({ pathname: '/place/[kind]/[id]', params: { kind: pick!.kind, id: pick!.id } })} />
            : <Button wide title={`Open ${fullDay(chosen.lastDay)}`} onPress={() => open({ pathname: '/day/[day]', params: { day: chosen.lastDay } })} />}
        </>
      ) : <Text look="small" tone="soft" accessibilityLiveRegion="polite">{hint}</Text>}
    />
  )
}

/** The same as the map shows, in words and numbers, and the places that have no name yet. */
export function MapList() {
  const { model, bubbles, nothing, about } = useShown()
  const router = useRouter()
  const open = useOpen()
  return (
    <Page>
      <Card title={about.title} note={about.note}>
        {bubbles.length ? (
          <Lines>
            {bubbles.slice(0, MOST_ROWS).map(b => (
              <Press key={b.id} style={styles.listed} accessibilityLabel={[b.name, b.shown, rowNote(b, model.range)].filter(Boolean).join(', ')} accessibilityHint="Shows it on the map" onPress={() => {
                mapView.set({ ...mapView.get(), pick: { id: b.id, kind: b.kind }, focus: { lat: b.lat, lon: b.lon } })
                router.back()
              }}>
                <View style={styles.shrink}>
                  <Text>{b.name}</Text>
                  {rowNote(b, model.range) ? <Text look="note" tone="soft">{rowNote(b, model.range)}</Text> : null}
                </View>
                <Text bold>{b.shown}</Text>
              </Press>
            ))}
          </Lines>
        ) : <Text look="small" tone="soft">{nothing}</Text>}
      </Card>
      <UnnamedCard onNaming={() => open('/name-places')} />
    </Page>
  )
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  buttons: { flexDirection: 'row', gap: 10 },
  layers: { borderRadius: TOUCH / 2, padding: 4 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  listed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, minHeight: TOUCH, paddingVertical: 10 },
})
