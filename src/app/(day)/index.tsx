import { Camera, Map } from '@maplibre/maplibre-react-native'
import { GlassView } from 'expo-glass-effect'
import { Stack } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

export default function Day() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentInsetAdjustmentBehavior="never">
        <View style={{ height: 620 }}>
          <Map style={StyleSheet.absoluteFill} mapStyle="https://tiles.openfreemap.org/styles/liberty">
            <Camera initialViewState={{ center: [-9.1393, 38.7223], zoom: 12 }} />
          </Map>
          <GlassView style={{ position: 'absolute', left: 16, right: 16, top: 70, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' }}>
            <Text>Thu, Dec 24, 2026</Text>
          </GlassView>
          <GlassView style={{ position: 'absolute', left: 16, right: 16, bottom: 16, height: 140, borderRadius: 26, padding: 16 }}>
            <Text>Whole day</Text>
          </GlassView>
        </View>
        {Array.from({ length: 30 }, (_, i) => <Text key={i} style={{ padding: 16 }}>Row {i}</Text>)}
      </ScrollView>
    </>
  )
}
