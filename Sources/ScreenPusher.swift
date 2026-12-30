import Foundation

/// Installs a new screen on the Car Thing over the Bluetooth link, using Nocturne's own update
/// channel (kind "builtinWebapp"). The Car Thing asks for the package piece by piece, checks its
/// hash, and only then swaps it in, so a dropped connection leaves the old screen in place.
///
/// Everything here runs on the main thread.
final class ScreenPusher {
    /// Sends one RPC message over the link.
    var send: (([String: Any]) -> Void)?
    var isConnected: (() -> Bool)?
    /// (short text for the menu, finished?)
    var onStatus: ((String, Bool) -> Void)?

    private enum Phase { case waiting, starting, sending, installing }

    private struct Job {
        let requestId: String
        let package: Data
        let sha: String
        let updateId: String
        let stamp: String
        let isUndo: Bool
        var version: String?
        var phase: Phase = .waiting
        var lastActivity = Date()
        var lastPercent = -1
    }

    private let outbox: URL
    private let sent: URL
    private var job: Job?
    private var replies: [String: (Result<[String: Any?], RemoteError>) -> Void] = [:]
    private var pollTimer: Timer?

    private struct RemoteError: Error { let text: String }

    private static let windowSize = 16 * 1024
    /// Used only if the Car Thing won't say what it runs. Nocturne refuses anything not newer.
    private static let fallbackCore = "4.1.10"

    init(directory: URL) {
        outbox = directory.appendingPathComponent("outbox", isDirectory: true)
        sent = directory.appendingPathComponent("sent", isDirectory: true)
    }

    private var requestFile: URL { outbox.appendingPathComponent("push") }
    private var statusFile: URL { outbox.appendingPathComponent("status.txt") }
    private var currentFile: URL { sent.appendingPathComponent("current.tar.zst") }
    private var previousFile: URL { sent.appendingPathComponent("previous.tar.zst") }

    var isBusy: Bool { job != nil }
    var canUndo: Bool { job == nil && FileManager.default.fileExists(atPath: previousFile.path) }

    func start() {
        try? FileManager.default.createDirectory(at: outbox, withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: sent, withIntermediateDirectories: true)
        pollTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.poll() }
    }

    // MARK: requests

    /// A push is asked for by filling outbox/screen and then writing any text to outbox/push.
    func poll() {
        if let j = job {
            if j.phase != .waiting, Date().timeIntervalSince(j.lastActivity) > 90 {
                finish(false, "the Car Thing stopped answering")
            }
            return
        }
        guard let raw = try? String(contentsOf: requestFile, encoding: .utf8) else { return }
        try? FileManager.default.removeItem(at: requestFile)
        let id = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let package = try ScreenPackage.build(from: outbox.appendingPathComponent("screen", isDirectory: true))
            begin(package, requestId: id.isEmpty ? "push" : id, isUndo: false)
        } catch {
            report(id, "failed", "\(error)", finished: true)
        }
    }

    func undo() {
        guard canUndo, let package = try? Data(contentsOf: previousFile) else { return }
        begin(package, requestId: "undo", isUndo: true)
    }

    private func begin(_ package: Data, requestId: String, isUndo: Bool) {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "UTC")
        f.dateFormat = "yyyyMMddHHmmss"
        let stamp = f.string(from: Date())
        job = Job(requestId: requestId, package: package, sha: sha256Hex(package),
                  updateId: "deskbuddy-\(stamp)", stamp: stamp, isUndo: isUndo)
        Log.info("screen: \(isUndo ? "undo" : "push") \(package.count) bytes as deskbuddy-\(stamp)")
        if isConnected?() == true {
            negotiate()
        } else {
            report(requestId, "waiting", "waiting for the Car Thing to connect")
        }
    }

    // MARK: link events

    func linkReady() {
        if job?.phase == .waiting { negotiate() }
    }

    func linkLost() {
        replies.removeAll()
        guard let j = job, j.phase != .waiting else { return }
        job?.phase = .waiting
        report(j.requestId, "waiting", "connection dropped; will carry on when the Car Thing is back")
    }

    /// Returns true if the message belonged to an update.
    func handle(_ message: [String: Any?]) -> Bool {
        let id = message["id"] as? String ?? ""
        switch message["type"] as? String ?? "" {
        case "result":
            guard let reply = replies.removeValue(forKey: id) else { return false }
            reply(.success(message["result"] as? [String: Any?] ?? [:]))
            return true
        case "error":
            guard let reply = replies.removeValue(forKey: id) else { return false }
            reply(.failure(RemoteError(text: message["error"] as? String ?? "unknown error")))
            return true
        case "call" where message["method"] as? String == "device.ota.transfer":
            let params = message["params"] as? [String: Any?] ?? [:]
            // Answer outside the Bluetooth read callback: the reply is a long blocking write.
            DispatchQueue.main.async { [weak self] in self?.sendPiece(callId: id, params) }
            return true
        case "event":
            let data = message["data"] as? [String: Any?] ?? [:]
            switch message["topic"] as? String ?? "" {
            case "ota.complete":
                if let j = job, data["updateId"] as? String == j.updateId { succeed() }
                return true
            case "ota.error":
                if job != nil, job?.phase != .waiting { finish(false, data["msg"] as? String ?? "the Car Thing refused the update") }
                return true
            default:
                return false
            }
        default:
            return false
        }
    }

    // MARK: the update itself

    private func request(_ method: String, _ params: [String: Any], _ done: @escaping (Result<[String: Any?], RemoteError>) -> Void) {
        let id = UUID().uuidString.lowercased()
        replies[id] = done
        send?(["type": "call", "id": id, "method": method, "params": params])
    }

    private func negotiate() {
        guard let j = job else { return }
        job?.phase = .starting
        touch()
        report(j.requestId, "sending", "starting")
        request("device.info", [:]) { [weak self] result in
            guard let self = self, self.job?.updateId == j.updateId else { return }
            var installed: String?
            if case .success(let info) = result {
                installed = ["bandaid_version", "full_version", "image_version"].compactMap { info[$0] as? String }.first
            }
            Log.info("screen: Car Thing runs \(installed ?? "an unknown version")")
            // The link can drop after the install but before we hear about it.
            if let v = self.job?.version, v == installed { self.succeed(); return }
            if self.job?.version == nil {
                // Same Nocturne version, later build. Real Nocturne releases still count as newer.
                let core = installed?.split(separator: "+").first.map(String.init) ?? Self.fallbackCore
                self.job?.version = "\(core)+\(j.stamp)"
            }
            self.offer()
        }
    }

    private func offer() {
        guard let j = job, let version = j.version else { return }
        touch()
        request("ota.begin", [
            "kind": "builtinWebapp",
            "updateId": j.updateId,
            "expectedSha256": j.sha,
            "expectedSize": j.package.count,
        ]) { [weak self] result in
            guard let self = self, self.job?.updateId == j.updateId else { return }
            if case .failure(let e) = result { self.finish(false, e.text); return }
            self.touch()
            self.request("ota.package_ready", [
                "updateId": j.updateId,
                "version": version,
                "size": j.package.count,
                "expectedSha256": j.sha,
                "resumeFromOffset": 0,
                "maxTransferChunkSize": Self.windowSize,
                "supportsChunkedTransferResponse": true,
                "transferDataEncoding": "msgpack_binary",
            ]) { [weak self] result in
                guard let self = self, self.job?.updateId == j.updateId else { return }
                if case .failure(let e) = result { self.finish(false, e.text) }
            }
        }
    }

    private func sendPiece(callId: String, _ params: [String: Any?]) {
        func refuse(_ why: String) { send?(["type": "error", "id": callId, "error": why]) }
        guard let j = job, params["updateId"] as? String == j.updateId else { return refuse("no such update") }
        guard let offset = params["offset"] as? Int, let size = params["size"] as? Int,
              offset >= 0, size > 0, size <= 256 * 1024, offset + size <= j.package.count else { return refuse("bad range") }
        let start = j.package.startIndex + offset
        send?(["type": "result", "id": callId, "result": ["data": Data(j.package[start..<(start + size)])] as [String: Any]])
        guard job?.updateId == j.updateId, isConnected?() == true else { return } // the write can drop the link
        touch()
        let done = offset + size
        let percent = done * 100 / j.package.count
        if done == j.package.count {
            job?.phase = .installing
            report(j.requestId, "sending", "installing")
        } else {
            job?.phase = .sending
            if percent / 10 != j.lastPercent / 10 || j.lastPercent < 0 {
                job?.lastPercent = percent
                report(j.requestId, "sending", "\(percent)%")
            }
        }
    }

    private func touch() { job?.lastActivity = Date() }

    private func succeed() {
        guard let j = job else { return }
        let fm = FileManager.default
        let first = !fm.fileExists(atPath: currentFile.path)
        if !first {
            try? fm.removeItem(at: previousFile)
            try? fm.moveItem(at: currentFile, to: previousFile)
        }
        try? j.package.write(to: currentFile)
        // The screen already on the Car Thing before the first wireless update has no reloader.
        finish(true, first
            ? "installed. First time only: wait a minute, then unplug the Car Thing's power and plug it back in"
            : (j.isUndo ? "the earlier screen is back" : "the new screen is on the Car Thing"))
    }

    private func finish(_ ok: Bool, _ text: String) {
        guard let j = job else { return }
        if !ok, isConnected?() == true, j.phase != .installing {
            send?(["type": "call", "id": UUID().uuidString.lowercased(), "method": "ota.abandon", "params": ["updateId": j.updateId]])
        }
        job = nil
        replies.removeAll()
        report(j.requestId, ok ? "done" : "failed", text, finished: true)
    }

    private func report(_ requestId: String, _ state: String, _ text: String, finished: Bool = false) {
        Log.info("screen: \(state): \(text)")
        try? "\(requestId)\t\(state)\t\(text)\n".write(to: statusFile, atomically: true, encoding: .utf8)
        onStatus?(state == "failed" ? "failed: \(text)" : text, finished)
    }
}
