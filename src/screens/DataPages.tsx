import { useState, type ReactNode } from 'react'
import { Alert, Image, Linking, Platform, StyleSheet, View } from 'react-native'
import { countEntries, describeEntries } from '@web/data/entries'
import { formatDay } from '@web/data/dates'
import { setSetting, useSetting } from '@web/data/settings'
import { counted, formatMoment } from '@web/ui/format'
import { forgetEverything, loadFolder, loading, loadSingle, saveCopy } from '../collect/collect'
import { STREETS_NOTE } from '../map/MapParts'
import { forgetStreets } from '../map/streets'
import { useStore } from '../store'
import { useTraces } from '../traces'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Page'
import { Button, Card, Lines } from '../ui/parts'
import { Promises } from '../ui/Promises'
import { Text } from '../ui/Text'
import { Toggle } from '../ui/Toggle'
import { useTheme } from '../ui/theme'
import { VERSION, WEB_APP } from '../version'
import icon from '../../assets/splash.png'
import { LoadNotice } from './Data'

const PHONE = Platform.OS === 'ios' ? 'iPhone' : 'phone'
/** So many files are listed at first. After years there are hundreds. */
const MOST_FILES = 40

/** What went wrong comes first, then loading and copying, and last the list, because it is long. */
export function FilesPage() {
  const { model, stored: { files } } = useTraces()
  const reading = useStore(loading).status === 'reading'
  const [all, setAll] = useState(false)
  const [said, setSaid] = useState<string>()
  const withProblems = files.filter(f => f.problems.length)
  const copy = () => {
    void saveCopy().then(
      name => { if (name) setSaid(`The copy is in the folder you picked, in a new one named ${name}. Another phone with Traces can load it from there.`) },
      (error: unknown) => {
        console.error('The copy could not be saved', error)
        setSaid('The copy could not be saved there. Try another folder.')
      },
    )
  }
  return (
    <Page>
      <LoadNotice />
      {withProblems.length > 0 && (
        <Card title="Files with a problem">
          <Lines>{withProblems.map(f => <View key={f.name} style={styles.file}><Text bold>{f.name}</Text>{f.problems.map(text => <Text key={text} look="small" tone="soft">{text}</Text>)}</View>)}</Lines>
        </Card>
      )}
      <Card title="Load files" note="Files are read on this device and never uploaded. Loading again only adds what is new.">
        <Text look="small" tone="soft">For days that shortcuts on an iPhone or another phone with Traces have saved.</Text>
        <Button wide title="Load Traces folder" disabled={reading} onPress={() => { void loadFolder() }} />
        <Button wide title="Choose single files" disabled={reading} onPress={() => { void loadSingle() }} />
        {files.length > 0 && <Button wide title="Read a folder again" disabled={reading} onPress={() => { void loadFolder(true) }} />}
      </Card>
      {!model.data.isSample && (
        <Card title="Save a copy" note={Platform.OS === 'ios' ? 'Steps stay out of it, because Apple doesn’t allow health data in iCloud. A new iPhone gets them from Health.' : undefined}>
          <Text look="small" tone="soft">Puts everything this {PHONE} has saved by itself into a folder you pick, with your names and notes. The files are plain text. What you loaded from a folder is not in it, so keep that folder.</Text>
          <Button wide title="Save a copy" onPress={copy} />
          {said && <Text look="small" accessibilityLiveRegion="polite">{said}</Text>}
        </Card>
      )}
      <Card title={files.length ? counted(files.length, 'file') : 'Nothing loaded yet'}>
        <Lines>{files.slice(0, all ? undefined : MOST_FILES).map(f => <View key={f.name} style={styles.file} accessible><Text look="small">{f.name}</Text><Text look="note" tone="soft">{f.found}</Text></View>)}</Lines>
        {!all && files.length > MOST_FILES && <Button wide title={`Show all ${files.length}`} onPress={() => setAll(true)} />}
      </Card>
    </Page>
  )
}

export function EntriesPage() {
  const { model, stored: { changedAt, backupAt } } = useTraces()
  const own = model.data.isSample ? undefined : model.data
  const what = own ? describeEntries(own) : ''
  return (
    <Page>
      <Card title="What you wrote">
        <Text look="small" tone="soft">{own && countEntries(own) ? `${what.charAt(0).toUpperCase()}${what.slice(1)}.` : 'Nothing yet. Name places in the Day or Map tab, and write notes about days in the Day tab.'}</Text>
        {changedAt && <Text look="small" tone="soft">Last changed {formatMoment(changedAt)}.</Text>}
      </Card>
      <Card title="How it is kept">
        <Text look="small" tone="soft">
          Traces keeps your names and notes in a file as well, backup.json, and renews it by itself{backupAt ? `, last on ${formatMoment(backupAt)}` : ''}.
          {Platform.OS === 'ios' ? ' It lies in the Files app under On My iPhone › Traces, and it is part of the backup of your iPhone.' : ' Save a copy, on the page Files, puts it into a folder of yours.'}
        </Text>
        <Text look="small" tone="soft">When you load a folder that has such a file, for example on a new {PHONE}, the names and notes in it come back.</Text>
      </Card>
    </Page>
  )
}

export function SettingsPage() {
  const streets = useSetting('streets')
  return (
    <Page>
      <Card title="Street map" note={`${STREETS_NOTE} While this is off, nothing is sent.`}>
        <Toggle label="Show streets on maps" on={streets ?? true} disabled={streets === undefined} onChange={on => { void setSetting('streets', on) }} />
      </Card>
      <Card title={`On your ${PHONE}`}>
        <Text look="small" tone="soft">Dark mode, the size of text{Platform.OS === 'ios' ? ', Reduce Transparency' : ''} and what Traces may use follow the settings of your {PHONE}.</Text>
        <Button wide title="Open settings" onPress={() => { void Linking.openSettings() }} />
      </Card>
    </Page>
  )
}

export function AboutPage() {
  const { model, stored: { files } } = useTraces()
  const theme = useTheme()
  const isReading = useStore(loading).status === 'reading'
  const [state, setState] = useState<'idle' | 'deleting' | 'deleted' | 'failed'>('idle')
  const remove = () => {
    setState('deleting')
    void Promise.all([forgetEverything(), forgetStreets()]).then(() => setState('deleted'), (error: unknown) => {
      console.error('Deleting failed', error)
      setState('failed')
    })
  }
  const own = model.data.isSample ? undefined : model.data
  // The question names what goes, and the buttons say what they do, because nobody reads "OK" as a warning.
  const ask = () => Alert.alert('Delete everything from this device?', `That is the data of ${counted(files.length, 'file')}${own && countEntries(own) ? `, and also ${describeEntries(own)}` : ''}. Places that Traces has saved by itself can’t come back, unless you saved a copy. It also stops saving.`, [
    { text: 'Keep my data', style: 'cancel' },
    { text: 'Delete everything', style: 'destructive', onPress: remove },
  ])
  return (
    <Page>
      <View style={styles.about}>
        <Image source={icon} style={styles.icon} accessibilityElementsHidden importantForAccessibility="no" />
        <Text look="title">Traces</Text>
        <Text>Where the days go.</Text>
        <Text look="small" tone="soft">Version {VERSION}</Text>
        <Text look="note" tone="soft" style={styles.centered}>Up to date with the web app of {formatDay(WEB_APP.date, { day: 'numeric', month: 'long', year: 'numeric' })} ({WEB_APP.commit})</Text>
      </View>
      <Card style={[styles.privacy, { borderColor: theme.data.places }]}>
        <View style={styles.title}><Icon name="shield" size={26} color={theme.data.places} /><Text look="head" accessibilityRole="header">Private by design</Text></View>
        <Text>Traces shows your days only to you.</Text>
        <Promises />
        {Platform.OS === 'ios' && <Text look="note" tone="soft">What your iPhone saved by itself is part of its backup. Your steps are not, and neither is what you loaded from a folder. With Advanced Data Protection on, not even Apple can open that backup in iCloud.</Text>}
      </Card>
      {(own || state === 'deleted') && (
        <Card title="Delete your data">
          <Text look="small" tone="soft" accessibilityLiveRegion="polite">
            {state === 'deleted' ? `Traces deleted everything it had stored on this device, and saves nothing any more.${Platform.OS === 'ios' ? ' A shortcut that hands it something goes on until you turn that off in the Shortcuts app.' : ''}`
              : state === 'failed' ? 'Not everything could be deleted. Close Traces completely, open it again, and try once more.'
                : 'You can take everything off this device at any time. Files in other folders stay as they are.'}
          </Text>
          {isReading && <Text look="small">Wait until your files are read.</Text>}
          {state !== 'deleted' && <Button wide danger title="Delete all data" disabled={state === 'deleting' || isReading} onPress={ask} />}
        </Card>
      )}
    </Page>
  )
}

const Step = ({ number, children }: { number: number; children: ReactNode }) => (
  <View style={styles.step} accessible><Text bold style={styles.number}>{number}</Text><Text style={styles.grow}>{children}</Text></View>
)
const Name = ({ children }: { children: string }) => <Text bold>{children}</Text>

/** What an iPhone keeps from apps, a shortcut can still hand on. */
export function ShortcutsPage() {
  return (
    <Page>
      <Card>
        <Text>Traces saves places, steps and photo places by itself. Two things only the Shortcuts app knows, and it can hand them on.</Text>
        <Button wide title="Open Shortcuts" onPress={() => { void Linking.openURL('shortcuts://') }} />
      </Card>
      <Card title="Screen time" note="The iPhone keeps only about four weeks of screen time, so older days cannot be added later.">
        <Text look="small" tone="soft">If you already have the shortcut Save screen time from the web app, only its last step changes: take out Save File, and put the last step below there.</Text>
        <Step number={1}>In Shortcuts, make a new shortcut and name it <Name>Save screen time</Name>.</Step>
        <Step number={2}><Name>Adjust Date</Name>: subtract 1 day from Current Date. Then <Name>Adjust Date</Name> again: Get Start of Day. Then <Name>Set Variable</Name>: Day.</Step>
        <Step number={3}><Name>Repeat</Name> 24 times. Inside, <Name>Calculate</Name>: Repeat Index - 1, and <Name>Set Variable</Name>: Hour. <Name>Adjust Date</Name>: add Hour hours to Day, and <Name>Set Variable</Name>: From. <Name>Adjust Date</Name>: add 1 hour to From.</Step>
        <Step number={4}>Still inside, <Name>Get App &amp; Website Activity</Name> between From and Adjusted Date, Type: Apps. Then a <Name>Text</Name> of two lines: the word hour with the variable Hour, and below it the App &amp; Website Activity.</Step>
        <Step number={5}>After the repeat, <Name>Combine Text</Name>: Repeat Results, with New Lines.</Step>
        <Step number={6}>Last, the action of Traces, <Name>Save screen time</Name>: the Combined Text, and Day.</Step>
        <Step number={7}>Under Automation, let it run every day at 11:00, without asking.</Step>
      </Card>
      <Card title="Sleep, the car and other moments">
        <Text look="small" tone="soft">Any automation can hand Traces a word, and the Day tab shows it at that time.</Text>
        <Step number={1}>Under Automation, choose when: Sleep, CarPlay, Bluetooth, an alarm, or anything else.</Step>
        <Step number={2}>Add the action of Traces, <Name>Save a moment</Name>.</Step>
        <Step number={3}>Type what happened: <Name>sleep</Name>, <Name>wake up</Name>, <Name>Car connected</Name>, <Name>Car disconnected</Name>, or your own word.</Step>
      </Card>
    </Page>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  file: { paddingVertical: 8, gap: 2 },
  centered: { textAlign: 'center' },
  about: { alignItems: 'center', gap: 4, paddingVertical: 14 },
  icon: { width: 84, height: 84, marginBottom: 8 },
  privacy: { borderWidth: 1, gap: 14 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { flexDirection: 'row', gap: 12 },
  number: { width: 18, textAlign: 'right' },
})
