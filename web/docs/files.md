# Files the app reads

The shortcuts write these files and the app reads them. The **Data** tab in the app has the steps for each shortcut, and [shortcuts.md](shortcuts.md) has descriptions for Siri.
A file is recognized by how its name starts, and it must be a text file or `.geojson`. Everything else is ignored.
Folders inside the chosen one are read too, so choose the Traces folder itself and not one around it.

The examples below are part of the tests, so they always match what the app can read.

## For every file

- Plain text, one thing per line.
- Dates are ISO 8601 in the phone's own time, such as `2026-12-16T08:00:00+01:00`. The part after the time is optional.
- Numbers may be written the way the phone's region writes them, such as `5,321` steps or `4,2` km.
- A line that can't be read is counted and reported under **Loaded files** in the Data tab. The rest of the file is still
  used.
- Saves may overlap, and they should: that repairs gaps. Loading the same files again changes nothing.
- Loading skips a file it read before when its size and the moment of its last change are the same, the reader hasn't
  changed (`READER` in `src/data/parse.ts`) and the file could be opened. **Read all files again**, under Loaded files in
  the Data tab, reads every one.
- Loading a whole folder forgets the files that are no longer in it, so Loaded files stops listing them. What they added
  stays. A folder without any file of Traces changes nothing.
- When two files hold the same day of screen time, as after Keep Both, the one that changed last counts.
- A problem is said once, when the file is new or has changed. After that it stays only under Loaded files.

## Steps, distance and floors: `health…`

`saved` with the time of saving. Then for each measure its name, a list of dates and a list of values. Save steps
writes the last 60 days into a new file on each run, `health-<day>.txt`. Save steps year writes one calendar year into
a file named after the year alone, such as `health-2025.txt`. Files with other names that start with `health` still
load.

```text health-2026-12-16.txt
saved 2026-12-16T21:30:00
steps
2026-12-13T00:00:00
2026-12-14T00:00:00
2026-12-15T00:00:00
2026-12-16T00:00:00
4102
8012
6540
5321
distance km
2026-12-13T00:00:00
2026-12-14T00:00:00
2026-12-15T00:00:00
2026-12-16T00:00:00
2.9
5.8
4.6
3.7
floors
2026-12-14T00:00:00
2026-12-16T00:00:00
6
3
```

A year file is the same, from 1 January to 31 December, or up to the day of saving for this year:

```text health-2025.txt
saved 2026-12-22T10:05:00
steps
2025-01-01T00:00:00
2025-01-02T00:00:00
2025-12-31T00:00:00
6230
8120
4410
```

- Any measure can be missing. Distance can also be `distance mi` or `distance m`.
- There must be one value per day. Repeated days mean the shortcut isn't grouping by day, and that measure is refused.
- A measure with any other name is reported, and changes nothing in the ones above and below it.
- **The oldest day is dropped** when the file covers three days or more, in case the search began partway through it.
  The file before has it in full. A file named after a year keeps it, because its search starts at midnight on
  1 January. Spaces around the year in its name are fine.
- A year file without steps, such as one for a year before the first iPhone, is no problem. Any other empty file is.
- **The highest total wins** when files disagree. A day's total only grows, so the highest one is the most complete. A run
  of Save steps far away from home could cut the days at other hours, and then make some totals too high. Whether Health does
  that isn't known.
- The day of saving counts as unfinished. It stays out of averages until a later save includes it.
- Health leaves out days without stairs. They count as zero floors if the file has floors at all.

## Places: `places…`

One place per line: date, latitude, longitude and city. Weather, battery, song and event can follow in any order. Other
fields, such as `charger` and `focus` from the Save places shortcut, stay in the file but aren't read yet.

```text places-2026-12.txt
2026-12-16T08:00:00 | 52.36639 | 4.90339 | Amsterdam
2026-12-16T13:00:00 | 52.34026 | 4.87383 | Amsterdam | weather 9°C Light rain | battery 64% | song Blue in Green
2026-12-16T19:00:00 | 52.36671 | 4.90443
2026-12-16T22:45:00 | 52.36671 | 4.90443 | Amsterdam | battery 81 | charger Yes | focus Do Not Disturb | event sleep
2026-12-17T07:05:00 | 52.36671 | 4.90443 | Amsterdam | battery 100 | charger No | focus  | event wake up
2026-12-17T08:24:00 | 52.36671 | 4.90443 | Amsterdam | battery 97 | charger No | focus  | event Car connected
2026-12-17T08:47:00 | 52.34026 | 4.87383 | Amsterdam | battery 99 | charger Yes | focus  | event Car disconnected
```

- One file per month, such as `places-2026-12.txt`. The shortcut makes the name from the date. Names starting with
  `location` are read too, as earlier setups made them.
- A save when leaving and one when arriving make the time of a journey exact. Otherwise it can look longer than it was.
- Saves within 200 meters of each other count as one place, and within about 30 km as one area.
- **An event** is a word that another shortcut hands to Save places. The Day tab lists it as it was written, such as
  `alarm stopped`, except for these (`src/stats/moments.ts`):
  - `sleep` or `bedtime`, and `wake up`, `woke up` or `awake`, show as *Went to sleep* and *Woke up*. The time between
    the two is shown as sleep, if both were saved and lie at most 16 hours apart.
  - A text that ends in `connected` or `on` lasts until the same text with `disconnected` or `off`, if that comes on the
    same day. So `Car connected` and `Car disconnected` become one ride, also when it ends after midnight. If they lie more
    than 6 hours apart, saves are missing in between, and both stand on their own. `on` and `off` have no such limit.
  - The same event within five minutes counts once, because two triggers can save it.
  - Two saves in the same second at the same place are one, and it keeps the event that either of them has.

## Photo places: `photos…`

One photo per line. Only dates and positions are saved, not the pictures.

```text photos-2026-12-16.txt
2026-12-13T15:20:00 | 48.2082 | 16.3738
2026-12-13T15:31:00 | 48.2091 | 16.3752
2026-12-13T18:02:00 |  | 
```

- A photo without a location, such as one that someone sent, leaves its position empty. That is no problem, unless no
  photo in the file has one.
- Save photos year adds one photo at a time to a file named after the day it starts from, such as
  `photos-from-2026-01-01.txt`. It can stop halfway, so Loaded files says up to which day a photo file goes, also when the
  last photos have no location. It names no day when the photos aren't in order, the oldest first, because then nobody can
  tell what is missing. Photos dated after today don't count for that.
- A laptop with Windows can read the photos of an iPhone over a cable, and writes a file for each year, such as `photos-2024.txt`
  ([how](shortcuts.md#old-photos-from-a-laptop-with-windows)). It has the videos too, but nothing without a position. Its times are
  those of the clocks where the photo was taken, with their time zone since about 2019.
- On a day with other saves, photos count for that day only where one of those saves was made too, because a photo can
  come from someone else's phone. The Map counts every photo.
- Photos come without a city, so the app says which one they were taken near, from a list of its own.
- A photo counts once, however many files have it, also when its position is a meter off in one of them. Shortcuts writes
  its time in the zone where the phone is at that moment, so after a trip abroad two files can hold two times for the same
  photo. The one that fits its position stays.
- A photo dated in the future comes from a camera with a wrong clock. It is no visit and no trip.

## Screen time: `screentime-<day>`

The day is in the file name, because the text doesn't contain it. One app per line, as Apple's action writes it.
Save screen time writes one file a day at 11:00, for the day before, or for the day the Data tab's button hands it.

```text screentime-2026-12-14.txt
Safari (1h 35m)
Messages (25m)
Maps (4m)
```

With `hour` lines in between, the app knows when each app was used. `hour 8` means from 8:00 to 9:00.

```text screentime-2026-12-15.txt
hour 8
Safari (10m)
Mail (5m)
hour 9
hour 21
Safari (30m)
```

- A file replaces everything that was stored for that day.
- Names are tidied (`appName` in `parse.ts`). Invisible marks that set the direction of text are removed, and Apple
  puts one before some app names. Parts of iOS that are listed like apps, such as User Authentication,
  CoreServicesUIAgent and Setup, are left out. InCallService, the call screen, counts as Phone.
- English and German time units are understood. A phone set to another language gets a message under **Loaded files**
  in the Data tab.

## Calendar: `calendar…`

`saved` with the time of saving, then one event per line: start, end and title.

```text calendar-2026-12-16.txt
saved 2026-12-16T21:00:00
2026-12-14T09:30:00 | 2026-12-14T10:00:00 | Team check-in
2026-12-15T14:00:00 | 2026-12-15T15:00:00 | Project review
2026-12-16 | 2026-12-16 | Public holiday
```

- **The newest file decides each day,** so moved and deleted events disappear. The oldest day of a file that covers
  three days or more is cut off, so it can only add events. A file without any event changes nothing.
- An event without times, or one that starts at midnight and lasts about a day, counts as all day.

## Location tracks: `*.geojson`

Daily files from the free app [Overland](https://overland.p3k.app/icloud), for anyone who wants more detail than the
location shortcut gives. Times are in UTC here, and the app turns them into local time. Points close together in
time and space are thinned out.

```json 2026-12-16.geojson
{
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature", "geometry": { "type": "Point", "coordinates": [4.90339, 52.36639] }, "properties": { "timestamp": "2026-12-16T07:00:00Z" } },
    { "type": "Feature", "geometry": { "type": "Point", "coordinates": [4.87383, 52.34026] }, "properties": { "timestamp": "2026-12-16T08:10:00Z" } }
  ]
}
```

## Names and notes: `backup…`

Written by the app itself, not by a shortcut. **Save a backup**, under Names and notes in the Data tab, hands it to the share menu, and Save to
Files puts it in the Traces folder. It holds everything the person entered: the home city, names and kinds of places
(`home`, `work`, `family`, `friends` or `sport`), names of areas, notes and marks of days (`holiday`, `leave` or `sick`),
and trip names, each kept with one day of its trip.

```json backup.json
{
 "backup": "Traces",
 "version": 1,
 "savedAt": "2026-12-16T21:00:00.000Z",
 "home": { "lat": 52.3672, "lon": 4.9046 },
 "places": [{ "id": "52.3672,4.9046", "lat": 52.3672, "lon": 4.9046, "name": "Canal flat", "kind": "home" }],
 "areas": [],
 "days": [{ "day": "2026-12-10", "note": "Ice skating after work." }, { "day": "2026-12-11", "mark": "sick" }],
 "trips": [{ "day": "2026-12-05", "name": "Berlin, a long weekend" }]
}
```

- **A backup that this app hasn't seen brings its entries back** when the folder is loaded, after deleting the loaded data or
  on a new phone. What was entered here since the last backup stays next to it. Where both have something for the same place,
  day or trip, the later one counts.
- **The app's own last backup changes nothing,** also when something was removed since.
- Keep Both instead of Replace does no harm, such as `backup 2.json`: the newest one counts.
- Backups from 23 and 24 December 2026 can also have `hidden`, for days and places that were hidden from On this day.
  That option is gone, so the app leaves it alone.
- An entry that can't be read is counted and reported, and the rest is still used. A backup from a newer version of the
  app is not used at all.
- Backups saved before 21 December 2026 say `"backup": "My Dashboard"`, the app's old name. They still load.
