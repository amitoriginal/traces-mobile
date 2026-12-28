// Runs without an iPhone: swiftc ios/Visits.swift tests/main.swift -o /tmp/visits && /tmp/visits
import Foundation

let berlin = TimeZone(identifier: "Europe/Berlin")!, newYork = TimeZone(identifier: "America/New_York")!
let home = Spot(lat: 48.2, lon: 16.3), office = Spot(lat: 48.25, lon: 16.4)
/// Close enough for a test: a degree is about 111 kilometers.
func meters(_ a: Spot, _ b: Spot) -> Double { hypot(a.lat - b.lat, a.lon - b.lon) * 111_000 }
func at(_ text: String) -> Date { ISO8601DateFormatter().date(from: text)! }
func text(_ line: Line) -> String {
  let format = ISO8601DateFormatter()
  format.timeZone = line.zone
  return "\(format.string(from: line.at)) \(line.spot == home ? "home" : line.spot == office ? "office" : "elsewhere")"
}

/// Goes through reports one after the other, and gives the lines that they lead to.
func lines(_ visits: Visit...) -> [String] {
  var open: OpenVisit?
  return visits.flatMap { visit in
    let next = Visits.next(open, visit, metersBetween: meters)
    open = next.open
    return next.lines.map(text)
  }
}

var failed = 0
func check(_ what: String, _ found: [String], _ wanted: [String]) {
  if found == wanted { return print("ok: \(what)") }
  failed += 1
  print("WRONG: \(what)\n  found:  \(found)\n  wanted: \(wanted)")
}

let eight = at("2026-12-16T08:00:00Z"), ten = at("2026-12-16T10:00:00Z")
check("writes an arrival once, and then the departure", lines(
  Visit(spot: home, arrived: eight, reported: eight + 300, zone: berlin),
  Visit(spot: home, arrived: eight + 5, left: ten, reported: ten + 300, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T11:00:00+01:00 home"])
check("writes both when only the end is reported", lines(Visit(spot: home, arrived: eight, left: ten, reported: ten, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T11:00:00+01:00 home"])
check("says now and then that a long stay went on", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: home, arrived: eight, left: eight + 20 * 3600, reported: eight + 20 * 3600, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T15:00:00+01:00 home", "2026-12-16T21:00:00+01:00 home", "2026-12-17T05:00:00+01:00 home"])
check("links a departure without an arrival to the visit at that place", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: Spot(lat: 48.2005, lon: 16.3), arrived: nil, left: ten, reported: ten, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T11:00:00+01:00 home"])
check("but not to one at another place, whose end was never reported", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: office, arrived: nil, left: eight + 20 * 3600, reported: eight + 20 * 3600, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-17T05:00:00+01:00 office"])
check("writes no weeks at home of which nobody knows anything", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: home, arrived: nil, reported: eight + 35 * 86400, zone: berlin),
  Visit(spot: home, arrived: nil, left: eight + 35 * 86400 + 7200, reported: eight + 35 * 86400 + 7200, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2027-01-20T09:00:00+01:00 home", "2027-01-20T11:00:00+01:00 home"])
check("and none when only the departure is reported", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: home, arrived: nil, left: eight + 35 * 86400, reported: eight + 35 * 86400, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2027-01-20T09:00:00+01:00 home"])
let early = Visit(spot: home, arrived: eight, left: ten, reported: ten + 300, zone: berlin)
check("leaves out what was before places were turned on", [Visits.since(ten + 60, early), Visits.since(eight + 60, early), Visits.since(eight - 60, early), Visits.since(nil, early)]
  .map { visit in visit.map { "\($0.arrived == nil ? "end only" : "all")" } ?? "nothing" }, ["nothing", "end only", "all", "all"])
let weekend = OpenVisit(spot: home, since: eight, zone: "Europe/Berlin"), sunday = eight + 40 * 3600
check("knows whether someone is still there", [
  Visits.isStillThere(weekend, seen: nil, now: eight + 17 * 3600, metersBetween: meters),
  Visits.isStillThere(weekend, seen: nil, now: sunday, metersBetween: meters),
  Visits.isStillThere(weekend, seen: (home, sunday - 600, 50), now: sunday, metersBetween: meters),
  Visits.isStillThere(weekend, seen: (home, sunday - 600, 5000), now: sunday, metersBetween: meters),
  Visits.isStillThere(weekend, seen: (office, sunday - 600, 50), now: sunday, metersBetween: meters),
  Visits.isStillThere(weekend, seen: (office, eight - 600, 50), now: eight + 3600, metersBetween: meters),
].map { "\($0)" }, ["true", "false", "true", "false", "false", "true"])
check("knows a ride from another word", ["Car connected", "car disconnected", "Bluetooth OFF", "sleep", "Off to bed"].map { "\(Visits.isRide($0))" },
  ["true", "true", "true", "false", "false"])
check("says that someone is there now when the arrival is unknown", lines(Visit(spot: home, arrived: nil, reported: ten, zone: berlin)), ["2026-12-16T11:00:00+01:00 home"])
check("keeps the clock of an airport that was left by plane", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: home, arrived: eight, left: ten, reported: ten + 9 * 3600, zone: newYork),
  Visit(spot: office, arrived: ten + 9 * 3600, reported: ten + 9 * 3600, zone: newYork)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T11:00:00+01:00 home", "2026-12-16T14:00:00-05:00 office"])
check("writes nothing about a place that is only roughly known", lines(
  Visit(spot: home, isExact: false, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: home, isExact: false, arrived: eight, left: ten, reported: ten, zone: berlin)), [])
check("but takes a rough end for the visit it belongs to", lines(
  Visit(spot: home, arrived: eight, reported: eight, zone: berlin),
  Visit(spot: Spot(lat: 48.21, lon: 16.3), isExact: false, arrived: eight, left: ten, reported: ten, zone: berlin)),
  ["2026-12-16T09:00:00+01:00 home", "2026-12-16T11:00:00+01:00 home"])
if failed > 0 { exit(1) }
