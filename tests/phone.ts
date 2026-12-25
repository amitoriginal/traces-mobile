// The two parts of React Native that the collecting asks. Everything else of it draws, and no test does that.
export const Platform = { OS: 'ios' }
const listeners = new Set<(state: string) => void>()
export const AppState = {
  addEventListener: (_: 'change', listener: (state: string) => void) => {
    listeners.add(listener)
    return { remove: () => { listeners.delete(listener) } }
  },
  /** Someone leaves the app, or comes back. */
  change: (state: 'active' | 'background') => listeners.forEach(tell => tell(state)),
}
