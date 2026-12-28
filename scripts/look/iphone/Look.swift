import XCTest

/// Follows walk.txt on an iPhone like a person, and photographs what it sees. iphone.mjs starts it on a Mac.
final class Look: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "io.github.amitoriginal.traces")
  private let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let folder = URL(fileURLWithPath: ProcessInfo.processInfo.environment["LOOK"] ?? "/tmp")
  private var report: [String] = []
  private var problems = 0

  private struct Found {
    let words: String
    let place: CGRect
    /// The bars of the iPhone float above the page, and what lies below them can't be tapped there.
    let isInBar: Bool
    let isEnabled: Bool
  }

  override func setUp() {
    continueAfterFailure = true
  }

  func testWalk() throws {
    let walk = try String(contentsOf: folder.appendingPathComponent("walk.txt"), encoding: .utf8)
    let wanted = (ProcessInfo.processInfo.environment["PARTS"] ?? "").split(separator: " ").map(String.init)
    let began = Date()
    var part = ""
    if !wanted.isEmpty { app.launch() }
    for line in walk.components(separatedBy: .newlines) {
      if line.hasPrefix("== ") {
        part = String(line.dropFirst(3))
        if wanted.isEmpty || wanted.contains(part) { say("== \(part), after \(Int(-began.timeIntervalSinceNow)) s") }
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
    case "fresh":
      app.terminate()
      ask("fresh")
      // Right after it was installed, the iPhone sometimes only shows its Home Screen.
      for _ in 0..<5 {
        app.launch()
        pause(4)
        if !onScreen(of: app).isEmpty { break }
      }
    case "start":
      app.launch()
      pause(4)
    case "open":
      guard let address = URL(string: "traces://\(value)") else { return }
      // Through the system, as from another app. It asks first whether Traces may open.
      XCUIDevice.shared.system.open(address)
      for _ in 0..<8 {
        pause(0.5)
        if let (_, place, found) = nextAnswer(["Open"], in: [system]) {
          tap(found, in: place)
          break
        }
      }
      pause(1.5)
    case "tap":
      guard let found = reach(value) else { return miss(value) }
      tap(found, in: app)
      pause(0.7)
    case "try":
      if let found = find(value, patient: false) { tap(found, in: app); pause(1) }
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
      if value == "up" { slide(from: 0.74, to: 0.3) } else { slide(from: 0.3, to: 0.74) }
    case "type":
      // Letter by letter, as a person does. All at once, some got lost.
      for letter in value { app.typeText(String(letter)) }
      pause(0.5)
    case "back":
      app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5)))
      pause(1)
    case "allow":
      allow()
    case "dark", "light":
      ask(step)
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

  /// Some things only the Mac can do to a simulator. It looks for this file and takes it away once that is done.
  private func ask(_ what: String) {
    let file = folder.appendingPathComponent("ask.txt")
    try? what.write(to: file, atomically: true, encoding: .utf8)
    for _ in 0..<60 where FileManager.default.fileExists(atPath: file.path) { pause(0.5) }
  }

  private func pause(_ seconds: Double) {
    Thread.sleep(forTimeInterval: seconds)
  }

  private func tap(_ found: Found, in place: XCUIApplication) {
    place.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: found.place.midX, dy: found.place.midY)).tap()
  }

  private func slide(from: Double, to: Double) {
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: from)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: to)))
    pause(0.9)
  }

  /// Everything on screen that says something. The iPhone is asked once, because every single question takes long.
  private func onScreen(of place: XCUIApplication) -> [Found] {
    guard let whole = try? place.snapshot() else { return [] }
    var all: [Found] = []
    func collect(_ node: any XCUIElementSnapshot, _ isInBar: Bool) {
      let isBar = isInBar || [.tabBar, .navigationBar, .alert, .sheet, .menu, .popover].contains(node.elementType)
      for words in Set([node.label, node.value as? String ?? ""]) where !words.isEmpty && whole.frame.contains(CGPoint(x: node.frame.midX, y: node.frame.midY)) && !node.frame.isEmpty {
        // A space that never breaks counts as a space.
        all.append(Found(words: words.replacingOccurrences(of: "\u{00a0}", with: " ").replacingOccurrences(of: "\u{202f}", with: " "), place: node.frame, isInBar: isBar, isEnabled: node.isEnabled))
      }
      node.children.forEach { collect($0, isBar) }
    }
    collect(whole, false)
    return all
  }

  /// What says exactly these words, or begins with them, or has them in it.
  private func find(_ asked: String, patient: Bool = true) -> Found? {
    var words = asked
    var nth = 0
    if let last = asked.range(of: #" \([1-9]\)$"#, options: .regularExpression) {
      nth = (Int(asked[last].filter(\.isNumber)) ?? 1) - 1
      words = String(asked[..<last.lowerBound])
    }
    for i in 0..<(patient ? 7 : 1) {
      if i > 0 { pause(0.6) }
      let all = onScreen(of: app)
      for found in [all.filter { $0.words == words }, all.filter { $0.words.hasPrefix(words) }, all.filter { $0.words.contains(words) }] where found.count > nth { return found[nth] }
    }
    return nil
  }

  /// Finds it, and moves the page until it lies neither under the title nor under the bar of the tabs.
  private func reach(_ words: String) -> Found? {
    var found = find(words)
    for _ in 0..<4 {
      guard let now = found, !now.isInBar else { break }
      if now.place.midY > app.frame.height - 100 { slide(from: 0.6, to: 0.45) } else if now.place.midY < 60 { slide(from: 0.45, to: 0.6) } else { break }
      found = find(words)
    }
    return found
  }

  private func miss(_ words: String) {
    problems += 1
    let all = onScreen(of: app).map(\.words).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
    say("   NOT THERE: \(words)\n   but: \(all.joined(separator: " | ").prefix(900))")
  }

  /// The questions of the phone itself, one after the other, as long as there are any. Health only allows once something is turned on.
  private func allow() {
    let answers = ["Allow While Using App", "Change to Always Allow", "Allow Full Access", "Turn On All", "Allow", "OK"]
    for _ in 0..<8 {
      pause(1.5)
      guard let (_, place, found) = nextAnswer(answers, in: [system, app]) else { return }
      if found.words == "Turn On All" { turnOnAll(in: place) } else { tap(found, in: place) }
    }
  }

  /// The page of Health belongs to another app, and a tap at a point doesn’t always reach it.
  private func turnOnAll(in place: XCUIApplication) {
    let all = place.staticTexts["Turn On All"].firstMatch
    if all.exists { all.tap() }
    pause(1)
    for button in place.switches.allElementsBoundByIndex where button.value as? String == "0" {
      button.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
      pause(0.4)
    }
  }

  private func nextAnswer(_ answers: [String], in places: [XCUIApplication]) -> (String, XCUIApplication, Found)? {
    let seen = places.map { ($0, onScreen(of: $0)) }
    for words in answers {
      for (place, all) in seen {
        if let found = all.first(where: { $0.words == words && $0.isEnabled }) { return (words, place, found) }
      }
    }
    return nil
  }
}
