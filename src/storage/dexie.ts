import type { SQLiteDatabase } from 'expo-sqlite'
import { inOneGo, noteRead, noteWritten } from './changes'
import { openStorage } from './open'

/**
 * Stands in for Dexie, the library with which the web app keeps its data in a browser. `web/src/data/db.ts` was written for
 * that one and is never changed here, so this has the same names and does the same, as far as that file needs it. Below it is
 * SQLite, with a table for each of Dexie's: the key of a row, and the row itself as JSON.
 */

/** Some rows of a table, looked up only once somebody asks for them. */
class Collection<T> {
  private readonly table: Table<T>
  private readonly pick: () => T[]

  constructor(table: Table<T>, pick: () => T[]) {
    this.table = table
    this.pick = pick
  }

  filter(fits: (row: T) => boolean) {
    return new Collection(this.table, () => this.pick().filter(fits))
  }

  reverse() {
    return new Collection(this.table, () => this.pick().reverse())
  }

  async toArray(): Promise<T[]> {
    return this.pick()
  }

  async delete(): Promise<void> {
    await this.table.bulkDelete(this.pick().map(this.table.keyOf))
  }
}

interface Row { row: string }
const parse = <T>({ row }: Row) => JSON.parse(row) as T

export class Table<T, K extends string = string> {
  readonly name: string
  readonly keyOf: (row: T) => K
  private readonly database: SQLiteDatabase
  private isThere = false

  constructor(database: SQLiteDatabase, name: string, key: string) {
    this.database = database
    this.name = name
    this.keyOf = row => row[key as keyof T] as K
  }

  /** Made when it is needed first, so tables that only older versions of the web app had never come to be. */
  make() {
    // The names come from db.ts and from nowhere else.
    if (!this.isThere) this.database.execSync(`CREATE TABLE IF NOT EXISTS "${this.name}" (key TEXT PRIMARY KEY NOT NULL, row TEXT NOT NULL) WITHOUT ROWID`)
    this.isThere = true
  }

  private get file() {
    this.make()
    return this.database
  }

  /** In the order of their keys, as a browser gives them. */
  private select(rest = '', ...values: string[]): T[] {
    noteRead(this.name, 'all')
    return this.file.getAllSync<Row>(`SELECT row FROM "${this.name}" ${rest}`, ...values).map(row => parse<T>(row))
  }

  async get(key: K): Promise<T | undefined> {
    noteRead(this.name, [key])
    const found = this.file.getFirstSync<Row>(`SELECT row FROM "${this.name}" WHERE key = ?`, key)
    return found ? parse<T>(found) : undefined
  }

  bulkGet(keys: K[]) {
    return Promise.all(keys.map(key => this.get(key)))
  }

  async toArray() {
    return this.select('ORDER BY key')
  }

  async count() {
    noteRead(this.name, 'all')
    return this.file.getFirstSync<{ count: number }>(`SELECT count(*) AS count FROM "${this.name}"`)!.count
  }

  async bulkPut(rows: T[]) {
    if (!rows.length) return
    const statement = this.file.prepareSync(`INSERT INTO "${this.name}" (key, row) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET row = excluded.row`)
    try {
      for (const row of rows) statement.executeSync(this.keyOf(row), JSON.stringify(row))
    } finally {
      statement.finalizeSync()
    }
    noteWritten(this.name, rows.map(this.keyOf))
  }

  put(row: T) {
    return this.bulkPut([row])
  }

  async update(key: K, change: Partial<T>) {
    const row = await this.get(key)
    if (row) await this.put({ ...row, ...change })
  }

  async bulkDelete(keys: K[]) {
    if (!keys.length) return
    const statement = this.file.prepareSync(`DELETE FROM "${this.name}" WHERE key = ?`)
    try {
      for (const key of keys) statement.executeSync(key)
    } finally {
      statement.finalizeSync()
    }
    noteWritten(this.name, keys)
  }

  delete(key: K) {
    return this.bulkDelete([key])
  }

  async clear() {
    this.file.execSync(`DELETE FROM "${this.name}"`)
    noteWritten(this.name, 'all')
  }

  private some(pick: () => T[]) {
    return new Collection<T>(this as unknown as Table<T>, pick)
  }

  filter(fits: (row: T) => boolean) {
    return this.some(() => this.select('ORDER BY key')).filter(fits)
  }

  orderBy(field: keyof T & string) {
    return this.some(() => this.select(`ORDER BY row ->> '$.${field}', key`))
  }

  /** Both ends belong to it, which is the only way that `db.ts` asks. */
  where(field: keyof T & string) {
    return {
      between: (from: string | undefined, to: string | undefined, _withFrom: true, _withTo: true) =>
        this.some(() => (from === undefined || to === undefined ? [] : this.select(`WHERE row ->> '$.${field}' BETWEEN ? AND ? ORDER BY row ->> '$.${field}', key`, from, to))),
    }
  }
}

/** A browser's storage takes a moment for each change, and in that moment the screen shows how far the loading is. So does this. */
const pause = () => new Promise<void>(done => { setTimeout(done, 2) })

// oxlint-disable-next-line typescript/no-explicit-any -- a table of any kind of row
type AnyTable = Table<any>

export default class Dexie {
  tables: AnyTable[] = []
  private readonly file: SQLiteDatabase
  private last: Promise<unknown> = Promise.resolve()

  constructor(name: string, _options?: object) {
    this.file = openStorage(name)
  }

  /** This app had no version before, so all of them are the same storage, made step by step. */
  version(_number: number) {
    const version = {
      stores: (kinds: Record<string, string | null>) => {
        for (const [name, keys] of Object.entries(kinds)) {
          const before = this.tables.find(table => table.name === name)
          if (keys === null) this.tables = this.tables.filter(table => table !== before)
          else if (!before) this.tables.push(new Table(this.file, name, keys.split(',')[0]!))
          Object.assign(this, { [name]: this.tables.find(table => table.name === name) })
        }
        return version
      },
      /** What an older version left behind has to be changed only in a browser. */
      upgrade: (_change: (change: Pick<Dexie, 'table'>) => Promise<void>) => version,
    }
    return version
  }

  table<T>(name: string): Table<T> {
    return this.tables.find(table => table.name === name)!
  }

  /**
   * One after the other, and either all of it is stored or nothing. One inside another would wait for itself forever.
   * `db.ts` does that nowhere. What is written without one while one goes on becomes a part of it, and goes with it if it fails. So
   * whoever writes from outside of `db.ts` uses one, too.
   */
  transaction<R>(_mode: 'rw', ...parts: [...tables: (AnyTable | AnyTable[])[], work: () => Promise<R>]): Promise<R> {
    const work = parts.at(-1) as () => Promise<R>
    const result = this.last.then(() => inOneGo(async () => {
      await pause()
      // Not on the way, or a table would be gone again with a change that fails.
      this.tables.forEach(table => table.make())
      this.file.execSync('BEGIN')
      try {
        const done = await work()
        this.file.execSync('COMMIT')
        return done
      } catch (error) {
        this.file.execSync('ROLLBACK')
        throw error
      }
    }))
    this.last = result.catch(() => {})
    return result
  }

  /** What the web app kept under an older name exists only in a browser. */
  static async delete(_name: string) {}
}
