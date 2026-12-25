import { useSyncExternalStore } from 'react'

/** A value that more than one screen looks at, and that is none of the person's data. */
export function makeStore<T>(first: T) {
  let value = first
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (to: T) => {
      value = to
      listeners.forEach(tell => tell())
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export const useStore = <T>(store: ReturnType<typeof makeStore<T>>) => useSyncExternalStore(store.subscribe, store.get)
