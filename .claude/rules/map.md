---
paths:
  - "src/map/**"
  - "src/ui/MapPage.tsx"
  - "src/ui/Stage.tsx"
  - "src/ui/OpenStop.tsx"
  - "scripts/world.mjs"
---

# Maps

There are two drawings below everything. Country outlines from Natural Earth ship with the app (`assets/world.geojson`, made by
`scripts/world.mjs`). The street map comes from OpenFreeMap and is loaded only while its switch is on. The outlines lie below the streets,
so a map without a connection is never empty.

## Keep these, they each fixed a real problem

- **Every layer names the one below it** (`afterId`). On Android the library keeps its layers in a hash map, and puts them back in any order when the
  drawing below changes. The grey line of the whole route then lay above the green one.
- **Taps are worked out here** (`touch.ts`). A button inside a `Marker` gets no taps on Android. The library's own `onPress` works, but takes the
  first marker it finds and not the one on top. On an iPhone the event carries the place of the marker and not of the finger, but the marker is the right one.
- **Circles stand from their corner** (`anchor="top-left"` with half their size as `offset`). From the middle, Android leaves a circle where it was
  when its size changes.
- **Each marker has a `zIndex`.** Without it, the iPhone puts the one farther south on top.
- **`Reachable.tsx` repeats what stands on the map, unseen, on Android.** The library gives its markers no size there, so a screen reader, a switch or a
  voice found none of them. A finger goes through to the map.
- **`FARTHEST` is 0.** The library refuses anything farther, with an error on Android.
- **The style is changed before it is used** (`style.ts`): it refuses any address but the one of the street map, and puts the outlines below.
- **A map that scrolls with its page** is drawn in another way on Android (`androidView="texture"`), or it trails behind the page.

## How it moves

- `camera.ts` works out where the camera has to stand, so places lie between the controls and the panel, also when the map is tilted. The library
  only gets the result. `projector` is the way back: from a place to a point on the screen. Tests compare both with the library's own numbers.
- `BaseMap.tsx` tells through `onSeen` what the map shows now, and whether a finger moved it. Whoever moved it keeps that view: `DayMap` then only
  keeps the open number in sight and doesn't show the whole day again.
- `Stage.tsx` measures what floats on the map, and hands it on as `covered`.

## The emulator

Android's old software graphics (`-gpu swiftshader_indirect`) draw no names on maps. Start the emulator with `-gpu swangle`.
