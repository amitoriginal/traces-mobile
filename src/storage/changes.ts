/** Rows of a table by their keys, or the whole table. */
type Rows = Set<string> | 'all'
type Touched = Map<string, Rows>

interface Watcher { reads: Touched; ask: () => void }

const watchers = new Set<Watcher>()
/** What is read while a question is being asked, so its asker hears when just that changes. */
let reading: Touched | undefined
let written: Touched = new Map()

function note(touched: Touched, table: string, keys: Iterable<string> | 'all') {
  const before = touched.get(table)
  if (keys === 'all' || before === 'all') touched.set(table, 'all')
  else touched.set(table, new Set([...before ?? [], ...keys]))
}

export const noteRead = (table: string, keys: Iterable<string> | 'all') => { if (reading) note(reading, table, keys) }

/** Tells everyone who read some of it, once for everything that is written in one go. */
export function noteWritten(table: string, keys: Iterable<string> | 'all') {
  if (!written.size) queueMicrotask(tellAll)
  note(written, table, keys)
}

const meet = (reads: Touched, writes: Touched) => [...writes].some(([table, rows]) => {
  const read = reads.get(table)
  return read !== undefined && (read === 'all' || rows === 'all' || [...rows].some(key => read.has(key)))
})

let held = 0
function tellAll() {
  if (held) return
  const now = written
  written = new Map()
  for (const watcher of [...watchers]) if (meet(watcher.reads, now)) watcher.ask()
}

/**
 * Keeps quiet until some work is done, because what it writes counts only when all of it is there. It tells also when the work has
 * failed: someone may have looked in the middle of it, and seen what is gone again.
 */
export async function inOneGo<T>(work: () => Promise<T>): Promise<T> {
  held++
  try {
    return await work()
  } finally {
    held--
    if (written.size) tellAll()
  }
}

/**
 * Answers a question now, and again whenever something changes that it read. Only what is read before the first wait counts, and
 * all questions in `db.ts` begin with everything they read.
 */
export function watch<T>(ask: () => Promise<T>, tell: (answer: T) => void): () => void {
  let turn = 0
  const watcher: Watcher = {
    reads: new Map(),
    ask: () => {
      const mine = ++turn
      reading = watcher.reads = new Map()
      const answer = ask()
      reading = undefined
      // An answer that comes late must not take the place of a newer one.
      void answer.then(value => { if (mine === turn) tell(value) })
    },
  }
  watchers.add(watcher)
  watcher.ask()
  return () => {
    turn = -1
    watchers.delete(watcher)
  }
}
