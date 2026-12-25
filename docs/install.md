# How the app gets onto a phone

**Nothing here was tried yet,** because every way onto an iPhone needs an account that only the owner can open. The settings for it are ready in
`eas.json`. Looked up on 25 December 2026.

## What it costs

| What | Price | Needed for |
|---|---|---|
| [Expo account](https://expo.dev/signup), with [15 builds a month](https://expo.dev/pricing) for each kind of phone | Free | Building the iPhone app without a Mac |
| [Apple Developer Program](https://developer.apple.com/programs/whats-included/) | $99 a year | Any iPhone, also one's own. A free Apple account isn’t enough: its apps [stop after 7 days](https://developer.apple.com/support/compare-memberships/), and need a Mac to get onto the phone |
| [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435) | $25 once | Only the store. An Android phone takes the app without it |

Only the owner can open these accounts, pay, and accept their terms. Passwords and keys never go into this repository.

## Onto the owner's iPhone

From this folder, in a terminal on the laptop. Expo builds the app on its own Macs, and what goes there is this code, never anyone's data.

1. `npx eas-cli login`, with the Expo account.
2. `npx eas-cli init` connects this folder with the account and writes its number into `app.json`. That number is no secret.
3. `npx eas-cli device:create` shows a link. Open it on the iPhone, so Apple knows which phone may run the app.
4. `npx eas-cli build --platform ios --profile preview`. It asks for the Apple account, makes the keys and keeps them at Expo. After some minutes it shows
   a link to install the app.
5. On the iPhone, turn on **Developer Mode** under Settings › Privacy & Security, as iOS asks for with every app that comes past the App Store.

Such a build runs for a year, then a new one is needed. [TestFlight](https://docs.expo.dev/submit/testflight/) is the other way, without Developer Mode,
but each version ends after 90 days.

**The first time on the iPhone,** go through the list *Never tried on a real phone* in [status.md](status.md). Let the shortcut Save places run on for a
week next to the app, and compare both, before relying on it.

## Onto an Android phone

To look at it, take the app that GitHub builds: `gh workflow run android.yml`, and then `gh run download`. **Don't put real days into that one:** it is signed with a key
that everyone knows, so anyone could make an update for it.

For real use, `npx eas-cli build --platform android --profile preview` gives a file to install, signed with a key of its own. That needs the free Expo account and
nothing paid.

On a Linux computer or a Mac with [Android's tools](https://docs.expo.dev/get-started/set-up-your-environment/), `npx expo prebuild --platform android` and
`cd android && ./gradlew :app:assembleRelease` build it without any account, with the key that everyone knows unless
[another one](https://reactnative.dev/docs/signed-apk-android) is set up. On Windows this fails, because some paths get too long.

## Into the stores, only if other people should have it

- The App Store shows the **legal name** of whoever publishes an app, and Google Play
  [also the country and an email address](https://support.google.com/googleplay/android-developer/answer/13628312).
- A new personal account at Google first needs [12 testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465).
- Google has to approve [places in the background](https://support.google.com/googleplay/android-developer/answer/9799150) and
  [access to all photos](https://support.google.com/googleplay/android-developer/answer/14115180), and asks why an app reads Health Connect.
- Both want a page about privacy with an address. The app has its words in `src/ui/Promises.tsx`.
- `npx eas-cli build --profile production` and `npx eas-cli submit` upload the app.

## Before each version

1. `npm run web`, so it isn't behind the web app ([web-app.md](web-app.md)).
2. `npm run lint`, `npm test`, `npm run build`, and the walk on both phones ([CLAUDE.md](../CLAUDE.md), Commands).
3. On a real iPhone, look at the [App Privacy Report](https://support.apple.com/en-us/102188). Traces may only have contacted
   `tiles.openfreemap.org`.
