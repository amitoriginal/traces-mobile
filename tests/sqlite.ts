// Node's own SQLite with the names of expo-sqlite, so the tests run the same statements as the app.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

export function openDatabaseSync(_name: string) {
  const file = new DatabaseSync(':memory:')
  return {
    execSync: (sql: string) => { file.exec(sql) },
    getAllSync: (sql: string, ...values: SQLInputValue[]) => file.prepare(sql).all(...values),
    getFirstSync: (sql: string, ...values: SQLInputValue[]) => file.prepare(sql).get(...values) ?? null,
    prepareSync: (sql: string) => {
      const statement = file.prepare(sql)
      return { executeSync: (...values: SQLInputValue[]) => { statement.run(...values) }, finalizeSync: () => {} }
    },
  }
}
