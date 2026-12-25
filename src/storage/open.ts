import { openDatabaseSync } from 'expo-sqlite'
import collector from '../../modules/traces-collector'

/** Opens a storage in the folder that no one but this app sees, and that stays out of the phone's backup in the cloud. */
export function openStorage(name: string) {
  const storage = openDatabaseSync(`${name}.db`, undefined, collector.storage)
  storage.execSync('PRAGMA journal_mode = WAL')
  return storage
}
