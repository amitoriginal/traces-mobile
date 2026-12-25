import { useRouter } from 'expo-router'
import { useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { DAY_MINUTES, formatClock, formatDay } from '@web/data/dates'
import { markDay, nameSpot, nameTrip, writeNote } from '@web/data/db'
import { kindBeside, MARK_NAMES, MARKS } from '@web/data/entries'
import type { DayKey, DayMark } from '@web/data/types'
import { lastSeen, tellDay, type DayStory, type Entry, type EntryKind } from '@web/stats/day'
import { tripTitle } from '@web/stats/diary'
import type { Special } from '@web/stats/special'
import { formatCount, formatDuration, formatKm, formatTripDays } from '@web/ui/format'
import type { MapHandle } from '../map/BaseMap'
import type { Position } from '../map/camera'
import { DAY_CLOSEST, DayMap } from '../map/DayMap'
import { MapButton, StreetsQuestion, TiltButton } from '../map/MapParts'
import { useTraces } from '../traces'
import { Arrow, Calendar } from '../ui/Calendar'
import { Starred } from '../ui/DayRow'
import { NameForm, NoteForm } from '../ui/forms'
import { Icon } from '../ui/Icon'
import { OnThisDay } from '../ui/OnThisDay'
import { cardsBelow } from '../ui/Page'
import { Card, Facts, SmallButton } from '../ui/parts'
import { Pick } from '../ui/Pick'
import { Press } from '../ui/Press'
import { Replay, useReplay } from '../ui/Replay'
import { SampleNotice } from '../ui/SampleNotice'
import { Sheet } from '../ui/Sheet'
import { Stage } from '../ui/Stage'
import { Stepper } from '../ui/Stepper'
import { Text } from '../ui/Text'
import { useTheme, type Theme } from '../ui/theme'

const PLAY_STEP = 10
/** Of more things that made a day different, only the most special ones are named. */
const MOST_SPECIAL = 3
type MarkChoice = DayMark | 'none'
const MARK_OPTIONS: [MarkChoice, string][] = [['none', 'None'], ...MARKS.map((m): [MarkChoice, string] => [m, MARK_NAMES[m]])]

const colorOf = (theme: Theme, kind: EntryKind) => ({ moment: theme.data.moments, stop: theme.data.places, event: theme.data.events, photos: theme.data.photos, screen: theme.data.screen })[kind]
const percent = (minutes: number) => `${(minutes / DAY_MINUTES) * 100}%` as const

/** The whole day at a glance: one row each for sleep, places, meetings and screen time. */
function Lanes({ story, minute }: { story: DayStory; minute: number }) {
  const theme = useTheme()
  const busiest = Math.max(...(story.hourly ?? []), 1)
  const bar = (kind: EntryKind) => ({ from, to }: { from: number; to: number }, i: number) => <View key={i} style={[styles.part, { left: percent(from), width: percent(to - from), backgroundColor: colorOf(theme, kind) }]} />
  const lanes = [
    { name: 'Sleep', parts: story.sleeps.map(bar('moment')) },
    { name: 'Places', parts: story.stops.map(bar('stop')) },
    { name: 'Calendar', parts: story.events.map(bar('event')) },
    { name: 'Screen', parts: (story.hourly ?? []).map((seconds, h) => <View key={h} style={[styles.hour, { left: percent(h * 60), height: `${(seconds / busiest) * 100}%`, backgroundColor: theme.data.screen }]} />) },
  ].filter(lane => lane.parts.length)
  if (!lanes.length) return null
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.lanes}>
      {lanes.map(lane => (
        <View key={lane.name} style={styles.lane}>
          <Text look="note" tone="soft" maxFontSizeMultiplier={1.3} style={styles.laneName}>{lane.name}</Text>
          <View style={[styles.track, { backgroundColor: theme.wash }]}>
            {lane.parts}
            {minute < DAY_MINUTES && <View style={[styles.now, { left: percent(minute), backgroundColor: theme.ink }]} />}
          </View>
        </View>
      ))}
      <View style={styles.lane}>
        <View style={styles.laneName} />
        <View style={styles.hours}>{[0, 6, 12, 18].map(h => <Text key={h} look="tiny" tone="soft" maxFontSizeMultiplier={1.2} style={styles.hourName}>{formatClock(h * 60)}</Text>)}</View>
      </View>
    </View>
  )
}

/** The day in numbers. Nothing at all for a day without any. */
function DayFacts({ story }: { story: DayStory }) {
  const { record, screenSeconds, weather, photos } = story
  const facts = [
    record?.steps !== undefined && [formatCount(record.steps), record.inProgress ? 'steps so far' : 'steps'],
    record?.distanceKm !== undefined && [formatKm(record.distanceKm), 'on foot'],
    screenSeconds !== undefined && [formatDuration(screenSeconds), 'on screen'],
    photos > 0 && [formatCount(photos), photos === 1 ? 'photo' : 'photos'],
    weather !== undefined && [weather, 'weather'],
  ].filter(f => f !== false)
  if (!facts.length && !story.allDay.length) return null
  return (
    <Card>
      {facts.length > 0 && <Facts facts={facts} />}
      {story.allDay.length > 0 && <Text look="small" tone="soft">All day: {story.allDay.join(', ')}</Text>}
    </Card>
  )
}

/** What made this day different from the ones before. Most days have nothing to say here. */
const Different = ({ specials }: { specials: Special[] }) => specials.length > 0 && (
  <Card title="What made it different">{specials.slice(0, MOST_SPECIAL).map(s => <Starred key={s.kind} title={s.title} detail={s.detail} />)}</Card>
)

/** What the person wrote about this day, how they marked it, and the trip it belongs to. */
function DayNotes({ day }: { day: DayKey }) {
  const { model } = useTraces()
  const theme = useTheme()
  const router = useRouter()
  const own = model.notes.get(day)
  const trip = model.tripOf(day)
  const editable = !model.data.isSample
  const [writing, setWriting] = useState(false)
  const [naming, setNaming] = useState(false)
  if (!editable && !own && !trip) return null
  return (
    <Card title="Notes">
      {writing ? <NoteForm current={own?.note ?? ''} onSave={note => writeNote(day, note)} onDone={() => setWriting(false)} /> : (
        <>
          {own?.note ? <Text selectable>{own.note}</Text> : null}
          {editable && <View style={styles.start}><SmallButton title={own?.note ? 'Edit the note' : 'Add a note'} onPress={() => setWriting(true)} /></View>}
        </>
      )}
      {editable ? (
        <View style={styles.between}>
          <Text look="small">Mark the day</Text>
          <Pick label="Mark the day" options={MARK_OPTIONS} value={own?.mark ?? 'none'} onChange={v => { void markDay(day, v === 'none' ? undefined : v) }} />
        </View>
      ) : own?.mark && <Text look="small">Marked as <Text look="small" bold>{MARK_NAMES[own.mark]}</Text></Text>}
      {trip && (
        <View style={[styles.trip, { borderTopColor: theme.line }]}>
          <View style={styles.between}>
            <View style={styles.shrink}>
              <Text bold>{tripTitle(trip, model)}</Text>
              <Text look="small" tone="soft">{trip.from === trip.to ? 'A trip of one day' : `Trip, ${formatTripDays(trip)}`}</Text>
            </View>
            {editable && !naming && <SmallButton title={trip.name ? 'Rename' : 'Name this trip'} onPress={() => setNaming(true)} />}
          </View>
          {naming && <NameForm current={trip.name ?? ''} placeholder="Paris, March" label="Name of the trip" onSave={name => nameTrip(trip, name)} onDone={() => setNaming(false)} />}
          {trip.from !== trip.to && <View style={styles.start}><SmallButton title="See the whole trip" onPress={() => router.push({ pathname: '/trip/[day]', params: { day } })} /></View>}
        </View>
      )}
    </Card>
  )
}

function StoryRow({ entry, isLast, later, onChoose, naming, onName, canName }: { entry: Entry; isLast: boolean; later: boolean; onChoose: () => void; naming: boolean; onName: (open: boolean) => void; canName: boolean }) {
  const theme = useTheme()
  const detail = [entry.until !== undefined && `until ${formatClock(entry.until)}`, entry.kind === 'stop' && entry.spot && kindBeside(entry.spot), entry.detail].filter(Boolean).join(' · ')
  return (
    <View style={[styles.story, later && styles.later]}>
      <Text look="note" tone="soft" maxFontSizeMultiplier={1.4} style={styles.clock}>{formatClock(entry.minute)}</Text>
      <View style={styles.rail}>
        <View style={[styles.storyDot, { backgroundColor: colorOf(theme, entry.kind) }]} />
        {!isLast && <View style={[styles.storyLine, { backgroundColor: theme.line }]} />}
      </View>
      <View style={styles.told}>
        <Press onPress={onChoose} accessibilityLabel={[formatClock(entry.minute), entry.title, detail].filter(Boolean).join(', ')} accessibilityHint="Shows this moment on the map">
          <Text bold>{entry.title}</Text>
          {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
        </Press>
        {canName && entry.spot && !naming && <View style={styles.start}><SmallButton title={entry.spot.named ? 'Rename' : 'Name this place'} label={entry.spot.named ? `Rename ${entry.spot.name}` : 'Name this place'} onPress={() => onName(true)} /></View>}
        {naming && entry.spot && <NameForm current={entry.spot.named ? entry.spot.name : ''} currentKind={entry.spot.kind} withKind onSave={(name, kind) => nameSpot(entry.spot!, name, kind)} onDone={() => onName(false)} />}
      </View>
    </View>
  )
}

/**
 * One day: its map with a replay, its numbers and everything that happened. `isNewest` says that nobody chose this day, as when the
 * app opens. Then the memories are those of today.
 */
export function DayScreen({ day, isNewest = false, onDay, onBack }: { day: DayKey; isNewest?: boolean; onDay: (day: DayKey) => void; onBack?: () => void }) {
  const { model, today } = useTraces()
  const theme = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { data, spots, spotOf, daysWithData } = model
  const story = useMemo(() => tellDay(data, day, spots, spotOf), [data, day, spots, spotOf])
  const replay = useReplay(DAY_MINUTES, PLAY_STEP)
  const { minute } = replay
  const map = useRef<MapHandle>(null)
  const page = useRef<ScrollViewInstance>(null)
  const [first, setFirst] = useState<Position>()
  const [choosing, setChoosing] = useState(false)
  // The row whose form is open, and its place. A new name can join the place with one nearby, which moves the rows up, and then
  // the form must not stay open under another place.
  const [naming, setNaming] = useState<{ row: string; spot: string }>()
  const [eachHour, setEachHour] = useState(false)
  const withMap = useMemo(() => new Set(data.points.map(p => p.day)), [data])

  // Another day starts afresh, wherever it was chosen.
  const [shown, setShown] = useState(day)
  if (shown !== day) {
    setShown(day)
    replay.moveTo(DAY_MINUTES)
    setNaming(undefined)
    setFirst(undefined)
  }

  const before = daysWithData.findLast(d => d < day)
  const after = daysWithData.find(d => d > day)
  const entries = eachHour ? story.entries.flatMap(e => e.hours ?? [e]) : story.entries
  const specials = useMemo(() => model.diary().find(d => d.day === day)?.specials ?? [], [model, day])
  const hasAnything = story.entries.length > 0 || Boolean(story.record) || story.screenSeconds !== undefined || story.allDay.length > 0
  const hasMap = story.route.length > 0
  const openDay = (to: DayKey) => router.push({ pathname: '/day/[day]', params: { day: to } })

  const controls = (
    <>
      <View style={styles.controls}>
        {onBack && <MapButton label="Back" onPress={onBack}><Icon name="back" size={20} color={theme.ink} /></MapButton>}
        <Stepper
          title={formatDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          label={formatDay(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          hint="Opens a calendar"
          onPress={() => setChoosing(true)}
          before={<Arrow to="left" label="Earlier day" isEnd={!before} onPress={() => onDay(before!)} />}
          after={<Arrow to="right" label="Later day" isEnd={!after} onPress={() => onDay(after!)} />}
        />
        {hasMap && <TiltButton />}
      </View>
      {hasMap && <StreetsQuestion />}
    </>
  )
  const panel = (
    <>
      {!hasMap && <Text look="small" tone="soft">{hasAnything ? 'No places were saved on this day, so there is no map.' : 'Nothing was saved on this day.'}</Text>}
      {story.entries.length > 0 && <Replay replay={replay} beginning={story.entries[0]!.minute - 30} what="day" say={formatClock} />}
      {hasAnything && <Lanes story={story} minute={minute} />}
      {minute < DAY_MINUTES && <Text look="note" tone="soft">{lastSeen(story, minute, formatClock)}</Text>}
    </>
  )

  return (
    <ScrollView ref={page} contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={{ backgroundColor: theme.page }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      {hasMap
        ? <Stage map={covered => <DayMap ref={map} story={story} minute={minute} first={first} covered={covered} still />} top={controls} panel={panel} />
        : <View style={[cardsBelow, { paddingTop: insets.top + 8 }]}>{controls}<Card>{panel}</Card></View>}
      <View style={cardsBelow}>
        <SampleNotice />
        {isNewest && <OnThisDay key={`memories of ${today}`} model={model} date={today} onDay={openDay} />}
        <DayFacts story={story} />
        <Different specials={specials} />
        <DayNotes key={`notes of ${day}`} day={day} />
        {story.entries.length > 0 && (
          <Card title="What happened" action={story.entries.some(e => e.hours) && <SmallButton title={eachHour ? 'Show less' : 'Show each hour'} onPress={() => setEachHour(!eachHour)} />}>
            <View>
              {entries.map((e, i) => (
                <StoryRow
                  key={e.id}
                  entry={e}
                  isLast={i === entries.length - 1}
                  later={e.minute > minute}
                  // Once for each place, where it comes up first. The same button under every visit would only repeat itself.
                  canName={e.kind === 'stop' && !data.isSample && entries.find(o => o.kind === 'stop' && o.spot?.id === e.spot?.id) === e}
                  naming={naming?.row === e.id && naming.spot === e.spot?.id}
                  onName={open => setNaming(open && e.spot ? { row: e.id, spot: e.spot.id } : undefined)}
                  onChoose={() => {
                    replay.moveTo(e.minute)
                    page.current?.scrollTo({ y: 0 })
                    if (!e.at) return
                    setFirst(e.at)
                    map.current?.flyTo(e.at, DAY_CLOSEST + 0.5)
                  }}
                />
              ))}
            </View>
          </Card>
        )}
        {!story.hourly && story.topApps.length > 0 && <Card title="Most used apps"><Text look="small">{story.topApps.map(a => `${a.app} ${formatDuration(a.seconds)}`).join(', ')}</Text></Card>}
        {!isNewest && <OnThisDay key={`memories of ${day}`} model={model} date={day} withOrdinary onDay={openDay} />}
      </View>
      <Sheet isOpen={choosing} onClose={() => setChoosing(false)}>
        <Calendar key={day} day={day} today={today} days={daysWithData} withMap={withMap} onPick={d => { setChoosing(false); onDay(d) }} />
      </Sheet>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  shrink: { flexShrink: 1 },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 6 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lanes: { gap: 6 },
  lane: { flexDirection: 'row', alignItems: 'center' },
  laneName: { width: 62 },
  track: { flex: 1, height: 14, borderRadius: 4, overflow: 'hidden' },
  part: { position: 'absolute', top: 0, bottom: 0, minWidth: 2, borderRadius: 3 },
  hour: { position: 'absolute', bottom: 0, width: `${100 / 24 - 0.4}%` },
  now: { position: 'absolute', top: 0, bottom: 0, width: 2 },
  hours: { flex: 1, flexDirection: 'row' },
  hourName: { width: '25%' },
  trip: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  story: { flexDirection: 'row', gap: 10 },
  later: { opacity: 0.35 },
  clock: { width: 66, textAlign: 'right', paddingTop: 3, fontVariant: ['tabular-nums'] },
  rail: { width: 14, alignItems: 'center' },
  storyDot: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  storyLine: { flex: 1, width: 2, borderRadius: 1, marginTop: 3, marginBottom: -2 },
  told: { flex: 1, paddingBottom: 14, gap: 6 },
})
