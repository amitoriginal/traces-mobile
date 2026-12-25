import Foundation

/// The plain files that Traces writes by itself. They lie in the folder that the Files app shows under On My iPhone, in the form
/// that web/docs/files.md describes, so the app reads them like any other file.
public enum SavedFiles {
  public static var folder: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] }

  /// Where the app keeps its storage, out of sight of the Files app. Steps come from Health, and Apple allows no health data in
  /// iCloud, so it stays out of the backup. What the iPhone saved by itself comes back from the files, from Health and from Photos.
  static let storage: URL = {
    var folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Storage", isDirectory: true)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? folder.setResourceValues(values)
    return folder
  }()

  /// One after the other, because a visit can be reported while a shortcut hands something on.
  private static let queue = DispatchQueue(label: "io.github.amitoriginal.traces.files")
  // Without this, a file could only be opened while the iPhone is unlocked, and most places are saved in a pocket.
  static let protection = Data.WritingOptions.completeFileProtectionUntilFirstUserAuthentication

  /// Adds lines to the files of their months, by the clock of each place.
  static func add(_ lines: [Line], extra: String? = nil) throws {
    for line in lines {
      let position = String(format: "%.5f | %.5f", locale: Locale(identifier: "en_US_POSIX"), line.spot.lat, line.spot.lon)
      let text = [text(of: line.at, zone: line.zone), position, extra].compactMap { $0 }.joined(separator: " | ")
      try add(text, to: "places-\(day(of: line.at, as: "yyyy-MM", zone: line.zone)).txt")
    }
  }

  private static func add(_ line: String, to name: String) throws {
    try queue.sync {
      let file = folder.appendingPathComponent(name)
      let data = Data((line + "\n").utf8)
      // Only a file that isn't there is made. One that just can't be opened now holds a whole month.
      guard FileManager.default.fileExists(atPath: file.path) else { return try data.write(to: file, options: [.withoutOverwriting, protection]) }
      let handle = try FileHandle(forWritingTo: file)
      defer { try? handle.close() }
      let end = try handle.seekToEnd()
      do {
        try handle.write(contentsOf: data)
      } catch {
        // Half a line can be read as another place, so one that found no room is taken back.
        try? handle.truncate(atOffset: end)
        throw error
      }
    }
  }

  public static func write(_ text: String, as name: String) throws {
    try queue.sync { try Data(text.utf8).write(to: folder.appendingPathComponent(name), options: [.atomic, protection]) }
  }

  /// A moment as a clock in this time zone shows it, such as 2026-12-16T08:00:00+01:00.
  static func text(of moment: Date, zone: TimeZone = .current) -> String {
    let format = ISO8601DateFormatter()
    format.timeZone = zone
    return format.string(from: moment)
  }

  /// The day of a moment, or its month with `yyyy-MM`, whatever calendar and language the iPhone uses.
  public static func day(of moment: Date, as pattern: String = "yyyy-MM-dd", zone: TimeZone = .current) -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.timeZone = zone
    format.dateFormat = pattern
    return format.string(from: moment)
  }
}
