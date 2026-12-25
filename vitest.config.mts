import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Two tests of the web app are about what its older versions left behind in a browser. No phone ever had that. */
const ONLY_IN_A_BROWSER = ['keeps everything else when the table of hidden days goes', 'deletes what the app kept under its old name too']

export default defineConfig({
  resolve: {
    // The same as `paths` in tsconfig.json, which Expo follows.
    alias: [
      { find: /^@web\//, replacement: here('web/src/') },
      { find: /^dexie$/, replacement: here('src/storage/dexie.ts') },
      { find: /^dexie-react-hooks$/, replacement: here('src/storage/live.ts') },
      { find: /^fake-indexeddb\/auto$/, replacement: here('tests/nothing.ts') },
      { find: /^expo-sqlite$/, replacement: here('tests/sqlite.ts') },
      { find: /^.*\/modules\/traces-collector$/, replacement: here('tests/collector.ts') },
      { find: /^expo-file-system$/, replacement: here('tests/files.ts') },
      { find: /^react-native$/, replacement: here('tests/phone.ts') },
    ],
  },
  test: {
    include: ['tests/**/*.test.ts', 'web/tests/**/*.test.ts'],
    testNamePattern: new RegExp(`^(?!.*(${ONLY_IN_A_BROWSER.join('|')}))`),
    testTimeout: 60_000,
  },
})
