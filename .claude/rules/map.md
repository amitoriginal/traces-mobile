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
- **One tap gets one answer** (`useTaps.ts`). An iPhone can tell about the same tap twice, for the marker and for the map below it, and the second one opened again what
  the first had closed. It also tells the map about an old tap when a marker that was tapped changes its size. So nothing is answered without a finger that just came down,
  and nothing after the map began to move. The map waits for a second tap before it tells about the first, and can use up the answer of the next one. So a circle still opens then, and only doesn't close.
- **Circles stand from their corner** (`anchor="top-left"` with half their size as `offset`). From the middle, Android leaves a circle where it was
  when its size changes.
- **Each marker has a `zIndex`.** Without it, the iPhone puts the one farther south on top.
- **`Reachable.tsx` repeats what stands on the map, unseen.** The library gives its markers no size on Android, so a screen reader, a switch or a voice found none of
  them, and on an iPhone only how many there are. The map itself is hidden from them on both. A finger goes through to the map. A second activation closes what is open, because
  nobody can tap beside it without seeing the map.
- **`FARTHEST` is 0.** The library refuses anything farther, with an error on Android.
- **The style is changed before it is used** (`style.ts`): it refuses any address but the one of the street map, and puts the outlines below.
- **A map that scrolls with its page** is drawn in another way on Android (`androidView="texture"`), or it trails behind the page.

## How it moves

- `camera.ts` works out where the camera has to stand, so places lie between the controls and the panel, also when the map is tilted. The library
  only gets the result. `projector` is the way back: from a place to a point on the screen. Tests compare both with the library's own numbers.
- `BaseMap.tsx` tells through `onSeen` what the map shows now, and whether a finger moved it. Whoever moved it keeps that view: `DayMap` then only
  keeps the open number in sight and doesn't show the whole day again.
- `Stage.tsx` measures what floats on the map, and hands it on as `covered`. That includes the notice about a missing connection, or it hides places.
- **Longitudes go the shorter way around the world,** in the camera, in `projector` and on a route (`unrolled`). Otherwise Tokyo and Los Angeles lie at the two ends of a map that
  can't show both. Whatever is given to a marker or to the rules has to be `rolled` back.
- **What a finger does is compared with the view before the gesture** (`onRegionWillChange`). Each event tells only of a small step, and a tilt by hand once went unnoticed.
- What only matters once the map stands still (`isOver`) isn't worked out for every picture on the way: which places are in sight, and `Reachable`.
- Whoever asked their phone for less motion gets jumps instead of flights (`src/ui/motion.ts`).

## The streets

`streets.ts` asks for the street map once for all maps. When that fails, it takes the last one from the phone, and `useStreets().unavailable` lets the map say that there is no
connection, because then there can be holes in it. The library keeps the parts that were looked at. *Delete all data* removes them.

## The emulator

Android's old software graphics (`-gpu swiftshader_indirect`) draw no names on maps. Start the emulator with `-gpu swangle`.
