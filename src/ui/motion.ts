import { AccessibilityInfo } from 'react-native'

let isCalm = false
void AccessibilityInfo.isReduceMotionEnabled().then(now => { isCalm = now }, () => {})
AccessibilityInfo.addEventListener('reduceMotionChanged', now => { isCalm = now })

/** Whether someone asked their phone for less motion, because it makes them dizzy. A map then jumps and doesn't fly. */
export const wantsCalm = () => isCalm
