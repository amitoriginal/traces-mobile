# Up to date with the web app

This app follows the web app, whose repository lies next to this one in the folder `app`. The first line of this table says
**up to which commit of the web app everything here is up to date.** The page About Traces in the app shows the same commit.

| Commit | Date | What changed in the web app | What was done here |
|---|---|---|---|
| `276b1dd` | 25 December 2026 | A tap on a number on the map opens its place | Rules taken over. Made here too: the place below the map (`src/ui/OpenStop.tsx`), the ring around its number, room for what opens, and a number that is missed by a little (`src/map/touch.ts`) |
| `8e6504a` | 25 December 2026 | Old photos straight from the iPhone, over a cable | The beginning: rules taken over, and every screen made for the phone |

## How to go on from there

1. `npm run web` lists every newer commit of the web app, and sorts what changed in them: rules, screens and notes.
2. `npm run web -- take` takes over the rules from its newest commit and adds a line to the table above. It only takes what is committed
   there, and never changes anything in the web app.
3. `npm test` runs the web app's own tests with the new rules. When a result changed on purpose, `npm test -- -u` notes the
   new one for the check on the phone.
4. Screens are made by hand, because they are other ones here. Go through the files that the new line names as *still to do*, make
   the same change in this app, and write into the line what was done, or why it isn't needed. Only then is the app up to date.
5. When rules changed, let the page Check run on both phones, because their engines differ from the laptop's: `node scripts/look/android.mjs check` and
   `gh workflow run iphone.yml -f parts=check`.

## What is copied, and what isn't

| Part of the web app | Here |
|---|---|
| Rules, storage, made-up person: `src/data/`, `src/stats/`, `src/model.ts`, `src/ui/format.ts` | Copied into `web/`, letter by letter |
| Which names and numbers have room on a map: `src/map/names.ts`, `together.ts`, `world.ts` | Copied into `web/` |
| The files that the shortcuts write: `docs/files.md`, `test-data/Traces/` | Copied into `web/` |
| Tests that need nothing but these | Copied into `web/tests/`. A test that names any other file of the web app stays there |
| Screens, styles, charts, and everything else about maps | Made again from the phone’s own parts, in `src/`. The words are the same where both say the same |
| Shortcuts, loading the folder every week, the Update button, the bending glass, the way back | Not needed here. The phone does it by itself, or saves the data itself. [decisions.md](decisions.md) says what was left out |

**Never change anything in `web/`.** A mistake in a rule is corrected in the web app and then taken over, so both apps count alike.
A test compares the copies with a checksum, and the script stops when they were changed.

`src/data/db.ts` expects the storage of a browser. Here, `src/storage/` stands in for it, so the file itself stays the same.
