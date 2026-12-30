import Foundation
#if canImport(CryptoKit)
import CryptoKit

func sha256Hex(_ data: Data) -> String {
    SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
}
#endif

// MARK: - Paths, logging, config

enum Paths {
    static let home = FileManager.default.homeDirectoryForCurrentUser
    static let dir = home.appendingPathComponent("DeskBuddy", isDirectory: true)
    static let log = dir.appendingPathComponent("helper.log")
    static let config = dir.appendingPathComponent("config.json")
    static let spotifyTokens = dir.appendingPathComponent("spotify-tokens.json")

    static func ensure() {
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
}

enum Log {
    private static let queue = DispatchQueue(label: "deskbuddy.log")
    private static let fmt: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    static func info(_ message: String) {
        let line = "\(fmt.string(from: Date())) \(message)\n"
        FileHandle.standardError.write(line.data(using: .utf8)!)
        queue.async {
            Paths.ensure()
            let url = Paths.log
            if let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
               let size = attrs[.size] as? NSNumber, size.intValue > 1_000_000 {
                try? FileManager.default.removeItem(at: url)
            }
            if let h = try? FileHandle(forWritingTo: url) {
                h.seekToEndOfFile()
                h.write(line.data(using: .utf8)!)
                try? h.close()
            } else {
                try? line.data(using: .utf8)!.write(to: url)
            }
        }
    }
}

struct Config {
    var spotifyClientId: String = ""
    var deviceNamePrefix: String = "Nocturne"
    var rfcommChannel: Int = 2
    var sleepAfterMinutes: Double = 5
    var customRules: [(String, String)] = []

    static func load() -> Config {
        Paths.ensure()
        var c = Config()
        guard let data = try? Data(contentsOf: Paths.config),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            c.save() // write defaults so there's a file to edit
            return c
        }
        if let s = obj["spotifyClientId"] as? String { c.spotifyClientId = s.trimmingCharacters(in: .whitespacesAndNewlines) }
        if let s = obj["deviceNamePrefix"] as? String, !s.isEmpty { c.deviceNamePrefix = s }
        if let n = obj["rfcommChannel"] as? NSNumber { c.rfcommChannel = n.intValue }
        if let n = obj["sleepAfterMinutes"] as? NSNumber { c.sleepAfterMinutes = n.doubleValue }
        if let rules = obj["customRules"] as? [String: String] {
            c.customRules = rules.map { ($0.key.lowercased(), $0.value.lowercased()) }
        }
        return c
    }

    func save() {
        var rules: [String: String] = [:]
        for (k, v) in customRules { rules[k] = v }
        let obj: [String: Any] = [
            "spotifyClientId": spotifyClientId,
            "deviceNamePrefix": deviceNamePrefix,
            "rfcommChannel": rfcommChannel,
            "sleepAfterMinutes": sleepAfterMinutes,
            "customRules": rules.isEmpty ? ["amber terminal": "code"] : rules,
        ]
        if let data = try? JSONSerialization.data(withJSONObject: obj, options: [.prettyPrinted, .sortedKeys]) {
            try? data.write(to: Paths.config)
        }
    }
}

// MARK: - App name -> mode

enum Rules {
    static let modes: Set<String> = ["desk", "code", "study", "chat", "music", "read", "think", "sleep"]

    private static let rawRules: [(String, String)] = [
        (#"visual studio code|^code$|cursor|terminal|iterm|warp|xcode|pycharm|intellij|clion|webstorm|ghostty|sublime|^zed$|android studio|github desktop|docker|postman|jupyter|rstudio"#, "code"),
        (#"slack|messages|discord|whatsapp|^mail$|outlook|teams|zoom|facetime|telegram|signal|messenger|spark|superhuman|groupme"#, "chat"),
        (#"claude|chatgpt|perplexity"#, "think"),
        (#"preview|^notes$|goodnotes|notability|notion|obsidian|microsoft word|^pages$|acrobat|pdf|mathematica|matlab|excel|^numbers$|calculator|anki|keynote|powerpoint|stata|texshop|overleaf"#, "study"),
        (#"spotify|^music$|soundcloud|garageband|logic pro|tidal"#, "music"),
        (#"chrome|safari|^arc$|firefox|brave|edge|opera|orion|vivaldi|^dia$|books|kindle|news|reeder"#, "read"),
    ]

    private static let appRules: [(NSRegularExpression, String)] = rawRules.map { rule in
        (try! NSRegularExpression(pattern: rule.0, options: [.caseInsensitive]), rule.1)
    }

    static func mode(for app: String?, custom: [(String, String)]) -> String {
        guard let app = app, !app.isEmpty else { return "desk" }
        let lower = app.lowercased()
        if lower == "loginwindow" || lower.contains("screensaver") { return "sleep" }
        for (k, v) in custom where lower.contains(k) && modes.contains(v) { return v }
        let range = NSRange(app.startIndex..., in: app)
        for (re, mode) in appRules where re.firstMatch(in: app, range: range) != nil { return mode }
        return "desk"
    }
}
