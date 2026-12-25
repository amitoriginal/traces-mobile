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

**Names and notes** are the only thing that exists nowhere else. The app writes them into `backup.json` next to the other files by itself, so nobody has to
think of a backup. The web app has to ask for that.

## What goes into the backup of the phone

- **iPhone:** the files are part of the iPhone's own backup, because a place that was saved once can't be saved again. That is what Apple
  [recommends](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup) for such files. Steps
  come from Health, and Apple forbids those in iCloud, so the storage stays out. About Traces says both.
- **Android:** nothing goes into Google's backup. Save a copy, on the page Files, is the way to another phone. *This is the strict choice, and it means that a
  lost phone takes its places along.* The other way would be to allow the backup for the files alone.

## Places on an iPhone: when someone arrives and leaves

iOS reports visits by itself and wakes the app for each. That takes hardly any battery, shows no blue mark, and gives what Traces needs: from when to when
someone was where. What it doesn't give is the way in between, and how short a stop may be isn't written anywhere. When the app opens, it saves the
place of that moment too.

Turned down: following the position all the time, which costs battery and shows a mark all day. Shortcuts at fixed times, as for the web app, because they need a dozen
automations that everyone has to build by hand. They still work, and their files can be loaded.

## Places on Android: a look every 15 minutes

Android reports visits only through Google's own services. So the app asks for the position every 15 minutes, which is as often as Android lets work repeat, and
turns that into the few lines that say something: when someone was first and last seen at a place, and every three hours that they are still there
(`Stays.kt`). A stop of less than 15 minutes can be missed.

Turned down: a service that runs all the time, because Android shows a message for it as long as it runs. Google's location services, because then a part
of Google would sit between the phone and the app, and phones without Google would be left out.

## Screen time on an iPhone still comes from a shortcut

Apple lets an app show how long others were used, but not take the numbers. A shortcut may. So Traces has two actions of its own in the Shortcuts app:
**Save screen time** takes one day, and **Save a moment** takes a word such as `sleep` or `Car connected` from any automation. They work while Traces is
closed, and no file has to be saved to a folder any more. Android lets the person allow it, so no shortcut is needed there.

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
the exact point: the circle on top wins, and a miss by a little still counts. On Android the library also hides everything on the map from screen readers, so
unseen buttons lie over it for them (`src/map/Reachable.tsx`).

## No code comes over the air

Expo can send new code to installed apps. That would be another address that the app contacts, and code that nobody has looked at. A new version is a new
build.

## Libraries: few, a week old, and none that isn't needed

There are about twenty, most of them Expo's own. npm refuses anything newer than a week, and nothing runs while it is installed (`.npmrc`), as in the web app. On
26 December 2026 `npm audit` named eight holes, and none of them reaches the app: one is in a tool that only builds it, and the others are in the part of
`react-native-svg` that reads style sheets, which this app never uses. Newer versions of Expo's libraries were four days old then, so they come with the next update.

## Checked by a walk, on both phones alike

`scripts/look/walk.txt` lists what a person does, step by step. Android follows it through `adb`, the iPhone through Apple's own UI tests on GitHub's Mac, and both
photograph each screen. The page Check works out the made-up people on the phone's own engine and compares them with the laptop, line by line.

Turned down: Detox and Maestro, which do the same with a program of their own that would have to be installed and trusted.

## What was left out, and why

- **Expo Go.** The free app from the store can't show Traces, because the map and the collecting are native parts. A version without them would need a second map and
  tell little about the real one.
- **Show photos,** which opens Photos at a day. It was never built as a shortcut either, and no app may open Photos at a given day.
- **The calendar of the phone.** The owner hardly uses one. The files of the shortcut Save calendar can be loaded.
- **Tablets and landscape.** Everything is made for a phone in the hand.
- **Other languages.** The rules of the web app write English.
