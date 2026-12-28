# Where the project stands

Last updated on 28 December 2026. Correct this file whenever something below changes.

Everything the web app can do is built, for iPhone and Android, and the phone collects its data by itself. **No real phone has run it yet.** It was built
from 25 to 28 December 2026. Two independent reviews then looked for mistakes, one in the data and one in the screens, and twice more at what was corrected. It is in no store, and installing it on an iPhone needs an account that only the owner can open
([install.md](install.md)).

**Two things are open right now:**

- **The newest corrections were not seen on an iPhone yet,** not even in a simulator: titles that stay readable when the phone turns dark, a second tap that closes a circle on
  the map, and what the last review found about places. A run on GitHub's Mac was started for commit `ac056ac`
  ([its result](https://github.com/amitoriginal/traces-mobile/actions/runs/52320961424)), and nobody has looked at it. On Android all of it was built and walked through.
- **The web app has a newer commit,** `2dd6184` of 28 December: names in use are one tap away, and the years stand next to each other. This app follows `276b1dd`
  ([web-app.md](web-app.md)).

## Seen in simulators

The walk through the app (`scripts/look/walk.txt`) photographs every screen on both phones, light and dark and with double text, with the made-up person and with
made-up files loaded as someone's own.

**On both, an iPhone 17 with iOS 26 and a Pixel 9 with Android 16:**

- Every tab and page, the calendar, the menus, the replay, naming places, areas and days, and notes with the keyboard up.
- **The rules give the same as on the laptop,** 6,619 lines for the made-up person and 677 for the made-up files, worked out by each phone's own engine. That found one
  difference, in how an iPhone rounds a half, and it is corrected (`src/engine.ts`).
- Ten years with 40,927 places take about a second for the first screen, and another second for the diary. A real phone should be faster.
- Loading a Traces folder through the phone's own picker, with its names and notes.
- Deleting everything, after which the app says so and saves nothing any more.

**Only on the iPhone:** Apple's glass over the street map, and the questions for places, Health and photos.

**Only on Android:**

- **A place was saved while the app was closed,** and again after the phone was restarted, without anyone opening the app.
- The questions for places, first while the app is open and then always, for Health Connect with older data, for photos, and the way to screen time.
- Saving a copy of everything into a folder.
- Without a connection: the outlines of the countries or the streets seen before, a notice, and new streets again once it is back.
- **While it was used for 45 seconds, the app talked to one address:** that of `tiles.openfreemap.org`.

## Never tried on a real phone, the worst first

What would hurt most if it didn't work stands at the top.

1. **Places with the iPhone in a pocket.** No simulator reports a visit. Whether iOS reports every stop, how late and how exactly is unknown. Until a week has shown
   it, the shortcut Save places has to keep running.
2. **Places after a restart of the iPhone,** before it was unlocked the first time, in Airplane Mode, and after the app was closed by hand.
3. **A week on an Android phone,** where many makers put apps to sleep. The emulator only showed that a position gets written down.
4. **Steps from a real Health and Health Connect.** The emulators have none, so only the question for permission was seen.
5. **Thousands of real photos:** how long the first time takes, and whether iCloud photos that aren't on the phone have their place.
6. **The two actions in the Shortcuts app.** They are in the built app, but nobody has run them.
7. **Bringing the owner's own Traces folder and backup into the app,** from iCloud Drive.
8. **How fast it is with years of real days,** and how much battery it takes.
9. **VoiceOver and TalkBack,** by someone who needs them. The walk only knows that every button has words.
10. **An iPhone without a connection.** The walk goes offline only on Android. The map may then not say that streets can be missing, because it isn't known whether iOS
    hands out an old answer of the map service (`no-cache` in `src/map/streets.ts`).
11. **iPhones before iOS 26,** which have no glass, and Android before 14, where Health Connect is an app of its own.

## What the owner has to decide or do

1. **Accounts:** a free one at Expo, and the Apple Developer Program for $99 a year. Without them the app can't get onto an iPhone.
2. **Whether Android's backup stays off.** Now a lost Android phone takes its places along, unless a copy was saved
   ([decisions.md](decisions.md#what-goes-into-the-backup-of-the-phone)).
3. **The repository is public.** Its settings on GitHub, such as who may open issues, are as GitHub makes them.

## Next

1. Look at the iPhone run named at the top, and correct what it shows.
2. Follow the web app to `2dd6184`: `npm run web` ([web-app.md](web-app.md)).
3. Get it onto the owner's iPhone, and go through the list above.
4. Compare a week of places with Save places, and correct what is missing.
5. Libraries once a month: `npx expo install --check`, and the notes of each new Expo SDK.
