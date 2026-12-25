import { Text as NativeText, type TextProps } from 'react-native'
import { LOOKS, useTheme, type Look } from './theme'

type Tone = 'ink' | 'soft' | 'tint' | 'good' | 'critical'

/** Text in one of the sizes of the phone. A number and its unit never part, because the rules write a space that doesn't break. */
export function Text({ look = 'body', tone = 'ink', bold = false, style, ...rest }: TextProps & { look?: Look; tone?: Tone; bold?: boolean }) {
  const theme = useTheme()
  return <NativeText {...rest} style={[LOOKS[look], { color: theme[tone] }, bold && { fontWeight: '600' }, style]} />
}
