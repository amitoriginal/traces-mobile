import { useEffect, useState } from 'react'
import { watch } from './changes'

/**
 * Stands in for `dexie-react-hooks`, with which the web app's screens notice that something was stored. Gives an answer from the
 * storage, and a new one whenever something changes that it read. Undefined until the first one is there.
 */
export function useLiveQuery<T>(ask: () => Promise<T>, on: unknown[]): T | undefined {
  const [answer, setAnswer] = useState<{ value: T }>()
  // oxlint-disable-next-line react/exhaustive-deps -- the caller says what the question depends on, as with Dexie
  useEffect(() => watch(ask, value => setAnswer({ value })), on)
  return answer?.value
}
