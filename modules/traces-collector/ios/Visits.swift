import Foundation

/// A place in degrees.
struct Spot: Codable, Equatable {
  var lat: Double
  var lon: Double
}

/// What iOS reports about a visit. It comes once when the visit begins and once when it is over, and either time can be unknown.
struct Visit {
  var spot: Spot
  /// Whether the place is known well enough to say anything about it.
  var isExact = true
  var arrived: Date?
  var left: Date?
  /// When the report came, and in which time zone the iPhone was then.
  var reported: Date
  var zone: TimeZone
}

/// The visit that goes on: where, since when, and by the clock of which time zone.
struct OpenVisit: Codable, Equatable {
  var spot: Spot
  var since: Date
  var zone: String
}

/// A line for a file of places.
struct Line: Equatable {
  var spot: Spot
  var at: Date
  var zone: TimeZone
}

/// Turns the reports of iOS into the few lines that say something: when someone arrived, when they left, and every few hours that they
/// were still there. It needs nothing of an iPhone, so tests/main.swift can go through what no simulator reports.
enum Visits {
  /// Traces takes no longer gap than this for a stay.
  static let longest: TimeInterval = 18 * 60 * 60
  static let still: TimeInterval = 6 * 60 * 60
  /// Two reports are about the same visit when their arrival differs by less.
  static let sameTime: TimeInterval = 60
  /// Without an arrival, they are when they lie this close to each other, in meters, and the visit began not too long ago. The app counts
  /// 200 meters as one place, too.
  static let samePlace = 200.0
  /// A position that is this far off, in meters, says nothing about a place.
  static let tooRough = 400.0

  /// A report without what was before places were turned on. That was not to be saved, or it was deleted a moment ago, and iOS still knows
  /// it. Nothing when all of the visit was before.
  static func since(_ start: Date?, _ visit: Visit) -> Visit? {
    guard let start else { return visit }
    if let left = visit.left, left < start { return nil }
    guard let arrived = visit.arrived, arrived < start else { return visit }
    var visit = visit
    visit.arrived = nil
    return visit
  }

  /// Whether someone is surely still where the visit began that goes on. iOS reports only some time later that they left, so it must have begun not
  /// too long ago, or the iPhone was seen there since.
  static func isStillThere(_ open: OpenVisit, seen: (spot: Spot, at: Date, accuracy: Double)?, now: Date, metersBetween: (Spot, Spot) -> Double) -> Bool {
    var last = open.since
    if let seen, seen.at > open.since {
      if metersBetween(seen.spot, open.spot) > max(samePlace, seen.accuracy) { return false }
      if (0...tooRough).contains(seen.accuracy) { last = seen.at }
    }
    return now.timeIntervalSince(last) < longest
  }

  /// Whether a word is about a ride, such as "Car disconnected". The app reads the same words as its beginning and its end.
  static func isRide(_ word: String) -> Bool { word.range(of: " (connected|disconnected|on|off)$", options: [.regularExpression, .caseInsensitive]) != nil }

  /// The lines to write for a report, and the visit that goes on after it.
  static func next(_ open: OpenVisit?, _ visit: Visit, metersBetween: (Spot, Spot) -> Double) -> (lines: [Line], open: OpenVisit?) {
    let known = open.flatMap { before in
      if let arrived = visit.arrived { return abs(arrived.timeIntervalSince(before.since)) < sameTime ? before : nil }
      // Someone can be back home after weeks of which iOS knew nothing, because the iPhone was off. They weren't at home all that time.
      return (visit.left ?? visit.reported).timeIntervalSince(before.since) < longest && metersBetween(before.spot, visit.spot) <= samePlace ? before : nil
    }
    guard let left = visit.left else {
      if known != nil { return ([], known) }
      guard visit.isExact else { return ([], nil) }
      // iOS doesn't always know when someone arrived. That they are there now is certain.
      let since = visit.arrived ?? visit.reported
      return ([Line(spot: visit.spot, at: since, zone: visit.zone)], OpenVisit(spot: visit.spot, since: since, zone: visit.zone.identifier))
    }
    guard known != nil || visit.isExact else { return ([], nil) }
    let spot = known?.spot ?? visit.spot
    // The clock of the place. iOS often reports the end of a visit only after a flight, and the one of now shows another hour.
    let zone = known.flatMap { TimeZone(identifier: $0.zone) } ?? visit.zone
    var moments: [Date] = []
    if known == nil, let arrived = visit.arrived { moments.append(arrived) }
    // From the arrival to the departure, iOS says that the iPhone was there all the time.
    if let from = known?.since ?? visit.arrived {
      var moment = from.addingTimeInterval(still)
      while moment < left.addingTimeInterval(-still / 2) {
        moments.append(moment)
        moment += still
      }
    }
    return ((moments + [left]).map { Line(spot: spot, at: $0, zone: zone) }, nil)
  }
}
