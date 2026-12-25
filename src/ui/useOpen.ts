import { useRouter, type Href } from 'expo-router'

/** So soon after a page was opened, in milliseconds, another tap still meant the same one. */
const SAME_TAP = 500
let opened = 0

/** Opens a page on top of the one that shows. Two quick taps on a row would otherwise open it twice, and then the way back is twice as long. */
export function useOpen() {
  const router = useRouter()
  return (page: Href) => {
    if (Date.now() - opened < SAME_TAP) return
    opened = Date.now()
    router.push(page)
  }
}
