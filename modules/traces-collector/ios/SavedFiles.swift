import Foundation

/// The plain files that Traces writes by itself. They lie in the folder that the Files app shows under On My iPhone, in the form
/// that web/docs/files.md describes, so the app reads them like any other file.
public enum SavedFiles {
  public static var folder: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] }

  /// Where the app keeps its storage, out of sight of the Files app. Steps come from Health, and Apple allows no health data in
  /// iCloud, so it stays out of the backup. Everything in it comes back from the files, from Health and from Photos.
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
  private static let protection = Data.WritingOptions.completeFileProtectionUntilFirstUserAuthentication

  public static func add(_ line: String, to name: String) throws {
    try queue.sync {
      let file = folder.appendingPathComponent(name)
      let data = Data((line + "\n").utf8)
      guard let handle = try? FileHandle(forWritingTo: file) else { return try data.write(to: file, options: protection) }
      defer { try? handle.close() }
      try handle.seekToEnd()
      try handle.write(contentsOf: data)
    }
  }

  public static func write(_ text: String, as name: String) throws {
    try queue.sync { try Data(text.utf8).write(to: folder.appendingPathComponent(name), options: [.atomic, protection]) }
  }

  /// A moment as the clock of this iPhone shows it, with its time zone, such as 2026-12-16T08:00:00+01:00.
  static func text(of moment: Date) -> String {
    let format = ISO8601DateFormatter()
    format.timeZone = .current
    return format.string(from: moment)
  }

  /// The day of a moment, or its month with `yyyy-MM`, whatever calendar and language the iPhone uses.
  public static func day(of moment: Date, as pattern: String = "yyyy-MM-dd") -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.timeZone = .current
    format.dateFormat = pattern
    return format.string(from: moment)
  }
}
