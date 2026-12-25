---
paths:
  - "src/storage/**"
  - "src/traces.tsx"
  - "src/remembered.ts"
  - "tests/sqlite.ts"
  - "tests/storage.test.ts"
---

# The storage

`web/src/data/db.ts` was written for Dexie and a browser. `dexie.ts` answers the same calls with SQLite, and `live.ts` does what `dexie-react-hooks`
does. `tsconfig.json` and `vitest.config.mts` point both names here, so the web app's file runs unchanged.

- **One table in SQLite for each table of Dexie,** with the key and the whole row as JSON. Nothing is ever looked up by anything but its key or its order.
- **It does only what `db.ts` needs.** When new code of the web app calls something else, TypeScript or a test says so. Add that one thing and a test.
- **A transaction is all or nothing,** and everything else waits until it is over. The tests break one off in the middle.
- **A live query hears only of the tables and rows it has read** (`changes.ts`), or every save would read ten years again.
- `open.ts` opens every storage, because its folder decides whether steps end up in iCloud.
- `remembered.ts` is a second, tiny storage for what someone looked at last. It is read at once, while the first screen is drawn, and nothing in it matters.
- The tests use Node's own SQLite (`tests/sqlite.ts`), which is the same engine as on the phones.
- Two tests of the web app are about what its older versions left in a browser. No phone ever had that, so `vitest.config.mts` leaves them out.
