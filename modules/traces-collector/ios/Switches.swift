import Foundation

/// Which sources someone has turned on. Each switch is an empty file, because iOS can start the app before the iPhone was unlocked for the
/// first time after a restart. The usual place for settings says nothing then, so everything would look switched off and the visit
/// that iOS wanted to report would be lost. Whether a file is there can be seen even then.
enum Switches {
  static let folder: URL = {
    let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Collector", isDirectory: true)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }()

  static func isOn(_ source: String) -> Bool { FileManager.default.fileExists(atPath: folder.appendingPathComponent(source).path) }

  static func turn(_ source: String, on: Bool) throws {
    let file = folder.appendingPathComponent(source)
    if on { try Data().write(to: file, options: .noFileProtection) } else if isOn(source) { try FileManager.default.removeItem(at: file) }
  }
}
