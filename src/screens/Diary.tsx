import { FlashList, type FlashListRef, type ViewToken } from '@shopify/flash-list'
import { Stack } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatDay } from '@web/data/dates'
import { kindBeside } from '@web/data/entries'
import type { DayKey } from '@web/data/types'
import type { Model } from '@web/model'
import type { Trip } from '@web/stats/cities'
import { daysAt, eventsFound, findDays, specialFor, tripTitle, yearsOf, type DiaryDay, type PlaceRef } from '@web/stats/diary'
import { formatCount, formatTripDays } from '@web/ui/format'
import { useTraces } from '../traces'
import { Choice } from '../ui/Choice'
import { DayRow } from '../ui/DayRow'
import { HeaderMenu } from '../ui/HeaderMenu'
import { Icon } from '../ui/Icon'
import { Card, Facts } from '../ui/parts'
import { Press } from '../ui/Press'
import { SampleNotice } from '../ui/SampleNotice'
import { Text } from '../ui/Text'
import { GAP, INSIDE, ROUND, SIDE, TOUCH, useTheme } from '../ui/theme'
import { TripRows } from '../ui/TripRows'
import { useOpen } from '../ui/useOpen'

const PARTS = { days: 'Days', trips: 'Trips' }
type Part = keyof typeof PARTS
const monthOf = (day: DayKey) => day.slice(0, 7)
const nameOfMonth = (month: string, style: 'long' | 'short' = 'long') => formatDay(`${month}-01`, { month: style, year: 'numeric' })
const fullDate = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short', year: 'numeric' })

/** One line of the list. Those of a month lie on one card, so each knows whether it is at its edge. */
type Item = { key: string; month: string; first: boolean; last: boolean } & ({ kind: 'month' } | { kind: 'trip'; trip: Trip } | { kind: 'day'; line: DiaryDay; inTrip: boolean; rule: boolean })

/** A trip of several days, above the first of them that the list shows. */
const isLong = (trip: Trip) => trip.from !== trip.to

function itemsOf(days: DiaryDay[]): Item[] {
  const items: Item[] = []
  for (const [month, list] of Map.groupBy(days, d => monthOf(d.day))) {
    items.push({ kind: 'month', key: month, month, first: true, last: false })
    let above: Trip | undefined
    list.forEach((line, i) => {
      const trip = line.trip && isLong(line.trip) ? line.trip : undefined
      const isNew = trip !== undefined && trip !== above
      if (isNew) items.push({ kind: 'trip', key: `${month} trip ${trip.from}`, month, trip, first: false, last: false })
      items.push({ kind: 'day', key: line.day, month, line, inTrip: trip !== undefined, rule: i > 0 && !isNew, first: false, last: i === list.length - 1 })
      above = trip
    })
  }
  return items
}

/** The name of the place whose days are shown, unless it is gone since other files were loaded. */
export function nameOfPlace({ areas, spots }: Model, place: PlaceRef | undefined) {
  if (!place) return undefined
  if (place.kind === 'area') return areas.find(a => a.id === place.id)?.name
  const spot = spots.get(place.id)
  return spot && [spot.name, kindBeside(spot)].filter(Boolean).join(', ')
}

/** The trips of each year, below a heading that opens the year itself. A year without any trip has a page too. */
function Trips({ trips, years, onTrip, onYear }: { trips: Trip[]; years: string[]; onTrip: (trip: Trip) => void; onYear: (year: string) => void }) {
  const { model } = useTraces()
  const theme = useTheme()
  const byYear = Map.groupBy(trips, t => t.from.slice(0, 4))
  const withPlaces = new Set([...model.areaOfDay.keys()].map(day => day.slice(0, 4)))
  const sayNone = (year: string) => {
    // Without any place, nobody knows whether there were trips.
    if (!withPlaces.has(year)) return 'No places are known.'
    // Each trip is listed once, but the page of this year has it too.
    const over = trips.find(t => t.from < year && t.to >= year)
    return over ? `Only the trip over New Year, listed under ${over.from.slice(0, 4)}.` : 'No trips.'
  }
  return years.map(year => (
    <Card key={year}>
      <Press onPress={() => onYear(year)} accessibilityLabel={`The year ${year}`} style={styles.year}>
        <Text look="title" style={styles.grow}>{year}</Text>
        <Icon name="forward" size={14} color={theme.soft} />
      </Press>
      {byYear.has(year) ? <TripRows trips={byYear.get(year)!} diary={model.diary()} model={model} onTrip={onTrip} /> : <Text look="small" tone="soft">{sayNone(year)}</Text>}
    </Card>
  ))
}

/** So long after a month was chosen, in milliseconds, the title may still get lower. */
const SETTLING = 1000

/** All days as a list to scroll and search, or only those at one place. */
export function DiaryScreen({ place }: { place?: PlaceRef }) {
  const { model } = useTraces()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const open = useOpen()
  const [part, setPart] = useState<Part>('days')
  const [typed, setTyped] = useState('')
  // The field answers every key at once. The list follows a moment later.
  const text = useDeferredValue(typed).trim()
  const placeName = nameOfPlace(model, place)
  const isPlace = placeName !== undefined
  const days = useMemo(() => {
    const diary = model.diary()
    const there = isPlace && place ? daysAt(model, place) : undefined
    return findDays(there ? diary.filter(d => there.has(d.day)) : diary, text)
  }, [model, place, isPlace, text])
  const items = useMemo(() => itemsOf(days), [days])
  const months = useMemo(() => [...new Set(days.map(d => monthOf(d.day)))], [days])
  const trips = useMemo(() => [...new Set(days.flatMap(d => d.trip ?? []))], [days])
  const showsDays = part === 'days'

  // The menu at the top always says which month is on screen. On an iPhone, the list runs on below the title and the search field.
  const list = useRef<FlashListRef<Item>>(null)
  const title = useHeaderHeight()
  const hidden = Platform.OS === 'ios' ? title : 0
  const behindTitle = useRef(hidden)
  const [inView, setInView] = useState<string>()
  const [follow] = useState(() => ({ viewableItems }: { viewableItems: ViewToken<Item>[] }) => {
    const from = (list.current?.getAbsoluteLastScrollOffset() ?? 0) - (list.current?.getFirstItemOffset() ?? 0) + behindTitle.current
    const first = viewableItems.find(({ index }) => {
      const at = index == null ? undefined : list.current?.getLayout(index)
      // Screens round to their dots, so the end of the month before can stick out by less than a point.
      return !at || at.y + at.height > from + 1
    })
    setInView((first ?? viewableItems[0])?.item.month)
  })
  const month = months.includes(inView ?? '') ? inView! : months[0]
  const [chosen, setChosen] = useState({ month: '', at: -Infinity })
  // Goes there twice on an iPhone. The large title becomes a small one once the list has moved, and then the month would stand too far down.
  useEffect(() => {
    behindTitle.current = hidden
    if (performance.now() - chosen.at < SETTLING) void list.current?.scrollToIndex({ index: items.findIndex(item => item.key === chosen.month), animated: false, viewOffset: -hidden })
  }, [hidden, chosen, items])

  const openDay = (day: DayKey) => open({ pathname: '/day/[day]', params: { day } })
  const openTrip = (trip: Trip) => open({ pathname: '/trip/[day]', params: { day: trip.from } })
  const openYear = (year: string) => open({ pathname: '/year/[year]', params: { year } })
  // With a search or a place, only the years that have something of it.
  const years = isPlace || text ? [...new Set(trips.map(t => t.from.slice(0, 4)))] : yearsOf(model.daysWithData)
  const facts = [
    [formatCount(days.length), days.length === 1 ? 'day' : 'days'],
    ...(days[0] ? [[fullDate(days[0].day), days.length === 1 ? 'the only one' : 'the last one']] : []),
    ...(days.length > 1 ? [[fullDate(days.at(-1)!.day), 'the first one']] : []),
  ]

  const head = (
    <View style={styles.head}>
      {!isPlace && <SampleNotice />}
      <Choice label="What to list" options={PARTS} value={part} onChange={setPart} />
      {(isPlace || text) ? (
        <Card title={placeName}>
          {days.length ? <Facts facts={facts} /> : <Text>Nothing found{text ? ` for “${text}”` : ''}. <Text look="small" tone="soft">A single place can be found once you have named it in the Day or Map tab.</Text></Text>}
        </Card>
      ) : null}
      {!showsDays && <Trips trips={trips} years={years} onTrip={openTrip} onYear={openYear} />}
      {!showsDays && !trips.length && days.length > 0 && <Card><Text look="small" tone="soft">A trip is one or more days in a row away from the cities you live in.</Text></Card>}
    </View>
  )
  return (
    <>
      <Stack.Screen
        options={{
          title: placeName ?? 'Diary',
          headerLargeTitle: !isPlace,
          headerSearchBarOptions: {
            placeholder: 'Places, trips, notes',
            // An iPhone knows its colors. Android would keep those of the mode in which the page was made.
            ...(Platform.OS === 'android' && { textColor: theme.ink, hintTextColor: theme.soft, headerIconColor: theme.ink }),
            hideWhenScrolling: false,
            autoCapitalize: 'none',
            placement: 'stacked',
            onChangeText: ({ nativeEvent }) => setTyped(nativeEvent.text),
            onCancelButtonPress: () => setTyped(''),
          },
        }}
      />
      <HeaderMenu
        hidden={!showsDays || months.length < 2}
        label="Month"
        shown={month ? nameOfMonth(month, 'short') : ''}
        value={month ?? ''}
        groups={[...Map.groupBy(months, m => m.slice(0, 4))].map(([year, of]) => ({ title: year, options: of.map(m => ({ key: m, name: nameOfMonth(m) })) }))}
        onChange={to => setChosen({ month: to, at: performance.now() })}
      />
      <FlashList
        ref={list}
        data={showsDays ? items : []}
        keyExtractor={item => item.key}
        getItemType={item => item.kind}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={head}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        style={{ backgroundColor: theme.page }}
        onViewableItemsChanged={follow}
        renderItem={({ item }) => (
          <View style={[styles.item, { backgroundColor: theme.card }, item.first && styles.first, item.last && styles.last]}>
            {item.kind === 'month' && <Text look="head" accessibilityRole="header" style={styles.month}>{nameOfMonth(item.month)}</Text>}
            {item.kind === 'trip' && (
              <Press onPress={() => openTrip(item.trip)} accessibilityLabel={`Trip, ${tripTitle(item.trip, model)}, ${formatTripDays(item.trip)}`} style={[styles.trip, { backgroundColor: theme.page }]} round={16}>
                <View style={styles.grow}>
                  <Text bold>{tripTitle(item.trip, model)}</Text>
                  <Text look="small" tone="soft">{formatTripDays(item.trip)}</Text>
                </View>
                <Icon name="forward" size={14} color={theme.soft} />
              </Press>
            )}
            {item.kind === 'day' && (
              <View style={item.inTrip && [styles.inTrip, { borderLeftColor: theme.line }]}>
                {item.rule && <View style={[styles.rule, { backgroundColor: theme.line }]} />}
                <DayRow line={item.line} special={specialFor(item.line, text)} also={text ? eventsFound(item.line, text) : undefined} onDay={openDay} />
              </View>
            )}
          </View>
        )}
      />
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  head: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: GAP, gap: GAP },
  item: { marginHorizontal: SIDE, paddingHorizontal: INSIDE },
  first: { borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND, borderCurve: 'continuous', paddingTop: INSIDE },
  last: { borderBottomLeftRadius: ROUND, borderBottomRightRadius: ROUND, borderCurve: 'continuous', paddingBottom: 6, marginBottom: GAP },
  month: { paddingBottom: 2 },
  trip: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH, paddingHorizontal: 14, paddingVertical: 9, marginTop: 8 },
  inTrip: { borderLeftWidth: 3, paddingLeft: 11 },
  rule: { height: StyleSheet.hairlineWidth },
  year: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH },
})
