# Why it's built this way

Everything the web app decided about rules, words, privacy and numbers counts here too, and is written down in
[its own decisions](https://github.com/amitoriginal/traces/blob/main/docs/decisions.md). This page only has what is different on a phone.

**Who decided:** Expo, the repository of its own, and building the whole app at once are the owner's decisions, from 25 December 2026. Everything
else on this page was chosen that night while the owner slept, by the way that Apple, Google, Expo or React recommend. So each of these may be
opened again, and *Turned down* says what the other way would have been.

## Made with Expo

[Expo](https://expo.dev) builds on React Native.

- **The phone draws it.** React Native turns the code into [the phone's own views](https://reactnative.dev/docs/intro-react-native-components). So the
  glass is Apple's, the menus, switches and sliders are those of each phone, and Android gets the look of Android.
- **The rules stay as they are.** They are written in TypeScript and have no screen in them.
- **An iPhone app without a Mac.** Expo builds it in the cloud, and GitHub's Macs build it for tests.
- **The map stays.** MapLibre has a version for React Native, with the same streets.

Turned down: **Capacitor**, which puts today's web page into an app with far less work, but the glass would stay an imitation and Android would look
like an iPhone. **Flutter**, which draws controls of its own, and the rules would have to be written again. **One app in Swift and one in Kotlin**,
which makes two apps to look after.

## The rules are copied from the web app, and never changed here

This repository has to stand on its own, and both apps have to count alike. So a script copies the rules at one commit of the web app, letter by letter,
together with the tests that need nothing else. A checksum notices any change, and [web-app.md](web-app.md) says which commit it is. The web app itself
stays as it is, and nothing in it has to know about this app.

Turned down: a **Git submodule**, which would drag the whole web app along and still not say which screens have caught up. A **package** that both
use, which would mean restructuring a published app that works. **One repository for both**, which the owner didn't want.

## The browser's storage, rebuilt on SQLite

`web/src/data/db.ts` holds years of decisions about what wins when two files say different things. It talks to Dexie, a library for the browser's
storage. Here a stand-in (`src/storage/`) answers the same calls with SQLite, so the file runs unchanged, and the web app's own storage tests run
against it with a real SQLite. It does what `db.ts` needs and nothing more.

Turned down: writing `db.ts` again for SQLite, because both would drift apart. Libraries such as WatermelonDB or Drizzle, for the same reason.

## What the phone saves are files first

The native part writes places as lines into plain files, in the format of the web app's shortcuts. The app reads them like any other file when it opens.
So nothing is lost while the app sleeps or if its storage breaks, the same tested reader handles them, and anyone can look at them or take them along.
Steps and photos can be asked for again at any time, so they go into the storage directly.

**Names and notes** are the only thing that exists nowhere else. The app writes them into `backup.json` next to the other files by itself, when it is opened and when
someone leaves it, so nobody has to think of a backup. The web app has to ask for that.

**Names from another device are put together with those here, once.** The rules use a backup only when it is newer than the last one, and this app renews its own with
every change. So one that was never here is let in (`makeRoomForNames` in `src/collect/collect.ts`), and the rules join both. From then on it counts as old, or a name
that was deleted here would come back with every load. Of several new ones, only the newest counts, and a copy of this very phone that lies next to them doesn't count at all.

**Each copy gets a folder of its own,** such as *Traces 2026-12-26*. The files of every phone and of the web app's shortcuts have the same names, one for each month. So a
copy into the folder of an old phone would replace what that phone has saved.

## What goes into the backup of the phone

- **iPhone:** the files are part of the iPhone's own backup, because a place that was saved once can't be saved again. That is what Apple
  [recommends](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup) for such files. Steps
  come from Health, and Apple forbids those in iCloud, so the storage stays out. With it stays out what was loaded from a folder, because that can hold steps,
  too, and the folder is still there. About Traces says all of it. The switches are in the backup, so a new iPhone goes on where the old one stopped and asks for what it needs.
- **Android:** nothing goes into Google's backup. Save a copy, on the page Files, is the way to another phone. *This is the strict choice, and it means that a
  lost phone takes its places along.* The other way would be to allow the backup for the files alone.

## Places on an iPhone: when someone arrives and leaves

iOS reports visits by itself and wakes the app for each. That takes hardly any battery, shows no blue mark, and gives what Traces needs: from when to when
someone was where. What it doesn't give is the way in between, and how short a stop may be isn't written anywhere. When the app opens, it saves the
place of that moment too.

**A departure keeps the clock of its place.** iOS often reports the end of a visit only after a flight. Written with the time zone of the landing, the last hour at an airport
would stand hours off, or on another day. Android's part does the same.

Turned down: following the position all the time, which costs battery and shows a mark all day. Shortcuts at fixed times, as for the web app, because they need a dozen
automations that everyone has to build by hand. They still work, and their files can be loaded.

## Places on Android: Android tells, and work that repeats looks after it

Android reports visits only through Google's own services. So the app asks Android itself to tell it the position every 15 minutes. That reaches the app while it is closed, too,
and Android makes half an hour of it for every app in the background. `Stays.kt` turns the positions into the few lines that say something: when someone was first and
last seen at a place, and every three hours that they are still there. A stop of less than half an hour can be missed.
Only a position that is exact to 200 meters can say that someone is at another place. A rougher one can only say that they haven't moved. Where a phone never knows it better,
nothing is written, instead of a place next door.

Work that repeats every 15 minutes makes sure that Android still tells, and asks for the position itself when nothing came for 40 minutes. At first there was only this work. But
Android gives an app that nobody opened for some days only a few turns a day for it, and nobody opens an app every day that collects by itself. A review found that in
Android's own code, before anyone lost a place.

Turned down: asking to be left out of the battery's rules, because Google Play [allows that question](https://developer.android.com/training/monitoring-device-state/doze-standby#support_for_other_use_cases)
only to few apps. When places stop, the Data tab leads to the setting instead. A service that runs all the time, because Android shows a message for it as long as it runs. Google's location services, because then a part
of Google would sit between the phone and the app, and phones without Google would be left out.

## Screen time on an iPhone still comes from a shortcut

Apple lets an app show how long others were used, but not take the numbers. A shortcut may. So Traces has two actions of its own in the Shortcuts app:
**Save screen time** takes one day, and **Save a moment** takes a word such as `sleep` or `Car connected` from any automation. They work while Traces is
closed, and no file has to be saved to a folder any more. Android lets the person allow it, so no shortcut is needed there.

**A moment never gets an old place.** It asks for a position, or takes one of the last two minutes, or the visit that iOS says still goes on, if that began in the last 18 hours or the iPhone was seen there since. Never that visit for the end or the beginning
of a ride, because iOS reports a departure only later, and the car would stand at the place it left. When none of these is certain, the shortcut says so and nothing is written. The last known place would put a night in a hotel into the bed at home.

## Each phone keeps its own look

- **iPhone:** Apple's glass where the web app has glass, and nowhere else. The tab bar, titles, menus and sheets are the system's.
- **Android:** Material 3 with the colors of the wallpaper, no glass. Panels on the map are solid.
- **The same on both:** the order of things, the words, and the colors that mean something, such as green for places. They are in `src/ui/theme.ts`.

Turned down: one look for both, which would be wrong on at least one of them. Libraries of ready-made parts, because the phone has all of them.

## The charts are drawn here

Only the daily bars need more than boxes, and they are about a hundred lines with `react-native-svg`. The web app's library, ECharts, needs a browser. Each chart
can be read as a table, as in the web app.

## The camera of the map is worked out here

The library can fit places into the screen, but not into the part between the controls and the panel while the map is tilted. `src/map/camera.ts` does that,
and it also knows where a place stands on the screen, for names that must not cover each other. Tests hold it against the library's own numbers.

## Taps on the map are worked out here too

Two circles can lie over each other, and a number can be smaller than a finger. The library answers with the first one that it finds. So `src/map/touch.ts` takes
the exact point: the circle on top wins, and a miss by a little still counts. A screen reader finds nothing on the library's maps on Android, and on an iPhone only how
many things there are. So unseen buttons lie over the map for it (`src/map/Reachable.tsx`).

## No code comes over the air

Expo can send new code to installed apps. That would be another address that the app contacts, and code that nobody has looked at. A new version is a new
build.

## Libraries: few, a week old, and none that isn't needed

The app has 22, most of them Expo's own, and tests and scripts need eleven more. npm refuses anything newer than a week, and nothing runs while it is installed (`.npmrc`), as in the web app. On
26 December 2026 `npm audit` named eight holes, and none of them reaches the app: one is in a tool that only builds it, and the others are in the part of
`react-native-svg` that reads style sheets, which this app never uses. Newer versions of Expo's libraries were four days old then, so they come with the next update.

## Checked by a walk, on both phones alike

`scripts/look/walk.txt` lists what a person does, step by step. Android follows it through `adb`, the iPhone through Apple's own UI tests on GitHub's Mac, and both
photograph each screen. The page Check works out the made-up people on the phone's own engine and compares them with the laptop, line by line. No simulator reports a
visit, so what the iPhone writes about one is worked out apart from it (`Visits.swift`) and has tests of its own.

Turned down: Detox and Maestro, which do the same with a program of their own that would have to be installed and trusted.

## What was left out, and why

- **Expo Go.** The free app from the store can't show Traces, because the map and the collecting are native parts. A version without them would need a second map and
  tell little about the real one.
- **Show photos,** which opens Photos at a day. It was never built as a shortcut either, and nothing that Apple or Google documents opens their photo apps at a given day.
- **A word when the connection breaks off while a map is open.** The library doesn't tell which parts of a map it couldn't load. Whoever opens the app without a connection
  is told, also when the phone still has a part of the streets.
- **The calendar of the phone.** The owner hardly uses one. The files of the shortcut Save calendar can be loaded.
- **Tablets and landscape.** Everything is made for a phone in the hand.
- **Other languages.** The rules of the web app write English.
