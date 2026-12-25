import XCTest

/// Follows walk.txt on an iPhone like a person, and photographs what it sees. iphone.mjs starts it on a Mac.
final class Look: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "io.github.amitoriginal.traces")
  private let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let folder = URL(fileURLWithPath: ProcessInfo.processInfo.environment["LOOK"] ?? "/tmp")
  private var report: [String] = []
  private var problems = 0

  override func setUp() {
    continueAfterFailure = true
  }

  func testWalk() throws {
    let walk = try String(contentsOf: folder.appendingPathComponent("walk.txt"), encoding: .utf8)
    let wanted = (ProcessInfo.processInfo.environment["PARTS"] ?? "").split(separator: " ").map(String.init)
    var part = ""
    for line in walk.components(separatedBy: .newlines) {
      if line.hasPrefix("== ") {
        part = String(line.dropFirst(3))
        if wanted.isEmpty || wanted.contains(part) { say("== \(part)") }
        continue
      }
      if line.isEmpty || line.hasPrefix("#") || line.hasPrefix("android: ") || !(wanted.isEmpty || wanted.contains(part)) { continue }
      let words = (line.hasPrefix("ios: ") ? String(line.dropFirst(5)) : line).split(separator: " ", maxSplits: 1).map(String.init)
      follow(words[0], words.count > 1 ? words[1] : "")
    }
    say(problems == 0 ? "\nEverything was there" : "\n\(problems) not as expected")
    XCTAssertEqual(problems, 0, "See walk.log")
  }

  private func say(_ line: String) {
    report.append(line)
    print(line)
    try? report.joined(separator: "\n").write(to: folder.appendingPathComponent("walk.log"), atomically: true, encoding: .utf8)
  }

  private func follow(_ step: String, _ value: String) {
    switch step {
    case "fresh", "start":
      app.launch()
      pause(4)
    case "open":
      guard let address = URL(string: "traces://\(value)") else { return }
      app.open(address)
      pause(1.5)
    case "tap":
      guard let found = find(value) else { return miss(value) }
      // Without asking whether it can be tapped, because a map under glass makes the system unsure of it.
      found.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
      pause(0.7)
    case "see":
      if find(value) == nil { miss(value) }
    case "gone":
      if find(value, patient: false) != nil {
        problems += 1
        say("   STILL THERE: \(value)")
      }
    case "photo":
      try? XCUIScreen.main.screenshot().pngRepresentation.write(to: folder.appendingPathComponent("\(value).png"))
    case "wait":
      pause(Double(value) ?? 1)
    case "swipe":
      let (from, to) = value == "up" ? (0.74, 0.3) : (0.3, 0.74)
      at(0.5, from).press(forDuration: 0.05, thenDragTo: at(0.5, to))
      pause(0.9)
    case "type":
      app.typeText(value)
      pause(0.5)
    case "back":
      at(0.0, 0.5).press(forDuration: 0.05, thenDragTo: at(0.85, 0.5))
      pause(1)
    case "allow":
      allow()
    case "dark", "light":
      XCUIDevice.shared.appearance = step == "dark" ? .dark : .light
      pause(1)
    case "text":
      // The app has to start again for it.
      app.launchArguments = value == "large" ? ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"] : []
      app.launch()
      pause(4)
    default:
      XCTFail("No step like this: \(step)")
    }
  }

  private func pause(_ seconds: Double) {
    Thread.sleep(forTimeInterval: seconds)
  }

  private func at(_ x: Double, _ y: Double) -> XCUICoordinate {
    app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y))
  }

  /// What says exactly these words, or begins with them, or has them in it. A space that never breaks counts as a space.
  private func find(_ words: String, patient: Bool = true) -> XCUIElement? {
    for i in 0..<(patient ? 6 : 1) {
      if i > 0 { pause(0.6) }
      for rule in ["label ==[c] %@ OR value == %@", "label BEGINSWITH[c] %@ OR value BEGINSWITH %@", "label CONTAINS[c] %@ OR value CONTAINS %@"] {
        for spaced in [words, words.replacingOccurrences(of: " ", with: "\u{00a0}")] {
          let all = app.descendants(matching: .any).matching(NSPredicate(format: rule, spaced, spaced)).allElementsBoundByIndex
          let window = app.frame
          if let found = all.last(where: { $0.exists && !$0.frame.isEmpty && window.contains(CGPoint(x: $0.frame.midX, y: $0.frame.midY)) }) { return found }
        }
      }
    }
    return nil
  }

  private func miss(_ words: String) {
    problems += 1
    let all = app.descendants(matching: .any).allElementsBoundByIndex.prefix(400).map(\.label).filter { !$0.isEmpty }
    say("   NOT THERE: \(words)\n   but: \(String(all.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }.joined(separator: " | ").prefix(900)))")
  }

  /// The questions of the phone itself, one after the other, as long as there are any.
  private func allow() {
    for _ in 0..<5 {
      pause(1.2)
      let answers = ["Allow While Using App", "Change to Always Allow", "Allow Full Access", "Turn On All", "Allow", "OK"]
      guard let yes = [system, app].lazy.flatMap({ place in answers.map { place.buttons[$0].firstMatch } }).first(where: { $0.exists && $0.isEnabled }) else { return }
      yes.tap()
    }
  }
}
