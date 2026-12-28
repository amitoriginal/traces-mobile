# Traces for iPhone and Android

*Where the days go.*

My phone knows where I go, how far I walk and how long I stare at it on the way. The [web app](https://github.com/amitoriginal/traces)
got it to talk. This one also got it to write things down by itself, so I no longer have to.

It is the same Traces as on the web: a day you can replay on a map, a diary that nobody has to write, trips, years, two cities side by side,
and patterns that admit it when they don't have enough days. New is that the phone collects the days itself, and that it is a real app: with
Apple's own glass on an iPhone, and in the colors of your wallpaper on Android.

> **It isn't in any store.** It was built in a few days in December 2026 and has seen simulators and made-up people, but no real phone yet.
> [What works and what was never tried](docs/status.md) is written down honestly, the worst first.

## What it saves by itself

| | iPhone | Android |
|---|---|---|
| Places | When you arrive and when you leave, also while the app is closed | About every half hour, also while the app is closed |
| Steps, distance, floors | From Health | From Health Connect |
| Photo places | When and where you took each photo, never the picture | The same |
| Screen time | A shortcut hands it over, because Apple lets no app read it | How long you used each app |

Each of them has a switch, and all of them are off until you turn one on. A Traces folder from the web app's shortcuts can be loaded too.

## Who sees your data

You do. There is no account, no newsletter and no server that could receive anything. What the app saves are plain text files on your phone, and
you can put a copy of them wherever you like. The app contacts exactly one address: a free map service for the streets, which you can switch
off in the **Settings** behind the **Data** tab. It receives the areas you look at and your IP address, but never your steps, photos, calendar or
exact places.

## Try it

You need [Node](https://nodejs.org) in the version of `.node-version`. For the iPhone app you also need a Mac or Expo's builds in the cloud, and for
the Android app Google's tools. [How it gets onto a phone](docs/install.md) has every step.

```sh
npm ci
npm test
npx expo run:ios        # on a Mac
npx expo run:android    # on a Mac or on Linux
```

On Windows, the Android app has to be built in a small Linux, because some paths get too long there.

It starts with a made-up person, so there is something to see before it knows anything about you.

## The serious part

- [What works, what's untested and what's next](docs/status.md)
- [How it gets onto a phone, with accounts and prices](docs/install.md)
- [Why it's built this way](docs/decisions.md)
- [What iPhones and Android phones allow, with sources](docs/phones.md)
- [Which files it reads and writes](web/docs/files.md)
- [Up to which point it follows the web app](docs/web-app.md)

<sub>Map by [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/), data from
[OpenStreetMap](https://www.openstreetmap.org/copyright). Country borders from [Natural Earth](https://www.naturalearthdata.com/), whose maps are free
for anyone. Cities near your photos from [GeoNames](https://www.geonames.org), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened
for this app. Icons on Android are Google's [Material Symbols](https://github.com/google/material-design-icons), under the Apache License 2.0.</sub>
