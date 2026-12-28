import { Stack, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { Linking, Platform, StyleSheet, View } from 'react-native'
import { addDays, formatDay } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import { counted, formatMoment, listed } from '@web/ui/format'
import type { LoadResult } from '@web/data/db'
import type { Source } from '../../modules/traces-collector'
import { loadFolder, loading, placesSince, progress, SOURCES, sources, turnOff, turnOn } from '../collect/collect'
import { quietDays } from '../collect/quiet'
import { useLiveQuery } from '../storage/live'
import { useStore } from '../store'
import { useTraces } from '../traces'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Page'
import { Button, Card, Lines, LinkRow, SmallButton, Split, Track } from '../ui/parts'
import { Press } from '../ui/Press'
import { SampleNotice } from '../ui/SampleNotice'
import { Text } from '../ui/Text'
import { Toggle } from '../ui/Toggle'
import { useTheme } from '../ui/theme'
import { useOpen } from '../ui/useOpen'
import { VERSION } from '../version'

const DAYS = 30
const HEALTH = Platform.OS === 'ios' ? 'Health' : 'Health Connect'
const PHONE = Platform.OS === 'ios' ? 'iPhone' : 'phone'
const WORDS: Record<Source, { name: string; what: string }> = {
  places: { name: 'Places', what: Platform.OS === 'ios' ? 'Where you arrive and when you leave' : 'Where you are, about every half hour' },
  steps: { name: 'Steps', what: `Steps, distance and floors from ${HEALTH}` },
  photos: { name: 'Photo places', what: 'When and where you took photos, never the pictures' },
  screen: { name: 'Screen time', what: 'How long you used each app, hour by hour' },
}
/** A day from another year shows its year, or it reads as this year. */
const dayOf = (day: DayKey, today: DayKey) => formatDay(day, day.slice(0, 4) === today.slice(0, 4) ? undefined : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** What to look at when places stopped although they are on. It is different on each kind of phone, and no app can look itself. */
const WHY_QUIET = Platform.OS === 'ios'
  ? 'See in the settings of your iPhone whether Traces may always know your location, and whether Background App Refresh is on. Swiping Traces away can stop it, too, until you open it again.'
  : 'Your phone may have put Traces to sleep. In its settings, under Battery, let Traces run without limits.'

/** One thing the phone can save by itself: a switch, how it stands, and what is missing for it. */
function SourceRow({ source }: { source: Source }) {
  const { model, today } = useTraces()
  const state = useStore(sources)[source]
  const [busy, setBusy] = useState(false)
  const { name, what } = WORDS[source]
  const act = (work: () => Promise<void>) => {
    setBusy(true)
    void work().catch((error: unknown) => console.error(`${name} could not be changed`, error)).finally(() => setBusy(false))
  }
  const { data } = model
  const last = data.isSample ? undefined
    : source === 'steps' ? data.days.findLast(d => d.steps !== undefined)?.date
      : source === 'screen' ? data.screen.at(-1)?.date
        : data.points.findLast(p => (p.source === 'photo') === (source === 'photos') && p.day <= today)?.day
  const on = state?.on ?? false
  const access = state?.access
  const since = useLiveQuery(placesSince, [])
  const quiet = useMemo(() => (source === 'places' && on ? quietDays(data.isSample ? [] : data.points, today, since, Platform.OS === 'ios') : undefined), [source, on, data, today, since])
  // What stands in the way, and the button that leads on from there.
  const missing = access === 'unavailable' ? { text: `This phone has no ${source === 'steps' ? HEALTH : name}.` }
    : !on ? undefined
      : access === 'denied' ? { text: `Your ${PHONE} doesn’t allow it. You can change that in its settings.`, button: 'Open settings', act: () => Linking.openSettings() }
        : access === 'unasked' ? { text: `Your ${PHONE} hasn’t been told yet that this is all right.`, button: 'Allow it', act: () => turnOn(source) }
          : access === 'rough' ? { text: `Your ${PHONE} tells Traces only roughly where it is, and that says nothing about a place. It has to be allowed exactly.`, ...(Platform.OS === 'ios' ? { button: 'Open settings', act: () => Linking.openSettings() } : { button: 'Allow exactly', act: () => turnOn(source) }) }
            : access === 'partly' && source === 'places' ? { text: 'Now only while Traces is open. To save places by itself, it has to be allowed always.', button: 'Allow always', act: () => turnOn(source) }
              : access === 'partly' ? { text: 'Traces sees only the photos you picked.', button: 'Change that', act: () => Linking.openSettings() }
                : state?.failed ? { text: 'It didn’t work the last time.', button: 'Try again', act: () => turnOn(source) }
                  : quiet ? { text: `No place was saved ${quiet.from === quiet.to ? `on ${dayOf(quiet.from, today)}` : `from ${dayOf(quiet.from, today)} to ${dayOf(quiet.to, today)}`}, and missed places can’t be saved later. ${WHY_QUIET}`, button: 'Open settings', act: () => Linking.openSettings() } : undefined
  return (
    <View style={styles.source}>
      <Toggle label={name} detail={what} on={on} disabled={!state || busy || access === 'unavailable'} onChange={next => act(() => (next ? turnOn(source) : turnOff(source)))} />
      {missing && <Text look="note" tone="soft">{missing.text}</Text>}
      {missing?.button && <View style={styles.start}><SmallButton title={missing.button} label={`${missing.button}: ${name}`} onPress={() => act(missing.act)} /></View>}
      {on && !missing && <Text look="note" tone="soft">{busy ? 'Reading what is there already…' : last ? `Saved up to ${last === today ? 'today' : dayOf(last, today)}.` : source === 'steps' ? `Nothing came from ${HEALTH} yet.` : 'Nothing yet.'}</Text>}
    </View>
  )
}

function summary(r: LoadResult) {
  const found = [
    r.daysFound && `${counted(r.daysFound, 'day')} of steps`,
    r.placesAdded && counted(r.placesAdded, 'new save'),
    r.photosAdded && counted(r.photosAdded, 'new photo'),
    r.screenDays && `${counted(r.screenDays, 'day')} of screen time`,
    r.eventsFound && counted(r.eventsFound, 'calendar event'),
  ].filter((text): text is string => typeof text === 'string')
  if (!r.ours) return 'No Traces files were found there. Choose the folder with the files of Traces, usually named Traces.'
  const unchanged = r.skipped ? ` ${counted(r.skipped, 'file')} had not changed since the last load.` : ''
  if (!r.filesRead) return `Nothing new.${unchanged}`
  return `Read ${counted(r.filesRead, 'file')}: ${found.length ? listed(found) : r.backup ? 'your backup' : 'nothing new'}.${unchanged}`
}

/** How far loading is, and then what it brought. */
export function LoadNotice({ onFiles }: { onFiles?: () => void }) {
  const theme = useTheme()
  const state = useStore(loading)
  const { done, total, storing } = useStore(progress)
  if (state.status === 'idle') return null
  if (state.status === 'reading') {
    return (
      <Card>
        <Text accessibilityLiveRegion="polite">{storing ? 'Storing what was found…' : `Reading ${counted(total, 'file')}…`}</Text>
        <Track share={storing ? 1 : done / Math.max(total, 1)} color={theme.tint} />
      </Card>
    )
  }
  const result = state.status === 'done' ? state.result : undefined
  const failed = new Set(result?.problems.map(p => p.name)).size
  return (
    <Card>
      <Text accessibilityLiveRegion="polite">{result ? summary(result) : `The files were read but could not be stored. Check that the ${PHONE} has free space, then try again.`}</Text>
      {result?.backup && (
        <Text look="small" tone="soft">
          {!result.backup.used ? 'The names and notes there are older than those in this app, so they were not used.'
            : `The names and notes of ${formatMoment(result.backup.savedAt)} ${result.backup.joined ? 'were added to yours' : 'are back'}: ${result.backup.entries || 'there were none'}.`}
        </Text>
      )}
      {failed > 0 && <Text look="small" tone="soft">{counted(failed, 'file')} had a problem.</Text>}
      <View style={styles.buttons}>
        {failed > 0 && onFiles && <SmallButton title="See which" onPress={onFiles} />}
        <SmallButton title="Close" onPress={() => loading.set({ status: 'idle' })} />
      </View>
    </Card>
  )
}

/** How complete the last days are, up to yesterday, because today isn't over. */
function Coverage() {
  const { model, today } = useTraces()
  const theme = useTheme()
  const { steps, screen, data } = model
  const yesterday = addDays(today, -1)
  const days = Array.from({ length: DAYS }, (_, i) => addDays(yesterday, i - DAYS + 1))
  const rows = [
    { name: 'Steps', color: theme.data.steps, has: new Set(steps.map(d => d.date)) },
    // Without photos. They would hide that places are no longer saved, and a missed place can't be saved later.
    { name: 'Places', color: theme.data.places, has: new Set(data.points.filter(p => p.source !== 'photo').map(p => p.day)) },
    { name: 'Screen time', color: theme.data.screen, has: new Set(screen.map(d => d.date)) },
  ]
  return (
    <Card title="Last 30 days" note={`Up to yesterday, ${dayOf(yesterday, today)}.`}>
      {rows.map(row => {
        const count = days.filter(d => row.has.has(d)).length
        return (
          <View key={row.name} style={styles.coverage} accessible accessibilityLabel={`${row.name}: ${count} of ${DAYS} days`}>
            <Split left={row.name} right={count === DAYS ? 'complete' : `${counted(DAYS - count, 'day')} missing`} bold={false} />
            <View style={styles.cells}>{days.map(d => <View key={d} style={[styles.cell, { backgroundColor: row.has.has(d) ? row.color : theme.wash }]} />)}</View>
          </View>
        )
      })}
    </Card>
  )
}

/** What this phone saves, how complete that is, and the way to everything that is needed only now and then. */
export function DataScreen() {
  const { model, stored: { files } } = useTraces()
  const theme = useTheme()
  const open = useOpen()
  const { isSample } = model.data
  const problems = files.filter(f => f.problems.length).length
  const go = (to: Href) => () => open(to)
  return (
    <>
      <Stack.Screen options={{ title: 'Data', headerLargeTitle: true }} />
      <Page>
        <SampleNotice inData />
        <Card title={`Saved by this ${PHONE}`} note={`Everything stays on this ${PHONE}.`}>
          <Lines>
            {[
              ...SOURCES.map(source => <SourceRow key={source} source={source} />),
              Platform.OS === 'ios' && <LinkRow key="screen" strong={false} title="Screen time" detail="A shortcut hands it to Traces" onPress={go('/shortcuts')} />,
            ]}
          </Lines>
        </Card>
        {/* Where the button was that began it, because at the top of the page nobody would see it. */}
        <LoadNotice onFiles={go('/files')} />
        {isSample && (
          <Card title="Do you have a Traces folder?" note="Files are read on this device and never uploaded.">
            <Text look="small" tone="soft">If shortcuts or another phone already saved your days, bring them along.</Text>
            <Button wide title="Load Traces folder" onPress={() => { void loadFolder() }} />
          </Card>
        )}
        {!isSample && <Coverage />}
        <Card>
          <Lines>
            {[
              <LinkRow key="files" title="Files" detail={files.length ? `${counted(files.length, 'file')}${problems ? `, ${problems} with a problem` : ''}` : 'Load a folder, or save a copy'} onPress={go('/files')} />,
              !isSample && <LinkRow key="entries" title="Names and notes" detail="What you wrote, and how it is kept" onPress={go('/entries')} />,
              Platform.OS === 'ios' && <LinkRow key="shortcuts" title="Shortcuts" detail="For screen time, sleep and the car" onPress={go('/shortcuts')} />,
              <LinkRow key="settings" title="Settings" detail="Street map" onPress={go('/settings')} />,
            ]}
          </Lines>
        </Card>
        {/* In the app's own green, because privacy is why Traces exists. */}
        <Press onPress={go('/about')} accessibilityLabel={`About Traces. Private by design. Version ${VERSION}`} style={[styles.about, { backgroundColor: theme.card, borderColor: theme.data.places }]} round={24}>
          <Icon name="shield" size={26} color={theme.data.places} />
          <View style={styles.grow}><Text bold>About Traces</Text><Text look="small" tone="soft">Private by design. Version {VERSION}</Text></View>
          <Icon name="forward" size={14} color={theme.soft} />
        </Press>
      </Page>
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  source: { gap: 6, paddingVertical: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  coverage: { gap: 5 },
  cells: { flexDirection: 'row', gap: 2 },
  cell: { flex: 1, height: 14, borderRadius: 3 },
  about: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 17, borderWidth: 1 },
})
