# What iPhones and Android phones allow

The app relies on these facts. The last column says how far each of them was tried: *source* means only looked up, *simulator* and *emulator*
mean seen there, and nothing was tried on a real phone yet. Looked up on 25 December 2026, for iOS 26 and Android 16.

## iPhone

| Fact | What it means here | Source | Tried |
|---|---|---|---|
| iOS tells an app when someone arrives at a place and when they leave, and starts it again for that if it was closed | Places are saved without Save places and without anything that runs all the time | [Apple](https://developer.apple.com/documentation/corelocation/cllocationmanager/startmonitoringvisits%28%29) | source |
| Such a visit doesn't always have both its arrival and its departure | The app writes down whichever comes, and links a departure to the arrival it knows at the same place | [Apple](https://developer.apple.com/documentation/corelocation/clvisit) | source |
| Until an iPhone was unlocked once after a restart, no file can be read, and iOS can start an app before that | The switches are files that only have to be there, and a visit waits until it can be written down | [Apple](https://developer.apple.com/documentation/uikit/encrypting-your-app-s-files), [developers](https://developer.apple.com/forums/thread/15685) | source |
| While Background App Refresh is off, iOS starts no closed app for a position | When places stopped, the Data tab names this setting | [Apple, in 2016](https://developer.apple.com/library/archive/documentation/UserExperience/Conceptual/LocationAwarenessPG/CoreLocation/CoreLocation.html) | source |
| Whoever swipes an app away may stop it until they open it again. Apple's old guide names services that still start it, and developers [saw none of it](https://developer.apple.com/forums/thread/826964) since iOS 26 | When places stopped, the Data tab says so. A real iPhone has to show it | [Apple, in 2016](https://developer.apple.com/library/archive/documentation/UserExperience/Conceptual/LocationAwarenessPG/CoreLocation/CoreLocation.html) | source |
| Someone can allow only a rough position. Visits are then off by kilometers | Nothing is written down then, and the Data tab says why | [Apple](https://developer.apple.com/documentation/corelocation/cllocationmanager/startmonitoringvisits%28%29) | source |
| Always has to be asked for after "while using the app", and only once | The switch asks for the first, and Allow always for the second. After that only the settings help | [Apple](https://developer.apple.com/documentation/corelocation/cllocationmanager/requestalwaysauthorization%28%29) | source |
| Health doesn't tell an app whether it may read. Without a yes, it simply gives nothing | The Data tab says "Nothing came from Health yet" instead of guessing why | [Apple](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data) | source |
| Apps may not store health information in iCloud | The storage lies in a folder that is left out of the backup, and Save a copy leaves steps out | [Apple](https://developer.apple.com/app-store/review/guidelines/), rule 5.1.3 | source |
| There is no permission for only the time and place of photos | The app asks for the whole library and reads nothing else. The text that asks says so | [Apple](https://developer.apple.com/documentation/photos/phaccesslevel) | source |
| An app can show how long other apps were used, but the part that shows it can't hand anything on | Screen time comes from a shortcut, through the action Save screen time | [Apple](https://developer.apple.com/documentation/deviceactivity/deviceactivityreport) | source |
| Apple's own glass is there for apps since iOS 26. Before that, a solid surface stands in | `src/ui/Glass.tsx` has both | [Expo](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/) | simulator, over the street map |
| Files in the folder Documents are only locked until the iPhone was unlocked once after it started | Places can be written down in a pocket | [Apple](https://developer.apple.com/documentation/foundation/nsdata/writingoptions/completefileprotectionuntilfirstuserauthentication) | source |

## Android

| Fact | What it means here | Source | Tried |
|---|---|---|---|
| In the background, an app gets a position a few times an hour at the most. Since Android 12 that is every half hour, and asking in between brings nothing | A stop shorter than that can be missed. The newest position that Android knows is written down with its own time | [Android](https://developer.android.com/about/versions/oreo/background-location-limits), and its own code | emulator |
| Android can tell a closed app its position (`PendingIntent`), and starts it for that | This is where places come from | [Android](https://developer.android.com/reference/android/location/LocationManager) | emulator |
| Work that repeats gets fewer turns the longer nobody opened the app: three a day after two days, and one after eight | It only looks after the places and never brings them alone | [Android](https://developer.android.com/topic/performance/power/power-details), and its own code | source |
| An app that may always know the position is never put among the rarely used ones, even when a command asks for it | It still gets some turns after weeks in which nobody opened it | Android 16, by trying | emulator |
| Android forgets with every restart what it should tell an app | `PlacesReceiver` asks again once the phone has started | [Android](https://developer.android.com/reference/android/location/LocationManager) | emulator |
| A phone that lies still sleeps, and repeats work less and less often | No harm, because it is still in the same place. The gap ends when it moves | [Android](https://developer.android.com/training/monitoring-device-state/doze-standby) | source |
| Android takes permissions away from apps that nobody opened for some months | The Data tab says that places stopped and asks again, but only once someone opens the app | [Android](https://developer.android.com/training/permissions/requesting#auto-reset-permissions-unused-apps) | source |
| Some makers put apps to sleep far more strictly than Android itself | Whether a week has no gaps shows only on a real phone of that maker. The Data tab says when places stopped, and leads to the setting | [dontkillmyapp.com](https://dontkillmyapp.com) | source |
| The position in the background is allowed apart, on a page of the settings | The switch asks for the first, and Allow always opens that page | [Android](https://developer.android.com/develop/sensors-and-location/location/permissions/background) | emulator |
| Since Android 14, Health Connect is asked like any other permission. Its older way of asking gets no answer there through Expo | `TracesCollectorModule.kt` asks each in its own way | [Android](https://developer.android.com/health-and-fitness/health-connect/migration/android-13-to-14), and found by trying | emulator |
| Health Connect gives the 30 days before the first permission, and everything only with another one | The app asks for both. Without the second, older steps are missing and nothing says why | [Android](https://developer.android.com/health-and-fitness/health-connect/read-data) | emulator |
| Phones from Android 14 on count steps by themselves for Health Connect | No other app is needed for steps there | [Android](https://developer.android.com/health-and-fitness/health-connect/features/steps) | source |
| When someone goes from one page of an app to the next, Android notes that the old one stopped only after the new one is in front | Only the pause before counts as leaving the app. Otherwise a chat of 20 minutes would count as ten seconds | [Android](https://developer.android.com/guide/components/activities/activity-lifecycle) | source |
| Android keeps the moments when apps were opened and closed for only a few days | Screen time is written down once a day, and days before the first one can't come back | [Android](https://developer.android.com/reference/android/app/usage/UsageStatsManager) | source |
| Seeing how long apps were used is allowed on a page of the settings and never by a question | The switch opens that page | [Android](https://developer.android.com/reference/android/app/usage/UsageStatsManager) | emulator |
| The place of a photo needs a permission of its own | The app asks for it together with the photos | [Android](https://developer.android.com/training/data-storage/shared/media) | source |

## Both

| Fact | What it means here | Source | Tried |
|---|---|---|---|
| The engine of the app, Hermes, knows less than a browser | Of everything that the rules use, only `formatRange` was missing. `src/engine.ts` stands in | Hermes, compared line by line | simulator and emulator |
| On an iPhone, Hermes lets Apple write numbers, and there a half goes to the even neighbor | 5.65 km would read 5.6 there and 5.7 in the web app. `src/engine.ts` rounds first | Found by the page Check on 26 December 2026 | simulator |
| Expo Go only has Expo's own native parts | Traces needs a build of its own, because of the map and the collecting | [Expo](https://docs.expo.dev/develop/development-builds/introduction/) | |
