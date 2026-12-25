import type { ReactNode, Ref } from 'react'
import { Platform, ScrollView, StyleSheet, type ScrollViewInstance, type ScrollViewProps } from 'react-native'
import { GAP, SIDE, useTheme } from './theme'

/** A page of cards below the title bar of the phone. On an iPhone, it runs on below the glass of the bars. */
export function Page({ ref, children, style, ...rest }: ScrollViewProps & { ref?: Ref<ScrollViewInstance>; children: ReactNode }) {
  const theme = useTheme()
  return (
    <ScrollView
      ref={ref}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      style={[{ backgroundColor: theme.page }, style]}
      contentContainerStyle={styles.cards}
      {...rest}
    >
      {children}
    </ScrollView>
  )
}

/** What a page with a map holds below it. */
export const cardsBelow = { paddingHorizontal: SIDE, paddingTop: GAP, gap: GAP }

const styles = StyleSheet.create({
  cards: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 28, gap: GAP },
})
