import AppKit
import CoreGraphics
import Foundation

// Desk Buddy helper: a menu-bar app that watches what you're doing on the Mac and what
// Spotify is playing, and streams it to the Car Thing over Bluetooth.

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var config = Config.load()
    private lazy var link = CarThingLink(config: config)
    private lazy var spotify = SpotifyWatcher(clientId: config.spotifyClientId)
    private let sports = SportsWatcher()
    private let calendar = CalendarWatcher()
    private let pusher = ScreenPusher(directory: Paths.dir)

    private var statusItem: NSStatusItem!
    private let linkLine = NSMenuItem(title: "Car Thing: starting…", action: nil, keyEquivalent: "")
    private let appLine = NSMenuItem(title: "Mode: –", action: nil, keyEquivalent: "")
    private let spotifyLine = NSMenuItem(title: "Spotify: –", action: nil, keyEquivalent: "")
    private let screenLine = NSMenuItem(title: "Screen update: none yet", action: nil, keyEquivalent: "")
    private let spotifyItem = NSMenuItem(title: "Connect Spotify…", action: #selector(connectSpotify), keyEquivalent: "")
    private let undoItem = NSMenuItem(title: "Undo last screen update", action: #selector(undoScreen), keyEquivalent: "")

    private var frontApp = ""
    private var mode = "desk"
    private var asleep = false
    private var screenLocked = false
    private var heartbeat: Timer?
    private var beats = 0
    private var idleTimer: Timer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        Log.info("=== Desk Buddy helper starting (macOS \(ProcessInfo.processInfo.operatingSystemVersionString))")
        setupMenu()

        // front app changes: instant, no polling, no permissions
        let ws = NSWorkspace.shared.notificationCenter
        ws.addObserver(self, selector: #selector(appActivated(_:)), name: NSWorkspace.didActivateApplicationNotification, object: nil)
        ws.addObserver(self, selector: #selector(didWake), name: NSWorkspace.didWakeNotification, object: nil)
        let dnc = DistributedNotificationCenter.default()
        dnc.addObserver(self, selector: #selector(screenLock), name: NSNotification.Name("com.apple.screenIsLocked"), object: nil)
        dnc.addObserver(self, selector: #selector(screenUnlock), name: NSNotification.Name("com.apple.screenIsUnlocked"), object: nil)
        frontApp = NSWorkspace.shared.frontmostApplication?.localizedName ?? ""
        recompute()

        idleTimer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in self?.checkIdle() }
        heartbeat = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            self.sendActivity()
            // The Car Thing's screen can reload (e.g. after push-screen.sh) without the Bluetooth link
            // dropping, so it would never hear about scores again until they change. Resend now and then.
            self.beats += 1
            if self.beats % 3 == 0 { self.sendScores(); self.sendGames(); self.sendCalendar() }
            if self.beats % 30 == 3 {
                for (url, data) in self.sports.logos { self.link.sendEvent("deskbuddy.logo", ["url": url, "data": data]) }
            }
        }

        link.onStateChange = { [weak self] state in
            guard let self = self else { return }
            let name = self.link.deviceName.isEmpty ? "Car Thing" : self.link.deviceName
            switch state {
            case .connected: self.linkLine.title = "\(name): connected"
            case .connecting: self.linkLine.title = "\(name): connecting…"
            case .searching, .idle: self.linkLine.title = "Car Thing: looking…"
            }
            self.statusItem.button?.title = state == .connected ? "🏁" : "🏳"
            if state != .connected { self.pusher.linkLost() }
        }
        link.onReady = { [weak self] in
            self?.sendActivity()
            self?.sendMusic()
            self?.sendScores()
            self?.sendGames()
            self?.sendCalendar()
            for (url, data) in self?.sports.logos ?? [:] {
                self?.link.sendEvent("deskbuddy.logo", ["url": url, "data": data])
            }
            self?.pusher.linkReady()
        }

        // New screens arrive in ~/DeskBuddy/outbox (see push-screen.sh) and go out over Bluetooth.
        pusher.send = { [weak self] message in self?.link.send(message) }
        pusher.isConnected = { [weak self] in self?.link.state == .connected }
        link.onMessage = { [weak self] message in
            guard let self = self else { return false }
            return self.pusher.handle(message) || self.handleControl(message)
        }
        pusher.onStatus = { [weak self] text, finished in
            guard let self = self else { return }
            self.screenLine.title = "Screen update: \(text)"
            self.undoItem.isEnabled = self.pusher.canUndo
            // A refreshed screen starts empty: give it the scores, music and calendar again.
            if finished { DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.link.onReady?() } }
        }
        pusher.start()
        undoItem.isEnabled = pusher.canUndo
        link.start()

        sports.onUpdate = { [weak self] _ in self?.sendScores(); self?.sendGames() }
        sports.onLogo = { [weak self] url, data in self?.link.sendEvent("deskbuddy.logo", ["url": url, "data": data]) }
        sports.start()
        calendar.onUpdate = { [weak self] _ in self?.sendCalendar() }
        calendar.start()

        spotify.onStatus = { [weak self] s in
            guard let self = self else { return }
            self.spotifyLine.title = "Spotify: \(s.rawValue)"
            self.updateSpotifyItem()
        }
        spotify.onUpdate = { [weak self] _ in
            self?.sendMusic()
            self?.updateSpotifyLine()
        }
        spotifyLine.title = "Spotify: \(spotify.status.rawValue)"
        spotify.start()
    }

    // MARK: menu

    private func setupMenu() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.title = "🏳"
        let menu = NSMenu()
        menu.autoenablesItems = false
        for item in [linkLine, appLine, spotifyLine, screenLine] {
            item.isEnabled = false
            menu.addItem(item)
        }
        menu.addItem(.separator())
        spotifyItem.target = self
        menu.addItem(spotifyItem)
        undoItem.target = self
        menu.addItem(undoItem)
        menu.addItem(withTitle: "Open settings file", action: #selector(openConfig), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Open log", action: #selector(openLog), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Desk Buddy helper", action: #selector(quit), keyEquivalent: "q").target = self
        statusItem.menu = menu
    }

    @objc private func connectSpotify() { spotify.login() }
    @objc private func undoScreen() { pusher.undo() }
    @objc private func openConfig() { NSWorkspace.shared.open(Paths.config) }
    @objc private func openLog() { NSWorkspace.shared.open(Paths.log) }
    @objc private func quit() { NSApp.terminate(nil) }

    private func updateSpotifyItem() {
        spotifyItem.title = spotify.status == .ok && !spotify.canControl ? "Allow music controls…" : "Connect Spotify…"
    }

    private func updateSpotifyLine() {
        updateSpotifyItem()
        let np = spotify.current
        if np.title.isEmpty { spotifyLine.title = "Spotify: \(spotify.status.rawValue), nothing playing" }
        else { spotifyLine.title = "Spotify: \(np.playing ? "▶" : "❚❚") \(np.title) – \(np.artist)" }
    }

    /// The Car Thing's dial. The screen asks with the same calls Nocturne's own screen uses, because
    /// Nocturne passes those on to the Mac. Returns true if the message was one of them.
    private func handleControl(_ message: [String: Any?]) -> Bool {
        guard message["type"] as? String == "call", let id = message["id"] as? String,
              let method = message["method"] as? String else { return false }
        let done: SpotifyWatcher.Done = { [weak self] error in
            // Answer outside the Bluetooth read callback: sending is a blocking write.
            DispatchQueue.main.async {
                if let error = error { self?.link.send(["type": "error", "id": id, "error": "deskbuddy: \(error.text)"]) }
                else { self?.link.send(["type": "result", "id": id, "result": ["status": "ok"]]) }
            }
        }
        switch method {
        case "spotify.player.next": spotify.skip(forward: true, done)
        case "spotify.player.previous": spotify.skip(forward: false, done)
        case "spotify.player.volume":
            let params = message["params"] as? [String: Any?] ?? [:]
            guard let percent = (params["volume_percent"] ?? nil).flatMap(Self.int) else { return false }
            spotify.setVolume(percent, done)
        default: return false
        }
        return true
    }

    private static func int(_ value: Any) -> Int? {
        if let i = value as? Int { return i }
        return (value as? NSNumber)?.intValue ?? (value as? Double).map { Int($0) }
    }

    // MARK: activity

    @objc private func appActivated(_ note: Notification) {
        let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
        frontApp = app?.localizedName ?? ""
        recompute()
    }

    @objc private func didWake() { checkIdle() }
    @objc private func screenLock() { screenLocked = true; recompute() }
    @objc private func screenUnlock() { screenLocked = false; checkIdle(); recompute() }

    private func checkIdle() {
        guard config.sleepAfterMinutes > 0 else { if asleep { asleep = false; recompute() }; return }
        let anyInput = CGEventType(rawValue: ~0)!
        let idle = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: anyInput)
        let shouldSleep = idle >= config.sleepAfterMinutes * 60
        if shouldSleep != asleep {
            asleep = shouldSleep
            Log.info("idle \(Int(idle))s -> \(asleep ? "sleep" : "awake")")
            recompute()
        }
    }

    private func recompute() {
        let newMode = (asleep || screenLocked) ? "sleep" : Rules.mode(for: frontApp, custom: config.customRules)
        let changed = newMode != mode
        mode = newMode
        appLine.title = "Mode: \(mode.uppercased())  (\(frontApp.isEmpty ? "–" : frontApp))"
        if changed { Log.info("front app: \(frontApp) -> \(mode)") }
        sendActivity()
    }

    private func sendActivity() {
        link.sendEvent("deskbuddy.activity", [
            "app": frontApp,
            "mood": mode,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ])
    }

    private func sendScores() {
        link.sendEvent("deskbuddy.scores", [
            "items": sports.feed,
        ])
    }

    /// Today's games for the list on the left. The screen drops them by itself when the day ends.
    private func sendGames() {
        link.sendEvent("deskbuddy.games", [
            "items": sports.today.map { $0.dict },
            "ts": Int(Date().timeIntervalSince1970),
            "tz": TimeZone.current.secondsFromGMT(),
        ] as [String: Any])
    }

    private func sendCalendar() {
        let n = calendar.next
        let day: [[Any]] = calendar.blocks.map { [$0.start, $0.end, $0.title] }
        link.sendEvent("deskbuddy.calendar", [
            "title": n.title, "when": n.when, "now": n.now,
            "day": day,
            // the Car Thing's own clock and time zone can't be trusted, so send the Mac's
            "ts": Int(Date().timeIntervalSince1970),
            "tz": TimeZone.current.secondsFromGMT(),
        ] as [String: Any])
    }

    private func sendMusic() {
        let np = spotify.current
        link.sendEvent("deskbuddy.music", [
            "playing": np.playing,
            "title": np.title,
            "artist": np.artist,
            "progressMs": np.progressMs,
            "durationMs": np.durationMs,
            "volume": np.volume,
            "device": np.deviceName,
            "trackId": np.trackId,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ])
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
