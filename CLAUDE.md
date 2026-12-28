# Traces for iPhone and Android

*Where the days go.* The phone app of Traces, made with Expo (React Native). It collects places, steps and photo places by itself, and
turns them into a day replay, a diary, a map and trends. There is no server and no account. Its older sibling is a web app, which lies
next to this repository in the folder `app` and is published at https://amitoriginal.github.io/traces/.

## Where the context is

| Before you | Read |
|---|---|
| plan new work | [docs/status.md](docs/status.md): what works, what was seen on which phone, what was never tried, what comes next |
| change what the web app has too | [docs/web-app.md](docs/web-app.md): up to which commit of the web app this app is up to date, and how to go on from there |
| suggest another approach, library or service | [docs/decisions.md](docs/decisions.md): the reasons, and what was turned down |
| rely on something iOS or Android does | [docs/phones.md](docs/phones.md): facts with sources, and which ones were tested |
| put the app on a phone or into a store | [docs/install.md](docs/install.md): the way there, accounts and prices |

Details about one part of the code are in `.claude/rules/` and load when its files are opened.

**After every change, go through every Markdown file** (`README.md`, this file, `docs/` and `.claude/rules/`) and correct whatever the
change made untrue, in the same commit. That includes what the app does, what was tried on a real phone and what comes next, not only
details of the code.

## How the code fits together

The phone saves its data as lines in files, in the format of the web app's shortcuts (`modules/traces-collector`). `src/collect/`
takes them in, together with steps and photos that it asks the phone for. From there on everything runs by **the web app's own code**, which
is copied into `web/`: it reads the files, stores what is in them, and works out days, places, trips and comparisons. `src/traces.tsx`
holds the result, the *model*, once for the whole app. The screens only draw it.

| Folder | Holds |
|---|---|
| `web/` | The rules of the web app and its tests, letter by letter. **Never change anything in it.** `npm run web -- take` renews it |
| `src/app/` | The pages and their addresses (Expo Router). Each file only connects an address with a screen |
| `src/screens/` | One file for each tab and each page that is opened from one |
| `src/ui/` | What screens share: text, cards, buttons, glass, menus, sheets, forms, the welcome |
| `src/map/`, `src/charts/` | Everything that deals with MapLibre, and the charts, which are drawn here |
| `src/collect/` | Taking in what the phone saved, turning the sources on and off, loading a folder, saving a copy |
| `src/storage/` | A stand-in for the browser's storage on SQLite, so the web app's `db.ts` runs unchanged |
| `src/check/` | A page only in builds for tests. It works out made-up people on a real phone engine |
| `modules/traces-collector/` | The native part in Swift and Kotlin: places in the background, steps, photo places, screen time |
| `app-intents/` | The app's actions for Apple's Shortcuts app |
| `scripts/look/` | The walk through the app on both phones, with pictures of each screen |

The code has more words for places than the screen. A *point* is one line of a file with a position, and a *save* is a point in the
order of time. A *stop* is the saves in a row at one place, a *spot* a single place, and an *area* a city with its surroundings.

`ios/` and `android/` are made by Expo from `app.json` and are never committed or changed by hand.

## Commands

| Command | Use |
|---|---|
| `npm start` | The development server, for a phone or emulator with a build for development |
| `npm run lint`, `npm test`, `npm run build` | Run all three before a commit. `build` checks types and makes the code for both phones |
| `npm run web` | What the web app has by now that this app doesn't. See [docs/web-app.md](docs/web-app.md) |
| `node scripts/look/android.mjs [part …]` | Walk through the app on the connected Android phone or emulator |
| `gh workflow run iphone.yml` | Build the iPhone app on GitHub's Mac, walk through it in a simulator, and keep the pictures for two weeks |
| `gh workflow run android.yml` | Build the Android app on GitHub and test its native part. The result can be installed, but only to look at it. It also runs by itself when that part changes |
| `node scripts/icons.mjs` | After a new icon in `src/ui/Icon.tsx`, fetch its drawing for Android |
| `npm run login` | Sign in to Expo, which only the owner does |

Every push runs lint, tests, build, and the tests in Swift for the iPhone's visits (`.github/workflows/check.yml`). Nothing is published by a push.

## Rules

- **Data stays on the phone.** The only outside address is `https://tiles.openfreemap.org`, and only while the street map is switched
  on. Ask the owner before adding any other one. That includes analytics, crash reports, Expo's own updates and looking up
  place names. `tests/privacy.test.ts` looks for addresses and such libraries. The promises in `src/ui/Promises.tsx` must stay true.
- **Steps never reach a cloud.** Apple forbids health data in iCloud, so the storage lies in a folder that is left out of the backup
  (`SavedFiles.storage`), and on Android nothing of the app is in the backup.
- **Nothing personal in this repository.** It is public. Tests, sample data, pictures and docs use made-up people and places. Commit in
  UTC (`TZ=UTC git commit`), because each commit names the time zone of the computer.
- **Rules are changed in the web app,** never here. Then both apps count alike.
- **What the phone does by itself is turned on and off in its native part** (`Switches`), and looked up again right before anything is written. Taking in, loading,
  copying and deleting go one after the other (`inLine` in `src/collect/collect.ts`). Without both, something came back that was just deleted.
- **The phone draws it.** Tab bar, titles, menus, switches, sliders, sheets and the glass are those of each system. Before drawing a control,
  look whether `@expo/ui` or `expo-router` has the phone's own. An iPhone looks like an iPhone and Android like Android: on Android there is no
  glass, and colors come from the wallpaper.
- **Plain words on screen.** Short sentences, no jargon and no jokes. The words are those of the web app wherever both say the same.
- **Never guess.** A missing day is missing, not zero. Between two saves there is a straight line and no invented route.
- **Easy to touch and read.** Touch areas are 44 points, on Android 48. Text has 4.5:1 contrast. Nothing is cut off with text at double size,
  light and dark. The walk shows all of it (parts `dark` and `large`).
- **Libraries are at least a week old** (`.npmrc`), and none runs scripts while it is installed. Versions of Expo's own libraries follow
  `npx expo install --check`. A few more lines are better than another library.

## Style

- No semicolons, single quotes, two spaces. Comments explain why, in plain English.
- The React Compiler is on, so there is no `useCallback` or `useMemo` for speed alone. They are there where something expensive is worked out
  or an effect needs a steady value.
- Colors, sizes of text and distances are in `src/ui/theme.ts`. Only what stands directly on the street map has colors of its own, because that map is
  light in the dark, too.
- What React Native can do is not wrapped again. A component exists when two screens need it.

## Traps

- **The code runs in Hermes, not in a browser.** It lacks `Intl.DateTimeFormat.formatRange`, for which `src/engine.ts` stands in. After
  taking over new rules, let the page Check run on both phones.
- `react-dom` is only there because a library asks for it. Nothing uses it.
- **`expo start` rewrites `tsconfig.json`** and drops its comments. Put them back before a commit.
- Never run `npm install` while an Android build runs on this computer. It breaks the build.
- An Android build on Windows fails, because its paths get longer than 260 characters. It works on Linux and on GitHub.
- `Color.android.dynamic` names the colors of the mode the phone is in at that moment, so they are looked up once for light and once for
  dark (`src/ui/theme.ts`).
- **A phone turns dark while the app is open,** and only half of it follows by itself. On Android, titles need the `ThemeProvider` in `src/app/_layout.tsx`.
  On an iPhone they have to be left alone (`BY_ITSELF` in the layout of the tabs), or a tab that is out of sight loses the glass and the blur of its title. Small glass
  needs a dark tint (`src/ui/Glass.tsx`), and what Android draws by itself has to be made again (`theme.mode` as its key). The part `dark` of the walk
  turns the phone dark after all tabs were opened, so this shows.
- Text in icons grows with the size set on the phone and outgrows its frame. So icons are drawn, and only grow a little (`src/ui/Icon.tsx`).
- Inside of a tab, the bar of the tabs counts as an edge of the screen. So each tab has its own `SafeAreaProvider`.
