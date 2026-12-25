import CoreLocation
import Foundation

public struct NoPlaceYet: Error, CustomLocalizedStringResourceConvertible {
  public var localizedStringResource: LocalizedStringResource { "Traces knows no place yet. Turn on Places in its Data tab first." }
}

/// Writes down where the iPhone was. iOS tells when someone arrives at a place and when they leave it, also while the app is
/// closed, and starts the app in the background for that. Nothing else runs, so it takes hardly any battery.
public final class Places: NSObject, CLLocationManagerDelegate {
  public static let shared = Places()

  private static let isOnKey = "places are saved"
  private static let openKey = "the visit that goes on"
  /// A long stay is written down every so often, because Traces takes no longer gap than 18 hours for a stay.
  private static let still: TimeInterval = 6 * 60 * 60
  /// Two reports are about the same visit when their arrival differs by less.
  private static let same: TimeInterval = 60
  /// A position that is this far off, in meters, says nothing about a place.
  private static let tooRough: CLLocationAccuracy = 400

  private let manager = CLLocationManager()
  private let defaults = UserDefaults.standard
  private var waiting: [CheckedContinuation<CLLocation?, Never>] = []
  var onChange: (() -> Void)?

  var isOn: Bool { defaults.bool(forKey: Self.isOnKey) }
  var status: CLAuthorizationStatus { manager.authorizationStatus }
  /// Someone can tell an app only roughly where they are. Then it is off by kilometers, and no place can be known from it.
  var isExact: Bool { manager.accuracyAuthorization == .fullAccuracy }

  private override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
  }

  /// Has to run at every start of the app, also when iOS started it in the background, or no visit arrives.
  func resume() {
    if isOn { manager.startMonitoringVisits() }
  }

  func start() {
    defaults.set(true, forKey: Self.isOnKey)
    manager.startMonitoringVisits()
  }

  func stop() {
    defaults.set(false, forKey: Self.isOnKey)
    defaults.removeObject(forKey: Self.openKey)
    manager.stopMonitoringVisits()
  }

  /// iOS asks in two steps: first for the time while the app is open, and only then for always.
  func ask() {
    if status == .notDetermined { manager.requestWhenInUseAuthorization() } else { manager.requestAlwaysAuthorization() }
  }

  /// Saves the place where the iPhone is now, when someone opens the app.
  func saveNow() async throws {
    guard isOn, let here = await locate(), here.horizontalAccuracy <= Self.tooRough else { return }
    try write(here.coordinate, at: here.timestamp)
  }

  /// A word from an automation, such as "sleep" or "Car connected", with the last known place.
  public func saveMoment(_ word: String) async throws {
    let text = word.components(separatedBy: CharacterSet(charactersIn: "|\n\r")).joined(separator: " ").trimmingCharacters(in: .whitespaces)
    guard !text.isEmpty else { return }
    // What the iPhone knows already is good enough. Looking for a better place could take longer than an automation may.
    let here = manager.location.flatMap { $0.horizontalAccuracy <= Self.tooRough ? $0.coordinate : nil }
    guard let place = here ?? lastWritten() else { throw NoPlaceYet() }
    try write(place, at: Date(), extra: "event \(text)")
  }

  // MARK: What iOS reports

  public func locationManager(_ manager: CLLocationManager, didVisit visit: CLVisit) {
    guard isOn, isExact else { return }
    do { try note(visit) } catch { NSLog("Traces could not write a visit down: \(error)") }
  }

  /// `internal` for the tests, because nobody can make a visit happen on a computer.
  func note(_ visit: CLVisit) throws {
    let arrived = visit.arrivalDate == .distantPast ? nil : visit.arrivalDate
    if visit.departureDate == .distantFuture {
      // iOS doesn't always know when someone arrived. That they are there now is certain.
      try write(visit.coordinate, at: arrived ?? Date())
      defaults.set((arrived ?? Date()).timeIntervalSince1970, forKey: Self.openKey)
      return
    }
    let open = defaults.object(forKey: Self.openKey) as? Double
    defaults.removeObject(forKey: Self.openKey)
    let isKnown = open != nil && (arrived == nil || abs(arrived!.timeIntervalSince1970 - open!) < Self.same)
    if let arrived, !isKnown { try write(visit.coordinate, at: arrived) }
    // From the arrival to the departure, iOS says that the iPhone was there all the time.
    if let from = arrived ?? open.map(Date.init(timeIntervalSince1970:)) {
      var moment = from.addingTimeInterval(Self.still)
      while moment < visit.departureDate.addingTimeInterval(-Self.still / 2) {
        try write(visit.coordinate, at: moment)
        moment += Self.still
      }
    }
    try write(visit.coordinate, at: visit.departureDate)
  }

  public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) { answer(locations.last) }

  public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { answer(nil) }

  public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { onChange?() }

  // MARK: Finding and writing

  private func locate() async -> CLLocation? {
    guard status == .authorizedAlways || status == .authorizedWhenInUse else { return nil }
    return await withCheckedContinuation { continuation in
      DispatchQueue.main.async {
        self.waiting.append(continuation)
        if self.waiting.count == 1 { self.manager.requestLocation() }
      }
    }
  }

  private func answer(_ location: CLLocation?) {
    let asked = waiting
    waiting = []
    asked.forEach { $0.resume(returning: location) }
  }

  private func write(_ place: CLLocationCoordinate2D, at moment: Date, extra: String? = nil) throws {
    let position = String(format: "%.5f | %.5f", locale: Locale(identifier: "en_US_POSIX"), place.latitude, place.longitude)
    let line = [SavedFiles.text(of: moment), position, extra].compactMap { $0 }.joined(separator: " | ")
    try SavedFiles.add(line, to: "places-\(SavedFiles.day(of: moment, as: "yyyy-MM")).txt")
    defaults.set([place.latitude, place.longitude], forKey: "last place")
  }

  private func lastWritten() -> CLLocationCoordinate2D? {
    guard let place = defaults.array(forKey: "last place") as? [Double], place.count == 2 else { return nil }
    return CLLocationCoordinate2D(latitude: place[0], longitude: place[1])
  }
}
