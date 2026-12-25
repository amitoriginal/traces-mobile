import CoreLocation
import ExpoModulesCore
import Photos

public final class TracesCollectorAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    Places.shared.resume()
    return true
  }
}

public final class TracesCollectorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TracesCollector")
    Events("change")
    Constant("folder") { SavedFiles.folder.absoluteString }
    Constant("storage") { SavedFiles.storage.path }

    OnStartObserving { Places.shared.onChange = { [weak self] in self?.sendEvent("change") } }
    OnStopObserving { Places.shared.onChange = nil }

    /// `partly`: places only while the app is open, or only some of the photos. `rough`: places are off by kilometers.
    AsyncFunction("access") { (source: String) async throws -> String in
      switch source {
      case "places":
        switch Places.shared.status {
        case .authorizedAlways: return Places.shared.isExact ? "granted" : "rough"
        case .authorizedWhenInUse: return Places.shared.isExact ? "partly" : "rough"
        case .notDetermined: return "unasked"
        default: return "denied"
        }
      case "photos":
        switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
        case .authorized: return "granted"
        case .limited: return "partly"
        case .notDetermined: return "unasked"
        default: return "denied"
        }
      case "steps":
        guard Steps.isAvailable else { return "unavailable" }
        return try await Steps.hasAsked() ? "granted" : "unasked"
      default:
        // No app on an iPhone may read how long others were used. A shortcut hands that on, see app-intents.
        return "unavailable"
      }
    }

    AsyncFunction("ask") { (source: String) async throws in
      switch source {
      case "places": await MainActor.run { Places.shared.ask() }
      case "photos": _ = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
      case "steps": try await Steps.ask()
      default: break
      }
    }

    Function("isOn") { (source: String) -> Bool in Switches.isOn(source) }
    // What runs while the app is closed begins and ends with its switch.
    AsyncFunction("turn") { (source: String, on: Bool) throws -> Void in
      try Switches.turn(source, on: on)
      if source == Places.source { on ? Places.shared.start() : Places.shared.stop() }
    }.runOnQueue(.main)
    AsyncFunction("savePlaceNow") { () async throws in try await Places.shared.saveNow() }

    AsyncFunction("readSteps") { (from: Double, to: Double) async throws -> [[String: Any]] in
      try await Steps.read(from: Date(timeIntervalSince1970: from / 1000), to: Date(timeIntervalSince1970: to / 1000))
    }

    /// When and where photos were taken, the oldest first. No picture is opened, and those without a place are left out. One from a
    /// friend can come weeks after it was taken, and Photos doesn't say when it came. So the weeks before are looked at each time.
    AsyncFunction("readPhotos") { (since: Double) -> [String] in
      let options = PHFetchOptions()
      let weeks: TimeInterval = 60 * 24 * 60 * 60
      options.predicate = NSPredicate(format: "creationDate > %@", Date(timeIntervalSince1970: max(0, since / 1000 - weeks)) as NSDate)
      options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
      var lines: [String] = []
      PHAsset.fetchAssets(with: .image, options: options).enumerateObjects { photo, _, _ in
        guard let moment = photo.creationDate, let place = photo.location?.coordinate else { return }
        // Written out, because a plain number close to zero would come as 5e-05.
        lines.append(SavedFiles.text(of: moment) + String(format: " | %.6f | %.6f", locale: Locale(identifier: "en_US_POSIX"), place.latitude, place.longitude))
      }
      return lines
    }
  }
}
