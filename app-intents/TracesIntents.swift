import AppIntents
import Foundation
internal import TracesCollector

// Actions of Traces in the Shortcuts app. They lie here and not with the rest of the native code, because Apple only finds them
// in the app itself.

/// For automations that know a word for what just happened, such as a bedtime or a car.
struct SaveMomentIntent: AppIntent {
  static let title: LocalizedStringResource = "Save a moment"
  static let description = IntentDescription("Writes down what just happened, such as sleep, wake up or Car connected, with the time and the place. The Day tab shows it.")

  @Parameter(title: "What happened", description: "Such as sleep, wake up, Car connected or Car disconnected")
  var what: String

  static var parameterSummary: some ParameterSummary { Summary("Save \(\.$what) as a moment") }

  func perform() async throws -> some IntentResult {
    try await Places.shared.saveMoment(what)
    return .result()
  }
}

/// No app may read the iPhone's screen time, but a shortcut can, and hands it on.
struct SaveScreenTimeIntent: AppIntent {
  static let title: LocalizedStringResource = "Save screen time"
  static let description = IntentDescription("Takes the screen time of one day, as the Shortcuts app gives it, and keeps it on this iPhone.")

  @Parameter(title: "Screen time", inputOptions: String.IntentInputOptions(multiline: true))
  var text: String

  @Parameter(title: "Day", kind: .date)
  var day: Date

  static var parameterSummary: some ParameterSummary { Summary("Save \(\.$text) as the screen time of \(\.$day)") }

  func perform() async throws -> some IntentResult {
    try SavedFiles.write(text, as: "screentime-\(SavedFiles.day(of: day)).txt")
    return .result()
  }
}
