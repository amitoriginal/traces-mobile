import { useRouter, type Href } from 'expo-router'

/** So soon after a page was opened, in milliseconds, another tap still meant the same one. */
const SAME_TAP = 500
/** By a clock that nobody sets. After a change of the phone's time, no page would open for as long as that was. */
let opened = -Infinity

/** Opens a page on top of the one that shows. Two quick taps on a row would otherwise open it twice, and then the way back is twice as long. */
export function useOpen() {
  const router = useRouter()
  return (page: Href) => {
    if (performance.now() - opened < SAME_TAP) return
    opened = performance.now()
    router.push(page)
  }
}
