import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router'
import { NativeTabs } from 'expo-router/native-tabs'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { keepTakingIn } from '../collect/collect'
import { TracesProvider } from '../traces'
import { useTheme } from '../ui/theme'
import { Welcome } from '../ui/Welcome'

/** On an iPhone, a map runs on below the glass of the bars. On Android the bar of the tabs is solid, so everything ends above it. */
const TO_THE_EDGE = Platform.OS === 'ios'

// The picture stays until there is something to see, so no empty screen flashes up.
void SplashScreen.preventAutoHideAsync()

/** What the router draws by itself, such as the titles of pages. It only knows light, unless it is told. */
function useTitles() {
  const theme = useTheme()
  const base = theme.dark ? DarkTheme : DefaultTheme
  return { ...base, colors: { ...base.colors, primary: theme.tint, background: theme.page, card: theme.page, text: theme.ink, border: theme.line } } as typeof base
}

export default function RootLayout() {
  const titles = useTitles()
  useEffect(keepTakingIn, [])
  return (
    <ThemeProvider value={titles}>
      <TracesProvider onReady={SplashScreen.hide}>
        <StatusBar style="auto" />
        <NativeTabs>
          <NativeTabs.Trigger name="(day)" disableAutomaticContentInsets={TO_THE_EDGE}>
            <NativeTabs.Trigger.Icon sf="clock.fill" md="schedule" />
            <NativeTabs.Trigger.Label>Day</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="(diary)">
            <NativeTabs.Trigger.Icon sf="book.closed.fill" md="menu_book" />
            <NativeTabs.Trigger.Label>Diary</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="(map)" disableAutomaticContentInsets={TO_THE_EDGE}>
            <NativeTabs.Trigger.Icon sf="map.fill" md="map" />
            <NativeTabs.Trigger.Label>Map</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="(trends)">
            <NativeTabs.Trigger.Icon sf="chart.bar.fill" md="bar_chart" />
            <NativeTabs.Trigger.Label>Trends</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="(data)">
            <NativeTabs.Trigger.Icon sf="folder.fill" md="folder" />
            <NativeTabs.Trigger.Label>Data</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        </NativeTabs>
        <Welcome />
      </TracesProvider>
    </ThemeProvider>
  )
}
