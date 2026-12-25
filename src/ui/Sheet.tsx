import { BottomSheet, RNHostView } from '@expo/ui'
import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { SIDE } from './theme'

/**
 * The phone's own sheet, which comes up from below. Dragging it down or a tap beside it closes it. It is as large as what is in it, so
 * that gets the width of the screen. Without one, only the narrowest part of it would be left.
 */
export function Sheet({ isOpen, onClose, children }: { isOpen: boolean; onClose: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions()
  return (
    <BottomSheet isPresented={isOpen} onDismiss={onClose} contentPadding={0}>
      <RNHostView matchContents><View style={[styles.inside, { width }]}>{children}</View></RNHostView>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({ inside: { paddingHorizontal: SIDE, paddingTop: 14, paddingBottom: 20 } })
