// node scripts/icons.mjs   Puts the drawings of Android's icons that this app uses into src/ui/androidIcons.ts. Which ones that
// are stands in src/ui/Icon.tsx. They come from Google's Material Symbols (Apache License 2.0), through @expo/material-symbols.
import { readFileSync, writeFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const names = [...new Set([...read('../src/ui/Icon.tsx').matchAll(/android: '(\w+)'/g)].map(([, name]) => name))].sort()
const drawing = name => read(`../node_modules/@expo/material-symbols/icons/${name}.xml`).match(/android:pathData="([^"]+)"/)[1]
writeFileSync(new URL('../src/ui/androidIcons.ts', import.meta.url), `// Made by scripts/icons.mjs. Material Symbols by Google, Apache License 2.0.
export const ANDROID_ICONS = {
${names.map(name => `  ${name}: '${drawing(name)}',`).join('\n')}
}
`)
console.log(`${names.length} icons`)
