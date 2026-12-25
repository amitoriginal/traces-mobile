/**
 * Stands in for `dexie-react-hooks`, with which the web app's screens notice that something was stored. No screen here shows stored
 * data yet, so this comes together with the storage, in step 4 of the plan.
 */
export function useLiveQuery<T>(_ask: () => Promise<T>, _on: unknown[]): T | undefined {
  throw new Error('No screen can listen to the storage yet')
}
