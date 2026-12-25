import { Stack } from 'expo-router'
import { ScrollView, Text } from 'react-native'

export default function Screen() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ title: 'trends', headerLargeTitle: true, headerTransparent: true }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="calendar">
          <Stack.Toolbar.Label>90 days</Stack.Toolbar.Label>
          <Stack.Toolbar.MenuAction isOn onPress={() => {}}>90 days</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction onPress={() => {}}>1 year</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Text>trends</Text>
    </ScrollView>
  )
}
