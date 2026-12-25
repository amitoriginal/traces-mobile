import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AppState, ScrollView, StyleSheet } from 'react-native'
import { toDayKey } from '@web/data/dates'
import { readStored, type Stored } from '@web/data/db'
import type { DayKey } from '@web/data/types'
import { useDataset, useModel, type Model } from '@web/model'
import { useLiveQuery } from './storage/live'
import { Card } from './ui/parts'
import { Text } from './ui/Text'
import { SIDE, useTheme } from './ui/theme'

export interface Traces {
  model: Model
  /** What is stored next to the data: files, backups, places that need no name. */
  stored: Stored
  today: DayKey
}
const TracesHere = createContext<Traces | undefined>(undefined)

/** Everything that the screens show. It is worked out once for the whole app. */
export const useTraces = () => {
  const traces = useContext(TracesHere)
  if (!traces) throw new Error('Only the screens inside of TracesProvider have data')
  return traces
}

/** Today's date, checked again whenever the app comes back to the screen, because it can stay open past midnight. */
const useToday = () => useSyncExternalStore(
  notify => {
    const listener = AppState.addEventListener('change', notify)
    return () => listener.remove()
  },
  () => toDayKey(new Date()),
)

/** After so long, someone who sees nothing needs an explanation. */
const PATIENCE = 8000
function useStuck(isWaiting: boolean) {
  const [isLong, setLong] = useState(false)
  useEffect(() => {
    if (!isWaiting) return
    const timer = setTimeout(setLong, PATIENCE, true)
    return () => clearTimeout(timer)
  }, [isWaiting])
  return isWaiting && isLong
}

function Message({ title, children }: { title: string; children: string }) {
  const theme = useTheme()
  return (
    <ScrollView style={{ backgroundColor: theme.page }} contentContainerStyle={styles.message}>
      <Card title={title}><Text>{children}</Text></Card>
    </ScrollView>
  )
}

/** Reads what is stored and hands it to all screens. `onReady` tells that there is something to see, or to say. */
export function TracesProvider({ onReady, children }: { onReady: () => void; children: ReactNode }) {
  const dataset = useDataset()
  const stored = useLiveQuery(() => readStored().catch((error: unknown): Stored => {
    console.error('What is stored could not be read', error)
    return { files: [], filesGone: false, skipped: [], failed: true }
  }), [])
  const today = useToday()
  const model = useModel(dataset, undefined, today)
  const hasFailed = dataset.failed || stored?.failed === true
  const isStuck = useStuck(!hasFailed && (!model || !stored))
  const isReady = hasFailed || isStuck || (model !== undefined && stored !== undefined)
  useEffect(() => { if (isReady) onReady() }, [isReady, onReady])

  if (hasFailed) return <Message title="Traces could not open its storage">Nothing was deleted. Close Traces completely and open it again. If this page comes back, check that the phone has free space, or restart it.</Message>
  if (model && stored) return <TracesHere value={{ model, stored, today }}>{children}</TracesHere>
  return isStuck ? <Message title="Still opening">The storage on this phone does not answer yet. Nothing was deleted. Close Traces completely, then open it again.</Message> : null
}

const styles = StyleSheet.create({
  message: { flexGrow: 1, justifyContent: 'center', padding: SIDE },
})
