import { Slider } from '@expo/ui/community/slider'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

const TICK_MS = 100

/** A time that can be moved by hand, or that runs to the end by itself. At its end everything is shown. */
export function useReplay(end: number, step: number) {
  const [minute, setMinute] = useState(end)
  const [playing, setPlaying] = useState(false)
  // Stops by itself at the end, so no timer keeps running in the background.
  const running = playing && minute < end
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setMinute(m => Math.min(end, m + step)), TICK_MS)
    return () => clearInterval(timer)
  }, [running, end, step])
  const moveTo = (to: number) => {
    setPlaying(false)
    setMinute(to)
  }
  /** Goes on from here, or from the beginning once the end is reached. */
  const play = (beginning: number) => {
    if (running) return setPlaying(false)
    if (minute >= end) setMinute(Math.max(0, beginning))
    setPlaying(true)
  }
  return { minute, running, end, moveTo, play }
}

export function Replay({ replay, beginning, what, say }: {
  replay: ReturnType<typeof useReplay>
  /** The first minute with something to see. */
  beginning: number
  /** What is played: a day or a trip. */
  what: 'day' | 'trip'
  say: (minute: number) => string
}) {
  const theme = useTheme()
  const { minute, running, end, moveTo, play } = replay
  const shown = minute < end ? say(minute) : what === 'day' ? 'Whole day' : 'Whole trip'
  return (
    <View style={styles.row}>
      <Press onPress={() => play(beginning)} accessibilityLabel={running ? 'Pause' : `Play the ${what}`} round={TOUCH / 2} style={[styles.play, { backgroundColor: theme.wash }]}>
        <Icon name={running ? 'pause' : 'play'} size={20} color={theme.onWash} />
      </Press>
      <Slider
        key={theme.mode}
        style={styles.slider}
        minimumValue={0}
        maximumValue={end}
        step={5}
        value={minute}
        // The slider also tells when it was moved from here, and that is no hand.
        onValueChange={to => { if (Math.abs(to - minute) >= 5) moveTo(Math.round(to)) }}
        minimumTrackTintColor={theme.tint}
        accessibilityLabel={`${what === 'day' ? 'Time of day' : 'Time of the trip'}, ${shown}`}
      />
      <Text look="small" bold style={styles.time}>{shown}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  play: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  slider: { flex: 1, height: TOUCH },
  time: { minWidth: 76, textAlign: 'right', fontVariant: ['tabular-nums'] },
})
