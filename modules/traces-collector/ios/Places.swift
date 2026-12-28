import CoreLocation
import Foundation
import UIKit

public struct NoPlace: Error, CustomLocalizedStringResourceConvertible {
  public var localizedStringResource: LocalizedStringResource { "Traces can’t tell where this iPhone is right now. Places has to be on in its Data tab, and allowed always." }
}

/// Writes down where the iPhone was. iOS tells when someone arrives at a place and when they leave it, also while the app is
/// closed, and starts the app in the background for that. Nothing else runs, so it takes hardly any battery.
/// `Visits` decides what is written.
public final class Places: NSObject, CLLocationManagerDelegate {
  public static let shared = Places()

  static let source = "places"
  /// A position of this age, in seconds, is still where the iPhone is.
  private static let recent: TimeInterval = 2 * 60
  /// How long the iPhone may look for its position while someone waits for it, and in an automation, which may take no longer.
  private static let patience: TimeInterval = 20, hurry: TimeInterval = 6

  private let manager = CLLocationManager()
  private let openVisit = Switches.folder.appendingPathComponent("visit.json")
  /// An empty file, made when places were turned on. Its time says since when. Like a switch, it can be seen before the iPhone was unlocked.
  private let started = Switches.folder.appendingPathComponent("places since")
  /// Those who wait for a position, by a number of their own.
  private var waiting: [Int: CheckedContinuation<CLLocation?, Never>] = [:]
  private var asked = 0
  /// Reports that couldn't be written down yet.
  private var reports: [Visit] = []
  var onChange: (() -> Void)?

  var isOn: Bool { Switches.isOn(Self.source) }
  var status: CLAuthorizationStatus { manager.authorizationStatus }
  /// Someone can tell an app only roughly where they are. Then it is off by kilometers, and no place can be known from it.
  var isExact: Bool { manager.accuracyAuthorization == .fullAccuracy }

  private override init() {
    super.init()
    manager.delegate = self
    // Until an iPhone was unlocked once after a restart, no file can be opened, and iOS can start the app before that.
    for moment in [UIApplication.protectedDataDidBecomeAvailableNotification, UIApplication.didBecomeActiveNotification] {
      NotificationCenter.default.addObserver(forName: moment, object: nil, queue: .main) { [weak self] _ in self?.resume() }
    }
  }

  /// Has to run at every start of the app, also when iOS started it in the background, or no visit arrives.
  func resume() {
    guard isOn else { return }
    manager.startMonitoringVisits()
    writeReports()
  }

  func start() {
    // Whoever only allows more now has places on already.
    if startedAt == nil { try? Data().write(to: started, options: .noFileProtection) }
    manager.startMonitoringVisits()
  }

  private var startedAt: Date? { try? FileManager.default.attributesOfItem(atPath: started.path)[.creationDate] as? Date }

  func stop() {
    manager.stopMonitoringVisits()
    reports = []
    try? FileManager.default.removeItem(at: openVisit)
    try? FileManager.default.removeItem(at: started)
  }

  /// iOS asks in two steps: first for the time while the app is open, and only then for always.
  func ask() {
    if status == .notDetermined { manager.requestWhenInUseAuthorization() } else { manager.requestAlwaysAuthorization() }
  }

  /// Saves the place where the iPhone is now, when someone opens the app.
  func saveNow() async throws {
    guard isOn, let here = await locate(for: Self.patience), here.horizontalAccuracy <= Visits.tooRough else { return }
    // Someone can have turned this off while the iPhone was still looking.
    guard isOn else { return }
    try SavedFiles.add([Line(spot: here.spot, at: here.timestamp, zone: .current)])
  }

  /// A word from an automation, such as "sleep" or "Car connected", with the place where the iPhone is. A place that is not certain would
  /// put someone's night into the wrong city, so then it says that it doesn't know.
  public func saveMoment(_ word: String) async throws {
    let text = word.components(separatedBy: CharacterSet(charactersIn: "|\n\r")).joined(separator: " ").trimmingCharacters(in: .whitespaces)
    guard !text.isEmpty else { return }
    let now = Date()
    guard let place = await placeNow(for: text) else { throw NoPlace() }
    try SavedFiles.add([Line(spot: place, at: now, zone: .current)], extra: "event \(text)")
  }

  private func placeNow(for word: String) async -> Spot? {
    let isGood = { (here: CLLocation) in here.horizontalAccuracy <= Visits.tooRough && here.timestamp.timeIntervalSinceNow > -Self.recent }
    // In a car, a position of some minutes ago is kilometers away, so the iPhone is asked first.
    if let found = await locate(for: Self.hurry), isGood(found) { return found.spot }
    let last = await MainActor.run { manager.location }
    if let last, isGood(last) { return last.spot }
    // Whoever says "sleep" is still where they arrived in the last 18 hours, or where the iPhone was seen since. Whoever leaves a car isn't.
    guard !Visits.isRide(word), let open = try? readOpenVisit() else { return nil }
    let seen = last.map { (spot: $0.spot, at: $0.timestamp, accuracy: $0.horizontalAccuracy) }
    return Visits.isStillThere(open, seen: seen, now: Date(), metersBetween: Self.meters) ? open.spot : nil
  }

  // MARK: What iOS reports

  public func locationManager(_ manager: CLLocationManager, didVisit visit: CLVisit) {
    guard isOn, isExact else { return }
    let report = Visit(
      spot: Spot(lat: visit.coordinate.latitude, lon: visit.coordinate.longitude), isExact: visit.horizontalAccuracy <= Visits.tooRough,
      arrived: visit.arrivalDate == .distantPast ? nil : visit.arrivalDate, left: visit.departureDate == .distantFuture ? nil : visit.departureDate,
      reported: Date(), zone: .current)
    guard let counted = Visits.since(startedAt, report) else { return }
    reports.append(counted)
    writeReports()
  }

  /// One after the other. What can't be written now stays and is tried again, when the iPhone is unlocked or with the next report.
  private func writeReports() {
    while let visit = reports.first {
      do {
        let next = try Visits.next(readOpenVisit(), visit, metersBetween: Self.meters)
        try SavedFiles.add(next.lines)
        if let open = next.open {
          try JSONEncoder().encode(open).write(to: openVisit, options: [.atomic, SavedFiles.protection])
        } else if isKept {
          try FileManager.default.removeItem(at: openVisit)
        }
        reports.removeFirst()
      } catch {
        NSLog("Traces could not write a visit down yet: \(error)")
        return
      }
    }
  }

  private var isKept: Bool { FileManager.default.fileExists(atPath: openVisit.path) }
  /// Fails when there is one that can't be read yet, because that is something else than none.
  private func readOpenVisit() throws -> OpenVisit? {
    guard isKept else { return nil }
    let data = try Data(contentsOf: openVisit)
    return try? JSONDecoder().decode(OpenVisit.self, from: data)
  }

  public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) { answer(locations.last) }

  public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { answer(nil) }

  public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { onChange?() }

  // MARK: Finding

  private func locate(for seconds: TimeInterval) async -> CLLocation? {
    guard status == .authorizedAlways || status == .authorizedWhenInUse else { return nil }
    return await withCheckedContinuation { continuation in
      DispatchQueue.main.async {
        self.asked += 1
        let number = self.asked
        self.waiting[number] = continuation
        if self.waiting.count == 1 {
          // Exactly enough comes sooner than as exactly as possible, and an automation doesn't wait.
          self.manager.desiredAccuracy = seconds <= Self.hurry ? kCLLocationAccuracyHundredMeters : kCLLocationAccuracyNearestTenMeters
          self.manager.requestLocation()
        }
        // In the background, iOS may never answer.
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { self.waiting.removeValue(forKey: number)?.resume(returning: nil) }
      }
    }
  }

  private func answer(_ location: CLLocation?) {
    let all = waiting.values
    waiting = [:]
    all.forEach { $0.resume(returning: location) }
  }

  private static func meters(_ a: Spot, _ b: Spot) -> Double {
    CLLocation(latitude: a.lat, longitude: a.lon).distance(from: CLLocation(latitude: b.lat, longitude: b.lon))
  }
}

private extension CLLocation {
  var spot: Spot { Spot(lat: coordinate.latitude, lon: coordinate.longitude) }
}
