import { Directory, File, Paths } from 'expo-file-system'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { loadFiles } from '@web/data/db'
import { Page } from '../ui/Page'
import { Card } from '../ui/parts'
import { Text } from '../ui/Text'
import { linesOfFiles, linesOfPerson, measure } from './lines'

/** The made-up files that ship with the web app's repository. */
const madeUp = () => {
  const files = require.context('../../web/test-data/Traces', false, /\.(txt|json)$/)
  return files.keys().sort().map(key => {
    const file: { default?: string } | object = files(key)
    // A text file is a module with its text, and a JSON file the object itself.
    const text = 'default' in file && typeof file.default === 'string' ? file.default : JSON.stringify(file)
    return { name: key.replace('./', ''), text }
  })
}

/**
 * Only in builds for tests, see .github/workflows/iphone.yml. It works out the made-up people with the engine of the phone and
 * writes the result into files, which scripts/look holds against tests/expected. With `own`, it only stores the made-up files, so
 * the tests can go on as someone with days of their own. Whatever was stored before is gone.
 */
export function CheckPage() {
  const { own } = useLocalSearchParams<{ own?: string }>()
  const [said, setSaid] = useState('Working…')
  useEffect(() => {
    const work = async () => {
      if (own) {
        await loadFiles(madeUp().map(({ name, text }) => ({ name, size: text.length, text: async () => text })), { whole: true })
        return setSaid('Stored')
      }
      const folder = new Directory(Paths.document, 'check')
      folder.create({ idempotent: true })
      const write = (name: string, text: string) => new File(folder, name).write(text)
      write('person.txt', linesOfPerson().join('\n'))
      write('times.json', JSON.stringify(measure(10)))
      write('files.txt', (await linesOfFiles(madeUp())).join('\n'))
      setSaid('Done')
    }
    // A moment later, so the page is there and says that it works.
    const timer = setTimeout(() => { work().catch((error: unknown) => setSaid(`Failed: ${String(error)}`)) }, 500)
    return () => clearTimeout(timer)
  }, [own])
  return <Page><Card title="Check"><Text testID="check">{said}</Text></Card></Page>
}
