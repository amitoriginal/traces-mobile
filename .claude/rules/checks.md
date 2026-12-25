---
paths:
  - "scripts/look/**"
  - "src/check/**"
  - "tests/expected/**"
  - ".github/workflows/**"
---

# The walk and the check

`scripts/look/walk.txt` is one list of steps for both phones. Its first lines explain the steps. Add a new page there, and to the parts `dark` and
`large`.

- **Android:** `android.mjs` needs a phone or emulator that `adb` sees. An app built for development also needs `METRO=localhost:8081` and
  `adb reverse tcp:8081 tcp:8081`. Don't change code while it walks, or the app loads again in the middle.
- **iPhone:** `iphone.mjs` runs on GitHub's Mac (`gh workflow run iphone.yml`, or with `-f parts="day map"`). It makes a small Xcode project with Apple's
  UI tests, and `Look.swift` follows the list. The pictures, the report `walk.log` and what the app said are kept for two weeks:
  `gh run download <number>`. When the simulator doesn't open the app in time, the walk begins again by itself.
- **A walk only knows what it is told to look for.** `see` and `gone` make it fail. Everything else is for the eye, so look at the pictures.

## The page Check

`EXPO_PUBLIC_CHECK=1` puts the page `traces://check` into a build. It works out the made-up person and the made-up files with the engine of the phone, and writes the
result into files. They have to equal `tests/expected/`, which the same code writes on the laptop (`tests/check.test.ts`). `times.json` says how long ten
years take. `traces://check?own=1` stores the made-up files as if they were someone's own, for the parts of the walk that need such days.
