# Where the project stands

Last updated on 26 December 2026. Correct this file whenever something below changes.

Everything the web app can do is built, for iPhone and Android, and the phone collects its data by itself. **No real phone has run it yet.** It was built in
one night, from 25 to 26 December 2026, while the owner slept. It is in no store, and installing it on an iPhone needs an account that only the owner can open
([install.md](install.md)).

## Seen in simulators

The walk through the app (`scripts/look/walk.txt`) photographs every screen, light and dark and with double text, with the made-up person and with made-up files
loaded as someone's own.

- **Android 16, emulator:** every tab and page, naming, the questions for permission, and places written down while the app is open.
- **iPhone 17 with iOS 26, simulator:** the welcome and the Day tab, with Apple's glass over the street map.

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
10. **iPhones before iOS 26,** which have no glass, and Android before 14, where Health Connect is an app of its own.

## What the owner has to decide or do

1. **Accounts:** a free one at Expo, and the Apple Developer Program for $99 a year. Without them the app can't get onto an iPhone.
2. **Whether Android's backup stays off.** Now a lost Android phone takes its places along, unless a copy was saved
   ([decisions.md](decisions.md#what-goes-into-the-backup-of-the-phone)).
3. **The repository is public.** Its settings on GitHub, such as who may open issues, are as GitHub makes them.

## Next

1. Get it onto the owner's iPhone, and go through the list above.
2. Compare a week of places with Save places, and correct what is missing.
3. Follow the web app: `npm run web` ([web-app.md](web-app.md)).
4. Libraries once a month: `npx expo install --check`, and the notes of each new Expo SDK.
