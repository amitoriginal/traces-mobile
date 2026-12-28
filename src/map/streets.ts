import { OfflineManager } from '@maplibre/maplibre-react-native'
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec'
import { Asset } from 'expo-asset'
import { File, Paths } from 'expo-file-system'
import { useEffect, useMemo } from 'react'
import { useSetting } from '@web/data/settings'
import { makeStore, useStore } from '../store'
import { useTheme } from '../ui/theme'
import worldFile from '../../assets/world.geojson'
import { outlineStyle, STREETS_HOST, streetStyle, type Streets } from './style'

const TIMEOUT = 8000

/** What all maps are drawn from. They share it, so one that opens later has it at once. */
const known = makeStore<{
  /** Where the outlines of the countries lie on the phone, for the map to read them from. Empty when they can't be put there. */
  world?: string
  streets?: Streets
  /** The map service could not be reached the last time. */
  failed: boolean
}>({ failed: false })

let unpacking: Promise<void> | undefined
/** The outlines come with the app. When the phone has no room to unpack them, the next map tries again. */
const findWorld = () => (unpacking ??= Asset.fromModule(worldFile).downloadAsync().then(asset => asset.localUri!, (error: unknown) => {
  console.warn('The outlines of the countries could not be unpacked', error)
  unpacking = undefined
  return ''
}).then(world => known.set({ ...known.get(), world })))

const ask = async (path: string) => {
  // The phone keeps answers for up to a day, and would give an old one without a connection. Then nothing would say that streets can be missing.
  const response = await fetch(STREETS_HOST + path, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(TIMEOUT) })
  if (!response.ok) throw new Error(`The street map answered ${response.status}`)
  return response.json()
}
/** The last street map that came through. Together with the parts that the map library keeps, streets seen before show offline too. */
const kept = () => new File(Paths.cache, 'streets.json')

async function loadStreets(): Promise<{ streets?: Streets; failed: boolean }> {
  try {
    const [style, tiles] = await Promise.all([ask('styles/liberty'), ask('planet')])
    const streets: Streets = { style, tiles: { tiles: tiles.tiles, minzoom: tiles.minzoom, maxzoom: tiles.maxzoom } }
    // Only a good one takes the place of the last.
    streetStyle(streets, '')
    kept().write(JSON.stringify(streets))
    return { streets, failed: false }
  } catch (error) {
    console.warn('The street map could not be reached', error)
    // What someone sees then may have holes, so the map says that there is no connection.
    return { streets: known.get().streets ?? await readKept(), failed: true }
  }
}
async function readKept(): Promise<Streets | undefined> {
  try {
    return kept().exists ? JSON.parse(await kept().text()) as Streets : undefined
  } catch (error) {
    // The app can be closed while it writes the file. The outlines still show then.
    console.warn('The last street map could not be read', error)
    return undefined
  }
}

let asking: Promise<void> | undefined
/** Asks for the street map, unless it is there already. */
export function askForStreets(): Promise<void> {
  const { streets, failed } = known.get()
  if (streets && !failed) return Promise.resolve()
  return (asking ??= loadStreets().then(found => known.set({ ...known.get(), ...found })).finally(() => { asking = undefined }))
}

/** How the street map is doing, for what stands on a map. */
export function useStreets() {
  const wanted = useSetting('streets')
  const { streets, failed } = useStore(known)
  return {
    /** Streets are drawn now, maybe those that the phone still has. */
    drawn: Boolean(wanted && streets),
    /** They are switched on, but the map service can't be reached. */
    unavailable: Boolean(wanted && failed),
  }
}

/**
 * What a map is drawn with now, and whether it surely has streets everywhere, which then name the cities. Nothing is asked from the map service before it is known that streets
 * are switched on.
 */
export function useDrawing(): { style?: StyleSpecification; streets: boolean; complete: boolean } {
  const theme = useTheme()
  const wanted = useSetting('streets')
  const { world, streets, failed } = useStore(known)
  useEffect(() => { if (!known.get().world) void findWorld() }, [])
  useEffect(() => { if (wanted) void askForStreets() }, [wanted])
  const shown = wanted ? streets : undefined
  // The countries show at once, and the streets come on top of them.
  const style = useMemo(() => (world === undefined || wanted === undefined ? undefined : shown ? streetStyle(shown, world) : outlineStyle(world, theme)), [world, wanted, shown, theme])
  return { style, streets: shown !== undefined, complete: shown !== undefined && !failed }
}

/** The library keeps the parts of the map that were looked at, and those say where someone was interested in. */
export const forgetStreets = () => OfflineManager.clearAmbientCache()
