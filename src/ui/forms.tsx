import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { KIND_NAMES, KINDS, NAME_LENGTH, nameWithKind, NOTE_LENGTH } from '@web/data/entries'
import type { PlaceKind } from '@web/data/types'
import { Button } from './parts'
import { Pick } from './Pick'
import { Text } from './Text'
import { LOOKS, TOUCH, useTheme } from './theme'

type KindChoice = PlaceKind | 'none'
const KIND_OPTIONS: [KindChoice, string][] = [['none', 'None'], ...KINDS.map((k): [KindChoice, string] => [k, KIND_NAMES[k]])]

function Field({ style, ...rest }: TextInputProps) {
  const theme = useTheme()
  return <TextInput {...rest} placeholderTextColor={theme.soft} style={[LOOKS.body, styles.field, { color: theme.ink, backgroundColor: theme.wash }, style]} />
}

export const NotStored = () => <Text look="small" tone="critical" accessibilityLiveRegion="polite">This could not be stored. Check that the phone has free space, then try again.</Text>

/** Calls `keep` when the form is left and when the app is put away, because a phone may close it there without a word. */
function useKeeping(keep: () => Promise<void>) {
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') void keep() })
    return () => {
      listener.remove()
      void keep()
    }
  }, [keep])
}

/**
 * A name, which needs Save, and for a single place also what kind of place it is, which saves as soon as it is picked, like
 * Mark the day. An empty name changes nothing. A kind alone is enough: the place is then called by its kind.
 */
export function NameForm({ current, currentKind, withKind = false, placeholder = 'Home, work, gym…', label = 'Name', focus = true, keep = false, onSave, onDone }: {
  current: string
  currentKind?: PlaceKind
  withKind?: boolean
  placeholder?: string
  label?: string
  /** Whether the keyboard comes up right away. Not where the map has to be seen first. */
  focus?: boolean
  /** Whether a typed name is also saved when the form is left. In a row of places, the arrow to the next one means done. */
  keep?: boolean
  onSave: (name: string, kind?: PlaceKind) => Promise<void>
  onDone: () => void
}) {
  const [typed, setTyped] = useState(current)
  const [kind, setKind] = useState(currentKind)
  /** The place's own name, or empty while it is only called by its kind. A field that was cleared falls back to it. */
  const [own, setOwn] = useState(current)
  const [failed, setFailed] = useState(false)
  const latest = useRef({ name: '', kind, onSave })
  useEffect(() => { latest.current = { name: keep && typed.trim() !== own ? typed.trim() : '', kind, onSave } })
  /** Stores a name, and only then takes `ownAfter` for the place's own one. So what could not be stored is tried again. */
  const store = useCallback(async (name: string, ofKind?: PlaceKind, ownAfter = name) => {
    // The page can leave this form before everything is stored, and then nothing is left to keep.
    const { name: waiting, onSave: save } = latest.current
    latest.current.name = ''
    try {
      await save(name, ofKind)
      setOwn(ownAfter)
      setFailed(false)
      return true
    } catch (error) {
      console.error('The name could not be stored', error)
      latest.current.name = waiting
      setFailed(true)
      return false
    }
  }, [])
  const keepName = useCallback(async () => {
    const { name, kind: ofKind } = latest.current
    if (name) await store(name, ofKind)
  }, [store])
  useKeeping(keepName)

  const save = async () => {
    const name = typed.trim() || (kind ? KIND_NAMES[kind] : '')
    if (!name || await store(name, kind)) onDone()
  }
  const pickKind = async (after: PlaceKind | undefined) => {
    // A name that is typed but not saved yet is saved along with the kind, so it isn't lost when the person leaves.
    const before = typed.trim() || own
    const name = nameWithKind(before, kind, after)
    setKind(after)
    if (typed.trim()) setTyped(name)
    // A place that is only called by its kind still has no name of its own, so None takes that name away again.
    if (!await store(name, after, before ? name : '')) setKind(kind)
  }
  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <Field value={typed} onChangeText={setTyped} placeholder={placeholder} accessibilityLabel={label} maxLength={NAME_LENGTH} autoFocus={focus} returnKeyType="done" onSubmitEditing={() => { void save() }} style={styles.grow} />
        <Button title="Save" onPress={() => { void save() }} />
      </View>
      {withKind && (
        <View style={styles.kind}>
          <Text look="small" tone="soft" style={styles.grow}>Kind of place</Text>
          <Pick label="Kind of place" options={KIND_OPTIONS} value={kind ?? 'none'} onChange={next => { void pickKind(next === 'none' ? undefined : next) }} />
        </View>
      )}
      {failed && <NotStored />}
    </View>
  )
}

/**
 * A few lines about a day. Saving an empty note removes it. What was typed is also saved when the person leaves the field or the
 * page, or puts the app away. Only Cancel throws it away.
 */
export function NoteForm({ current, onSave, onDone }: { current: string; onSave: (note: string) => Promise<void>; onDone: () => void }) {
  const [typed, setTyped] = useState(current)
  // What Cancel brings back. Once something was kept on the way, `current` is already that.
  const [before] = useState(current)
  const [failed, setFailed] = useState(false)
  const latest = useRef({ typed: current, saved: current, saving: Promise.resolve(), closed: false, onSave })
  useEffect(() => { Object.assign(latest.current, { typed, onSave }) })
  /** Done once everything is stored, also what an earlier call is still writing. */
  const keep = useCallback(() => {
    const note = latest.current
    if (!note.closed && note.typed !== note.saved) {
      const stored = note.saved
      note.saved = note.typed
      // What could not be stored isn't saved, so the next try writes it again.
      note.saving = note.onSave(note.typed).then(() => setFailed(false), (error: unknown) => {
        console.error('The note could not be stored', error)
        note.saved = stored
        setFailed(true)
      })
    }
    return note.saving
  }, [])
  useKeeping(keep)
  const close = async (note: string) => {
    const form = latest.current
    // Said first, because the page can be drawn again before the form is gone, and nothing may be saved after Cancel.
    form.closed = true
    try {
      // What the field saved when it was left comes first, and then this. Nobody sees the older note in between.
      await form.saving
      if (note !== form.saved) await onSave(note)
      onDone()
    } catch (error) {
      console.error('The note could not be stored', error)
      form.closed = false
      setFailed(true)
    }
  }
  return (
    <View style={styles.form}>
      {/* Above the field, because the keyboard would hide what is below it. */}
      <View style={[styles.row, styles.apart]}>
        <Button title="Cancel" onPress={() => { void close(before) }} />
        <Button title="Save" onPress={() => { void close(typed) }} />
      </View>
      <Field value={typed} onChangeText={setTyped} onBlur={() => { void keep() }} placeholder="What made this day different?" accessibilityLabel="Note" maxLength={NOTE_LENGTH} multiline autoFocus style={styles.note} />
      {failed && <NotStored />}
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  apart: { justifyContent: 'space-between' },
  kind: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  field: { minHeight: TOUCH + 6, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  note: { minHeight: 104, textAlignVertical: 'top' },
})
