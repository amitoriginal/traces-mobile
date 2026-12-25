---
paths:
  - "modules/**"
  - "app-intents/**"
  - "src/collect/**"
  - "src/screens/Data.tsx"
  - "app.json"
---

# What the phone saves by itself

The native part writes lines into files, in the format of `web/docs/files.md`. `src/collect/collect.ts` takes them in when the app opens and whenever
someone comes back to it. Each source has a switch on the Data tab, all of them are off at first, and the phone asks only when one is turned on.

| | iPhone (`ios/`) | Android (`android/`) |
|---|---|---|
| Places | `Places.swift`: visits, reported by iOS, also after the app was closed | `Places.kt`: a position every 15 minutes (WorkManager). `Stays.kt` turns them into a few lines |
| Steps | `Steps.swift`: Health | `Steps.kt`: Health Connect |
| Photo places | `readPhotos` in `TracesCollectorModule.swift` | `Photos.kt`: the time and place inside each picture's file |
| Screen time | `app-intents/TracesIntents.swift`: a shortcut hands it over | `ScreenTime.kt`: when each app was opened and closed |

## Keep these, they each fixed a real problem

- **A call to `takeIn` while a round goes on waits for another round.** Coming back from the phone's question starts a round, and what was just turned
  on came too late for it. The switch then looked off although it was on.
- **`rough`:** someone can allow only a rough position. It is off by kilometers, so nothing is written down, and the Data tab says why.
- **Files are only locked until the first unlocking** (`protection` in `SavedFiles.swift`). Otherwise no place could be written down in a pocket.
- **`Places.shared.resume()` runs at every start of the app,** also when iOS starts it in the background. Without it, no visit arrives.
- **The storage lies in `SavedFiles.storage`,** which is left out of iCloud's backup, because it holds steps from Health.
- A visit can come twice, once for the arrival and once for the departure. `note` writes the arrival only once.

## Checking a change

- `StaysTest` and `ScreenTimeTest` run without a phone: `./gradlew :traces-collector:testDebugUnitTest` in `android/`.
- Swift is only compiled on GitHub's Mac (`gh workflow run iphone.yml`). Nobody can make a visit happen in a simulator, so the first real iPhone has to show
  that it works.
- A new permission needs its reason in `app.json` or `AndroidManifest.xml`, a row in [docs/phones.md](../../docs/phones.md), and words on the Data tab for when it is
  refused.
