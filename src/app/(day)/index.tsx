import { useState } from 'react'
import type { DayKey } from '@web/data/types'
import { DayScreen } from '../../screens/Day'
import { useTraces } from '../../traces'

/** Opens on the newest finished day. A chosen day is dropped when newly loaded files do not cover it. */
export default function DayTab() {
  const { model } = useTraces()
  const [chosen, setChosen] = useState<DayKey>()
  const days = model.daysWithData
  const latest = days.at(-1)
  const newest = days.findLast(d => d <= model.lastDay) ?? latest ?? model.lastDay
  const day = chosen && latest && chosen >= days[0]! && chosen <= latest ? chosen : newest
  return <DayScreen day={day} isNewest={day >= newest} latest={latest} onDay={setChosen} />
}
