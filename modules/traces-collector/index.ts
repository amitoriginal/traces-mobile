import { requireNativeModule, type NativeModule } from 'expo'

export type Source = 'places' | 'steps' | 'photos' | 'screen'
/** `partly`: places only while the app is open, or only some of the photos. `rough`: places are off by kilometers. `unavailable`: this phone can't give it. */
export type Access = 'granted' | 'partly' | 'rough' | 'denied' | 'unasked' | 'unavailable'
export interface StepsOfDay { date: string; steps?: number; metres?: number; floors?: number }

declare class TracesCollector extends NativeModule<{ change: () => void }> {
  /** Where the files lie that the phone writes by itself, as an address. */
  readonly folder: string
  /** Where the app keeps its storage, as a path. On an iPhone it stays out of the backup, because Apple allows no health data there. */
  readonly storage: string
  access(source: Source): Promise<Access>
  /** Shows the phone's own question, or its settings where it asks no more. What was answered is in `access` afterwards. */
  ask(source: Source): Promise<void>
  /** Whether someone has turned a source on. The switches lie in the native part, because it also runs while the app is closed. */
  isOn(source: Source): boolean
  /** What the phone does by itself, also while the app is closed, begins and ends with this. */
  turn(source: Source, on: boolean): Promise<void>
  /** Saves where the phone is now, if places are saved at all. */
  savePlaceNow(): Promise<void>
  /** Both in milliseconds. */
  readSteps(from: number, to: number): Promise<StepsOfDay[]>
  /** A line for each photo with a place, as in a photos file, of those that came to the phone since a moment, in milliseconds. */
  readPhotos(since: number): Promise<string[]>
  /** Only on Android. Writes a file for each day that is over and has none yet. */
  saveScreenTime?(): Promise<void>
}

/** What Traces collects by itself, in Swift and Kotlin. */
export default requireNativeModule<TracesCollector>('TracesCollector')
