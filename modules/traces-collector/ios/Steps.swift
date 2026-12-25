import Foundation
import HealthKit

/// Reads steps, distance and floors of whole days from Health. It never writes there.
struct Steps {
  static let store = HKHealthStore()
  private static let kinds: [(name: String, type: HKQuantityType, unit: HKUnit)] = [
    ("steps", HKQuantityType(.stepCount), .count()),
    ("metres", HKQuantityType(.distanceWalkingRunning), .meter()),
    ("floors", HKQuantityType(.flightsClimbed), .count()),
  ]

  static var isAvailable: Bool { HKHealthStore.isHealthDataAvailable() }

  /// iOS doesn't tell an app whether it may read, only whether it has asked. Without a yes, Health simply gives nothing.
  static func hasAsked() async throws -> Bool {
    try await store.statusForAuthorizationRequest(toShare: [], read: Set(kinds.map(\.type))) == .unnecessary
  }

  static func ask() async throws {
    try await store.requestAuthorization(toShare: [], read: Set(kinds.map(\.type)))
  }

  /// One entry for each day from one to another that has anything. Health counts an iPhone and a watch only once.
  static func read(from: Date, to: Date) async throws -> [[String: Any]] {
    var days: [String: [String: Any]] = [:]
    for kind in kinds {
      for (day, value) in try await sums(of: kind.type, in: kind.unit, from: from, to: to) { days[day, default: ["date": day]][kind.name] = value }
    }
    return days.keys.sorted().map { days[$0]! }
  }

  private static func sums(of type: HKQuantityType, in unit: HKUnit, from: Date, to: Date) async throws -> [(String, Double)] {
    let calendar = Calendar.current
    let start = calendar.startOfDay(for: from)
    let query = HKStatisticsCollectionQueryDescriptor(
      predicate: .quantitySample(type: type, predicate: HKQuery.predicateForSamples(withStart: start, end: to)),
      options: .cumulativeSum, anchorDate: start, intervalComponents: DateComponents(day: 1))
    var found: [(String, Double)] = []
    do {
      try await query.result(for: store).enumerateStatistics(from: start, to: to) { statistics, _ in
        if let sum = statistics.sumQuantity() { found.append((SavedFiles.day(of: statistics.startDate), sum.doubleValue(for: unit))) }
      }
    } catch let error as HKError where error.code == .errorNoData {
      // Someone who never climbed stairs still walked.
    }
    return found
  }
}
