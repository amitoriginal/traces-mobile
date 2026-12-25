import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Keyboard, Platform, View, type KeyboardEvent, type ViewInstance } from 'react-native'

const EVENTS = Platform.OS === 'ios' ? (['keyboardWillShow', 'keyboardWillHide'] as const) : (['keyboardDidShow', 'keyboardDidHide'] as const)

/** How much of a view the keyboard covers, from below, in points. */
export function useKeyboard(view: RefObject<ViewInstance | null>) {
  const [covered, setCovered] = useState(0)
  useEffect(() => {
    const [show, hide] = EVENTS
    const isUp = (top: number, event?: KeyboardEvent) => view.current?.measureInWindow((_x, y, _width, height) => {
      // On an iPhone, everything moves along with the keyboard. Android tells only once it is there.
      if (event && Platform.OS === 'ios') Keyboard.scheduleLayoutAnimation(event)
      setCovered(Math.max(0, Math.round(y + height - top)))
    })
    // It can be up already when a page opens.
    const now = Keyboard.metrics()
    if (now) isUp(now.screenY)
    const listeners = [
      Keyboard.addListener(show, event => isUp(event.endCoordinates.screenY, event)),
      Keyboard.addListener(hide, event => {
        if (Platform.OS === 'ios') Keyboard.scheduleLayoutAnimation(event)
        setCovered(0)
      }),
    ]
    return () => listeners.forEach(listener => listener.remove())
  }, [view])
  return covered
}

/**
 * Keeps what is written in sight while someone types. An iPhone's lists do that by themselves. On Android the keyboard simply lies
 * over the app, so the list ends above it, and then Android moves the field into sight.
 */
export function AboveKeyboard({ children }: { children: ReactNode }) {
  const view = useRef<ViewInstance>(null)
  const covered = useKeyboard(view)
  return <View ref={view} style={{ flex: 1, paddingBottom: Platform.OS === 'android' ? covered : 0 }}>{children}</View>
}
