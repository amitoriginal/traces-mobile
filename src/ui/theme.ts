import { Color } from 'expo-router'
import { Platform, useColorScheme, type ColorValue, type TextStyle } from 'react-native'

/** What is drawn in charts and on maps, the same on both systems. The names say what each color stands for. */
const DATA_LIGHT = {
  steps: '#257de0', stepsLine: '#004183', screen: '#e6651f', screenLine: '#853200', places: '#079e7f', events: '#6a4ce2', photos: '#bc8005', moments: '#a03a8c',
  home: '#cf3f6f', city: '#1a8fa8', third: '#7d8a12', way: '#6f6f76', away: '#2b2b2e', heat: ['#4a95f2', '#1c76d8', '#015bba', '#084591', '#0a2f66'],
  axis: '#c2c2c2', water: '#eef2f6', land: '#ffffff', border: '#c9d1d9', onMap: '#ffffff',
}
type DataColors = typeof DATA_LIGHT
const DATA_DARK: DataColors = {
  steps: '#338ced', stepsLine: '#c7e0ff', screen: '#e76624', screenLine: '#ffcab5', places: '#00a888', events: '#9887ef', photos: '#d28e05', moments: '#c765b4',
  home: '#e8537f', city: '#2fa3bd', third: '#98a32c', way: '#9a9aa1', away: '#ececf0', heat: ['#2765ba', '#2c83e6', '#5ba4ff', '#96c5fe', '#d3e6fe'],
  axis: '#474747', water: '#10161c', land: '#1f2327', border: '#3b434b', onMap: '#1b1b1e',
}

/** What everything else is drawn in. Android takes these from the wallpaper, as its own apps do. */
interface SurfaceColors {
  page: ColorValue
  card: ColorValue
  ink: ColorValue
  /** For what matters less. Still readable, at 4.5:1. */
  soft: ColorValue
  line: ColorValue
  /** The empty part of a chart, as for a day without data. */
  empty: ColorValue
  /** Behind something small that can be pressed, and behind the empty part of a bar. */
  wash: ColorValue
  onWash: ColorValue
  tint: ColorValue
  onTint: ColorValue
  good: ColorValue
  critical: ColorValue
}
const IOS_LIGHT: SurfaceColors = {
  page: '#f2f2f7', card: '#ffffff', ink: '#191919', soft: '#666666', line: '#e7e7e7', empty: '#ededf0', wash: 'rgba(118, 118, 128, 0.13)', onWash: '#191919',
  tint: '#006cdb', onTint: '#ffffff', good: '#006c10', critical: '#c0242a',
}
const IOS_DARK: SurfaceColors = {
  page: '#000000', card: '#1c1c1e', ink: '#efefef', soft: '#9c9ca1', line: '#303033', empty: '#2c2c2f', wash: 'rgba(118, 118, 128, 0.24)', onWash: '#efefef',
  tint: '#4ba3ff', onTint: '#00203f', good: '#4cc25c', critical: '#ff6b6f',
}
const { dynamic } = Color.android
/**
 * Each of them is looked up for how the phone is right now, light or dark. In the dark, cards are about as dark as on an iPhone, because what
 * is drawn in charts is the same on both, and on Android's lighter gray the darkest of it would be too close to the card.
 */
const android = (dark: boolean): SurfaceColors => ({
  page: dark ? dynamic.surfaceContainerLowest : dynamic.surfaceContainer, card: dark ? dynamic.surfaceContainerLow : dynamic.surfaceBright,
  ink: dynamic.onSurface, soft: dynamic.onSurfaceVariant, line: dynamic.outlineVariant, empty: dynamic.surfaceContainerHighest,
  wash: dynamic.secondaryContainer, onWash: dynamic.onSecondaryContainer, tint: dynamic.primary, onTint: dynamic.onPrimary, good: dynamic.tertiary, critical: dynamic.error,
})

export interface Theme extends SurfaceColors {
  dark: boolean
  /**
   * The key of every part that Android draws by itself. A phone can turn dark while the app is open, and Android doesn't tell those that
   * are out of sight in another tab. So they are made again, or their words would stay dark on what is dark now.
   */
  mode: 'light' | 'dark'
  data: DataColors
}

/** Made when they are first needed, because Android only names the colors of the mode it is in. */
const themes: { light?: Theme; dark?: Theme } = {}
const themeOf = (dark: boolean) => (themes[dark ? 'dark' : 'light'] ??= dark
  ? { ...(Platform.OS === 'ios' ? IOS_DARK : android(dark)), dark, mode: 'dark', data: DATA_DARK }
  : { ...(Platform.OS === 'ios' ? IOS_LIGHT : android(dark)), dark, mode: 'light', data: DATA_LIGHT })

/** The colors for now. A screen that uses them is drawn again when the phone turns dark. */
export const useTheme = (): Theme => themeOf(useColorScheme() === 'dark')

/** The sizes of text, as each system names them. All of them grow with the size that is set on the phone. */
export const LOOKS = Platform.select({
  ios: {
    huge: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4 },
    title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
    head: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
    body: { fontSize: 17, lineHeight: 22 },
    small: { fontSize: 15, lineHeight: 20 },
    note: { fontSize: 13, lineHeight: 18 },
    tiny: { fontSize: 11, lineHeight: 13 },
  },
  default: {
    huge: { fontSize: 36, lineHeight: 44, fontWeight: '500' },
    title: { fontSize: 22, lineHeight: 28, fontWeight: '500' },
    head: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
    body: { fontSize: 16, lineHeight: 24 },
    small: { fontSize: 14, lineHeight: 20 },
    note: { fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
    tiny: { fontSize: 11, lineHeight: 16 },
  },
}) satisfies Record<string, TextStyle>
export type Look = keyof typeof LOOKS

/** Free space at the sides of a page, between cards and inside of them. */
export const SIDE = 16
export const GAP = 14
export const INSIDE = 17
export const ROUND = Platform.OS === 'ios' ? 26 : 24
/** The least that a finger needs. */
export const TOUCH = Platform.OS === 'ios' ? 44 : 48
