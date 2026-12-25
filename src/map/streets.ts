import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec'
import { Asset } from 'expo-asset'
import { File, Paths } from 'expo-file-system'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { useSetting } from '@web/data/settings'
import { useTheme } from '../ui/theme'
import worldFile from '../../assets/world.geojson'
import { outlineStyle, STREETS_HOST, streetStyle, type Streets } from './style'

const TIMEOUT = 8000

/** Where the outlines of the countries lie on the phone. The map reads them from there. */
let world: Promise<string> | undefined
const worldOnPhone = () => (world ??= Asset.fromModule(worldFile).downloadAsync().then(asset => asset.localUri!))

const ask = async (path: string) => {
  const response = await fetch(STREETS_HOST + path, { signal: AbortSignal.timeout(TIMEOUT) })
  if (!response.ok) throw new Error(`The street map answered ${response.status}`)
  return response.json()
}
/** The last street map that came through. Together with the parts the map library keeps, streets seen before show offline too. */
const kept = () => new File(Paths.cache, 'streets.json')

async function loadStreets(): Promise<Streets> {
  try {
    const [style, tiles] = await Promise.all([ask('styles/liberty'), ask('planet')])
    const streets: Streets = { style, tiles: { tiles: tiles.tiles, minzoom: tiles.minzoom, maxzoom: tiles.maxzoom } }
    // Only a good one takes the place of the last.
    streetStyle(streets, '')
    kept().write(JSON.stringify(streets))
    return streets
  } catch (error) {
    if (kept().exists) return JSON.parse(await kept().text())
    throw error
  }
}

let streets: Promise<Streets> | undefined
/** Asked once while the app is open, and again after it failed. */
const streetsOnce = () => (streets ??= loadStreets().catch(error => { streets = undefined; throw error }))

export interface Drawing {
  style?: StyleSpecification
  /** Whether streets are shown, or would be with a connection. */
  streets: boolean
  /** They are switched on, but the map service could not be reached. */
  unavailable: boolean
  retry: () => void
}

/** What a map is drawn with now. Nothing is asked from the map service before it is known that streets are switched on. */
export function useDrawing(): Drawing {
  const theme = useTheme()
  const wanted = useSetting('streets')
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ world: string; streets?: StyleSpecification; failed: boolean }>()
  useEffect(() => {
    if (wanted === undefined) return
    let closed = false
    const draw = async () => {
      const at = await worldOnPhone()
      // The countries show at once, and the streets come on top of them.
      if (!closed) setAnswer(now => ({ world: at, streets: wanted ? now?.streets : undefined, failed: false }))
      if (!wanted) return
      try {
        const style = streetStyle(await streetsOnce(), at)
        if (!closed) setAnswer({ world: at, streets: style, failed: false })
      } catch (error) {
        console.warn('The street map could not be reached, so outlines are shown', error)
        if (!closed) setAnswer(now => ({ world: at, streets: now?.streets, failed: !now?.streets }))
      }
    }
    void draw()
    return () => { closed = true }
  }, [wanted, attempt])
  // Whoever comes back to the app may have a connection again.
  const failed = answer?.failed ?? false
  useEffect(() => {
    if (!failed) return
    const listener = AppState.addEventListener('change', state => { if (state === 'active') setAttempt(n => n + 1) })
    return () => listener.remove()
  }, [failed])
  return {
    style: answer && (answer.streets ?? outlineStyle(answer.world, theme)),
    streets: Boolean(answer?.streets),
    unavailable: failed,
    retry: () => setAttempt(n => n + 1),
  }
}
