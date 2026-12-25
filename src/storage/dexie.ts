/**
 * Stands in for Dexie, the library with which the web app keeps its data in a browser. `web/src/data/db.ts` was written for
 * that one and is never changed here, so this has the same names and does the same, as far as that file needs it.
 *
 * Nothing is kept yet. When the app closes, everything is gone. SQLite comes below this with step 4 of the plan.
 */

/** Some rows of a table, picked only once somebody asks for them. */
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

export class Table<T, K extends string = string> {
  readonly name: string
  readonly keyOf: (row: T) => K
  /** Each row as text, so nobody changes what is stored by changing what they were given. */
  private rows = new Map<K, string>()

  constructor(name: string, key: string) {
    this.name = name
    this.keyOf = row => row[key as keyof T] as K
  }

  /** In the order of their keys, as a browser gives them. */
  private all(): T[] {
    return [...this.rows].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, row]) => JSON.parse(row) as T)
  }

  private by(field: keyof T & string) {
    return this.all().sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0))
  }

  async get(key: K): Promise<T | undefined> {
    const row = this.rows.get(key)
    return row === undefined ? undefined : (JSON.parse(row) as T)
  }

  bulkGet(keys: K[]) {
    return Promise.all(keys.map(key => this.get(key)))
  }

  async toArray() {
    return this.all()
  }

  async count() {
    return this.rows.size
  }

  async bulkPut(rows: T[]) {
    for (const row of rows) this.rows.set(this.keyOf(row), JSON.stringify(row))
  }

  put(row: T) {
    return this.bulkPut([row])
  }

  async update(key: K, change: Partial<T>) {
    const row = await this.get(key)
    if (row) await this.put({ ...row, ...change })
  }

  async bulkDelete(keys: K[]) {
    for (const key of keys) this.rows.delete(key)
  }

  delete(key: K) {
    return this.bulkDelete([key])
  }

  async clear() {
    this.rows.clear()
  }

  filter(fits: (row: T) => boolean) {
    return new Collection<T>(this as unknown as Table<T>, () => this.all()).filter(fits)
  }

  orderBy(field: keyof T & string) {
    return new Collection<T>(this as unknown as Table<T>, () => this.by(field))
  }

  /** Both ends belong to it, which is the only way that `db.ts` asks. */
  where(field: keyof T & string) {
    return {
      between: (from: string | undefined, to: string | undefined, _withFrom: true, _withTo: true) =>
        this.orderBy(field).filter(row => from !== undefined && to !== undefined && String(row[field]) >= from && String(row[field]) <= to),
    }
  }

  /** Remembers what is stored now, and hands back the way to return to it. */
  remember() {
    const before = new Map(this.rows)
    return () => { this.rows = before }
  }
}

/** A browser's storage takes a moment for each change, and in that moment the screen shows how far the loading is. So does this. */
const pause = () => new Promise<void>(done => { setTimeout(done, 2) })

// oxlint-disable-next-line typescript/no-explicit-any -- a table of any kind of row
type AnyTable = Table<any>

export default class Dexie {
  tables: AnyTable[] = []
  private last: Promise<unknown> = Promise.resolve()

  constructor(_name: string, _options?: object) {}

  /** This app had no version before, so all of them are the same storage, made step by step. */
  version(_number: number) {
    const version = {
      stores: (kinds: Record<string, string | null>) => {
        for (const [name, keys] of Object.entries(kinds)) {
          const before = this.tables.find(table => table.name === name)
          if (keys === null) this.tables = this.tables.filter(table => table !== before)
          else if (!before) this.tables.push(new Table(name, keys.split(',')[0]!))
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
   * `db.ts` does that nowhere.
   */
  transaction<R>(_mode: 'rw', ...parts: [...tables: (AnyTable | AnyTable[])[], work: () => Promise<R>]): Promise<R> {
    const work = parts.at(-1) as () => Promise<R>
    const run = async () => {
      await pause()
      const back = this.tables.map(table => table.remember())
      try {
        return await work()
      } catch (error) {
        back.forEach(undo => undo())
        throw error
      }
    }
    const result = this.last.then(run)
    this.last = result.catch(() => {})
    return result
  }

  /** What the web app kept under an older name exists only in a browser. */
  static async delete(_name: string) {}
}
