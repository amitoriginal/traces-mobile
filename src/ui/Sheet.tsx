import { BottomSheet, RNHostView } from '@expo/ui'
import type { ReactElement } from 'react'

/** The phone's own sheet, which comes up from below. Dragging it down or a tap beside it closes it. */
export const Sheet = ({ isOpen, onClose, children }: { isOpen: boolean; onClose: () => void; children: ReactElement }) => (
  <BottomSheet isPresented={isOpen} onDismiss={onClose}>
    <RNHostView matchContents>{children}</RNHostView>
  </BottomSheet>
)
