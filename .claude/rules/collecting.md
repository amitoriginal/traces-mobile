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
someone comes back to it. Each source has a switch on the Data tab, all of them are off at first, and the phone asks only when one is turned on. The switches lie in the
native part (`Switches`), because it runs while the app is closed.

| | iPhone (`ios/`) | Android (`android/`) |
|---|---|---|
| Places | `Places.swift`: visits, reported by iOS, also after the app was closed. `Visits.swift` decides which lines they give | `Places.kt`: Android tells the position about every half hour (`PlacesReceiver`), and work that repeats looks after that. `Stays.kt` turns the positions into a few lines |
| Steps | `Steps.swift`: Health | `Steps.kt`: Health Connect |
| Photo places | `readPhotos` in `TracesCollectorModule.swift` | `Photos.kt`: the time and place inside each picture's file |
| Screen time | `app-intents/TracesIntents.swift`: a shortcut hands it over | `ScreenTime.kt`: when each app was opened and closed |

## Keep these, they each fixed a real problem

- **A call to `takeIn` while a round goes on waits for another round.** Coming back from the phone's question starts a round, and what was just turned
  on came too late for it. The switch then looked off although it was on.
- **Taking in, loading, copying and deleting go through `inLine`.** Whoever deleted everything while the phone still looked for its position got all steps and photos back.
- **What Health and the photos answer is awaited outside of `inLine`,** and no longer than five minutes. A phone that never answers would otherwise keep everyone from deleting their data.
  Only the waiting ends (`read`). What was asked goes on and is stored whenever it comes, or a phone with very many photos would begin anew each time and never get any.
- **An answer counts only for the time in which it was asked** (`turns`). Whoever deleted everything and turned steps on again while Health still answered would keep a few days instead of all.
- **Nothing from before places were turned on is written** (`counts` in `Places.kt`, `Visits.since`). Both phones still know the last place, also after it was deleted here.
- **Only a position exact to 200 meters begins a stay** (`Stays.PLACE`). Every later line copies the first one, so a rough one put a whole night next door.
- **A backup is known once its folder was loaded, but not for whoever picks it by itself** (`byItself`). Otherwise the names of an older one could never get in any more.
- **Without an arrival, a visit only goes on for 18 hours** (`Visits.next`). An iPhone that was off for weeks and wakes at home would otherwise fill all of them with days at home.
- **Android has to be told how exactly it should look** (`QUALITY_BALANCED_POWER_ACCURACY` in `keepTelling`). Since Android 12 it otherwise looks as roughly as it can.
- **A switch is looked up again after every wait,** right before something is written, in Swift, Kotlin and TypeScript.
- **Android's `ACTIVITY_STOPPED` is left out** (`ScreenTime.kt`). It comes after the next page of the same app is in front, and ended the counting there.
- **A provider that is switched off is told at once to whoever asks for positions.** So `PlacesReceiver` only asks again after a restart. Otherwise the two would call each other without end.
- **A line has the clock of its place** (`zone`), also when it is written after a flight.
- **A file is only made when it isn't there.** One that can't be opened for a moment holds a whole month. A line that found no room is taken back, because half of one can be read
  as another place.
- **Health Connect is asked like any other permission since Android 14** (`question` in `TracesCollectorModule.kt`). Its own question goes through Expo's activity results, which never hear
  the answer there, and the switch stayed gray for good.
- **`rough`:** someone can allow only a rough position. It is off by kilometers, so nothing is written down, and the Data tab says why.
- **Files are only locked until the first unlocking** (`protection` in `SavedFiles.swift`). Otherwise no place could be written down in a pocket.
- **`Places.shared.resume()` runs at every start of the app,** also when iOS starts it in the background. Without it, no visit arrives. It runs again when the app is opened and when
  the iPhone is unlocked, and then writes down what had to wait.
- **The storage lies in `SavedFiles.storage`,** which is left out of iCloud's backup, because it holds steps from Health.
- A visit can come twice, once for the arrival and once for the departure. `Visits.next` writes the arrival only once.

## Checking a change

- `StaysTest` and `ScreenTimeTest` run without a phone: `./gradlew :traces-collector:testDebugUnitTest` in `android/`, and on GitHub after each change there.
- `modules/traces-collector/tests/main.swift` goes through visits as iOS reports them. It needs only Swift, and runs on GitHub with every push.
- Everything else in Swift is only compiled on GitHub's Mac (`gh workflow run iphone.yml`). Nobody can make a visit happen in a simulator, so the first real iPhone has to show
  that it works.
- An emulator shows whether places come without anyone opening the app: close the app, `adb shell am kill io.github.amitoriginal.traces`, move it, and look into
  `files/Traces` after half an hour. `adb emu geo fix <lon> <lat>` alone doesn't move it while the app is closed, because only satellites are told and Android repeats the old
  position. So give its own source new ones every 30 seconds: `appops set 0 android:mock_location allow`, `cmd location providers add-test-provider fused`, then
  `set-test-provider-enabled fused true` and `set-test-provider-location fused --location <lat>,<lon> --accuracy 35`. `remove-test-provider fused` ends it.
- A new permission needs its reason in `app.json` or `AndroidManifest.xml`, a row in [docs/phones.md](../../docs/phones.md), and words on the Data tab for when it is
  refused.
