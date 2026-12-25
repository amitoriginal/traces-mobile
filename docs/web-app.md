# Up to date with the web app

This app follows the web app, whose repository lies next to this one in the folder `app`. The first line of this table says
**up to which commit of the web app everything here is up to date.** The check page in the app shows the same commit.

| Commit | Date | What changed in the web app | What was done here |
|---|---|---|---|
| `8e6504a` | 25 December 2026 | Old photos straight from the iPhone, over a cable | Rules taken over |

## How to go on from there

1. `npm run web` lists every newer commit of the web app, and sorts what changed in them: rules, screens and notes.
2. `npm run web -- take` takes over the rules from its newest commit and adds the line above. It only takes what is committed
   there, and never changes anything in the web app.
3. `npm test` runs the web app's own tests with the new rules. When a result changed on purpose, `npm test -- -u` notes the
   new one for the check on the phone.
4. Screens are made by hand, because they are other ones here. Go through the files that the new line names as *still to do*, make
   the same change in this app, and write into the line what was done, or why it isn't needed. Only then is the app up to date.

## What is copied, and what isn't

| Part of the web app | Here |
|---|---|
| Rules, storage, made-up person: `src/data/`, `src/stats/`, `src/model.ts`, `src/ui/format.ts` | Copied into `web/`, letter by letter |
| The files that the shortcuts write: `docs/files.md`, `test-data/Traces/` | Copied into `web/` |
| Tests that need nothing but these | Copied into `web/tests/`. A test that names any other file of the web app stays there |
| Screens, styles, maps, charts | Made again, step by step, as in [plan.md](plan.md). None is there yet |

**Never change anything in `web/`.** A mistake in a rule is corrected in the web app and then taken over, so both apps count alike.
A test compares the copies with a checksum, and the script stops when they were changed.

`src/data/db.ts` expects the storage of a browser. Here, `src/storage/` stands in for it, so the file itself stays the same.
