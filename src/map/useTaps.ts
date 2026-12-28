import { useState } from 'react'
import { Platform } from 'react-native'
import { oneAnswer } from './touch'

/** Lets each tap on a map and on what stands there be answered once. Android tells about it only once by itself. */
export function useTaps() {
  const [taps] = useState(oneAnswer)
  return {
    begin: () => taps.begin(performance.now()),
    moved: taps.moved,
    /** Asked before anything else, because it also remembers that this tap has its answer now. */
    isFirst: () => Platform.OS !== 'ios' || taps.isFirst(performance.now()),
  }
}
