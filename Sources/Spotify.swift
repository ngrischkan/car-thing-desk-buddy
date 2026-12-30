import AppKit
import CryptoKit
import Foundation
import Network

/// Polls Spotify's Web API for what's playing on any of your devices (phone included), and passes on
/// the Car Thing's dial: volume, next and previous song.
/// Auth: Authorization Code + PKCE with a loopback redirect, no client secret needed.
final class SpotifyWatcher {
    struct NowPlaying: Equatable {
        var playing = false
        var title = ""
        var artist = ""
        var progressMs = 0
        var durationMs = 0
        var volume = -1                 // -1 = unknown, or this device doesn't let apps change it
        var deviceName = ""
        var trackId = ""
    }

    private static let controlScope = "user-modify-playback-state"
    static let redirectPort: UInt16 = 8765
    static var redirectURI: String { "http://127.0.0.1:\(redirectPort)/callback" }

    enum Status: String { case notConfigured = "not set up", needsLogin = "needs login", ok = "connected", error = "error" }
    private(set) var status: Status = .notConfigured { didSet { if status != oldValue { onStatus?(status) } } }
    var onStatus: ((Status) -> Void)?
    var onUpdate: ((NowPlaying) -> Void)?
    /// False until you have approved music controls (logins from before they existed can only read).
    private(set) var canControl = false { didSet { if canControl != oldValue { onStatus?(status) } } }
    private(set) var current = NowPlaying()

    private let clientId: String
    private var accessToken = ""
    private var refreshToken = ""
    private var expiresAt = Date.distantPast
    private var timer: Timer?
    private var backoffUntil = Date.distantPast
    private var listener: NWListener?
    private var verifier = ""
    private var stateToken = ""
    private var polling = false

    init(clientId: String) {
        self.clientId = clientId
        loadTokens()
        if clientId.isEmpty { status = .notConfigured }
        else if refreshToken.isEmpty { status = .needsLogin }
        else { status = .ok }
    }

    func start() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in self?.poll() }
        poll()
    }

    // MARK: login

    func login() {
        guard !clientId.isEmpty else {
            Log.info("spotify: add spotifyClientId to ~/DeskBuddy/config.json first")
            NSWorkspace.shared.open(Paths.config)
            return
        }
        verifier = Self.randomString(64)
        stateToken = Self.randomString(16)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        startCallbackServer()
        var c = URLComponents(string: "https://accounts.spotify.com/authorize")!
        c.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "redirect_uri", value: Self.redirectURI),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "state", value: stateToken),
            URLQueryItem(name: "scope", value: "user-read-playback-state user-read-currently-playing \(Self.controlScope)"),
        ]
        Log.info("spotify: opening login page")
        NSWorkspace.shared.open(c.url!)
    }

    private func startCallbackServer() {
        listener?.cancel()
        do {
            let local = NWParameters.tcp
            local.requiredInterfaceType = .loopback   // only this Mac can reach the login page's answer
            let l = try NWListener(using: local, on: NWEndpoint.Port(rawValue: Self.redirectPort)!)
            l.newConnectionHandler = { [weak self] conn in
                conn.start(queue: .main)
                conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, _, _ in
                    let req = String(decoding: data ?? Data(), as: UTF8.self)
                    let firstLine = req.split(separator: "\r\n").first.map(String.init) ?? ""
                    let parts = firstLine.split(separator: " ")
                    let path = parts.count > 1 ? String(parts[1]) : "/"
                    var body = "Desk Buddy: you can close this tab."
                    if path.hasPrefix("/callback"), let comps = URLComponents(string: "http://x" + path) {
                        let q = Dictionary((comps.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { a, _ in a })
                        if let code = q["code"], q["state"] == self?.stateToken {
                            body = "Spotify connected to Desk Buddy. You can close this tab."
                            self?.exchange(code: code)
                        } else {
                            body = "Spotify login failed. Try again from the Desk Buddy menu."
                        }
                    }
                    let html = "<html><body style=\"font-family:-apple-system;background:#0b0b0c;color:#f2efe6;padding:40px\"><h2>\(body)</h2></body></html>"
                    let resp = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(html.utf8.count)\r\nConnection: close\r\n\r\n\(html)"
                    conn.send(content: resp.data(using: .utf8), completion: .contentProcessed { _ in conn.cancel() })
                }
            }
            l.start(queue: .main)
            listener = l
        } catch {
            Log.info("spotify: could not open callback port \(Self.redirectPort): \(error)")
        }
    }

    private func exchange(code: String) {
        tokenRequest([
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": Self.redirectURI,
            "client_id": clientId,
            "code_verifier": verifier,
        ]) { [weak self] ok in
            guard let self = self else { return }
            Log.info(ok ? "spotify: logged in" : "spotify: token exchange failed")
            self.status = ok ? .ok : .error
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.listener?.cancel(); self.listener = nil }
        }
    }

    private func refresh(_ done: @escaping (Bool) -> Void) {
        tokenRequest([
            "grant_type": "refresh_token",
            "refresh_token": refreshToken,
            "client_id": clientId,
        ], done)
    }

    private func tokenRequest(_ form: [String: String], _ done: @escaping (Bool) -> Void) {
        var req = URLRequest(url: URL(string: "https://accounts.spotify.com/api/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.httpBody = form.map { "\($0.key)=\($0.value.formEncoded)" }.joined(separator: "&").data(using: .utf8)
        URLSession.shared.dataTask(with: req) { [weak self] data, resp, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                guard code == 200, let data = data,
                      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let access = obj["access_token"] as? String else {
                    Log.info("spotify: token request failed (\(code)) \(String(decoding: data ?? Data(), as: UTF8.self).prefix(200))")
                    if code == 400 && form["grant_type"] == "refresh_token" {
                        self.refreshToken = ""
                        self.saveTokens()
                        self.status = .needsLogin
                    }
                    done(false)
                    return
                }
                self.accessToken = access
                if let scope = obj["scope"] as? String {
                    self.canControl = scope.split(separator: " ").contains { $0 == Self.controlScope }
                }
                if let r = obj["refresh_token"] as? String, !r.isEmpty { self.refreshToken = r }
                let secs = (obj["expires_in"] as? NSNumber)?.doubleValue ?? 3600
                self.expiresAt = Date().addingTimeInterval(secs - 60)
                self.saveTokens()
                done(true)
            }
        }.resume()
    }

    // MARK: polling

    private func poll() {
        guard !clientId.isEmpty, !refreshToken.isEmpty, !polling, Date() >= backoffUntil else { return }
        if accessToken.isEmpty || Date() >= expiresAt {
            polling = true
            refresh { [weak self] _ in self?.polling = false }
            return
        }
        polling = true
        var req = URLRequest(url: URL(string: "https://api.spotify.com/v1/me/player")!)
        req.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        req.timeoutInterval = 8
        URLSession.shared.dataTask(with: req) { [weak self] data, resp, err in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.polling = false
                let http = resp as? HTTPURLResponse
                let code = http?.statusCode ?? 0
                switch code {
                case 200:
                    self.status = .ok
                    self.apply(data: data)
                case 204:
                    self.status = .ok
                    self.publish(NowPlaying()) // nothing playing anywhere
                case 401:
                    self.accessToken = ""
                case 429:
                    let wait = Double(http?.value(forHTTPHeaderField: "Retry-After") ?? "") ?? 30
                    self.backoffUntil = Date().addingTimeInterval(wait)
                    Log.info("spotify: rate limited, waiting \(Int(wait))s")
                default:
                    if let err = err { Log.info("spotify: poll error \(err.localizedDescription)") }
                    else { Log.info("spotify: poll status \(code)") }
                    self.backoffUntil = Date().addingTimeInterval(10)
                }
            }
        }.resume()
    }

    private func apply(data: Data?) {
        guard let data = data, let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        var np = NowPlaying()
        np.playing = (obj["is_playing"] as? Bool) ?? false
        np.progressMs = (obj["progress_ms"] as? NSNumber)?.intValue ?? 0
        if let dev = obj["device"] as? [String: Any] {
            np.volume = (dev["volume_percent"] as? NSNumber)?.intValue ?? -1
            if (dev["supports_volume"] as? Bool) == false { np.volume = -1 }
            // Spotify can report the old volume for a moment after a change
            else if let v = wantedVolume, volumeBusy || Date() < volumeHold { np.volume = v }
            np.deviceName = dev["name"] as? String ?? ""
        }
        if let item = obj["item"] as? [String: Any] {
            np.title = item["name"] as? String ?? ""
            np.trackId = item["id"] as? String ?? ""
            np.durationMs = (item["duration_ms"] as? NSNumber)?.intValue ?? 0
            if let artists = item["artists"] as? [[String: Any]] {
                np.artist = artists.compactMap { $0["name"] as? String }.joined(separator: ", ")
            } else if let show = item["show"] as? [String: Any] {
                np.artist = show["name"] as? String ?? ""
            }
        }
        publish(np)
    }

    private var lastSent = Date.distantPast
    private func publish(_ np: NowPlaying) {
        // resend at least every 10s so progress stays in sync, immediately on any change
        var changed = np
        changed.progressMs = current.progressMs
        let different = changed != current
        current = np
        if different || Date().timeIntervalSince(lastSent) > 10 {
            lastSent = Date()
            onUpdate?(np)
        }
    }

    // MARK: controls

    /// Why a control didn't work, short enough for the Car Thing's screen.
    struct ControlError: Error { let text: String }
    typealias Done = (ControlError?) -> Void

    private var wantedVolume: Int?
    private var volumeBusy = false
    private var volumeHold = Date.distantPast
    private var volumeWaiters: [Done] = []

    func skip(forward: Bool, _ done: @escaping Done) {
        control("POST", forward ? "next" : "previous") { [weak self] error in
            done(error)
            guard error == nil else { return }
            // show the new song without waiting for the next regular check
            for delay in [0.4, 1.2] {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) { self?.poll() }
            }
        }
    }

    /// One request at a time: while one is on its way, only the newest volume is kept.
    func setVolume(_ percent: Int, _ done: @escaping Done) {
        wantedVolume = max(0, min(100, percent))
        volumeWaiters.append(done)
        if !volumeBusy { sendVolume() }
    }

    private func sendVolume() {
        guard let volume = wantedVolume else { return }
        volumeBusy = true
        control("PUT", "volume?volume_percent=\(volume)") { [weak self] error in
            guard let self = self else { return }
            if error == nil, self.wantedVolume != volume { self.sendVolume(); return }
            self.volumeBusy = false
            if error == nil {
                self.volumeHold = Date().addingTimeInterval(3)
                if self.current.volume >= 0 {
                    var np = self.current
                    np.volume = volume
                    self.publish(np)
                }
            } else {
                self.wantedVolume = nil
            }
            let waiters = self.volumeWaiters
            self.volumeWaiters = []
            waiters.forEach { $0(error) }
        }
    }

    private func control(_ method: String, _ path: String, retry: Bool = true, _ done: @escaping Done) {
        guard !clientId.isEmpty, !refreshToken.isEmpty else { return done(ControlError(text: "CONNECT SPOTIFY ON YOUR MAC")) }
        if accessToken.isEmpty || Date() >= expiresAt {
            guard retry else { return done(ControlError(text: "SPOTIFY LOGIN FAILED")) }
            refresh { [weak self] ok in
                guard ok else { return done(ControlError(text: "CAN'T REACH SPOTIFY")) }
                self?.control(method, path, retry: false, done)
            }
            return
        }
        guard canControl else { return done(ControlError(text: "ALLOW CONTROLS ON YOUR MAC")) }
        guard Date() >= backoffUntil else { return done(ControlError(text: "SPOTIFY IS BUSY, TRY AGAIN SOON")) }
        var req = URLRequest(url: URL(string: "https://api.spotify.com/v1/me/player/\(path)")!)
        req.httpMethod = method
        req.httpBody = Data()   // Spotify wants a Content-Length, even for an empty body
        req.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        req.timeoutInterval = 6
        URLSession.shared.dataTask(with: req) { [weak self] data, resp, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                let http = resp as? HTTPURLResponse
                let code = http?.statusCode ?? 0
                if (200..<300).contains(code) { return done(nil) }
                if code == 401, retry {
                    self.refresh { ok in
                        guard ok else { return done(ControlError(text: "SPOTIFY LOGIN FAILED")) }
                        self.control(method, path, retry: false, done)
                    }
                    return
                }
                let body = String(decoding: data ?? Data(), as: UTF8.self)
                Log.info("spotify: \(path) failed (\(code)) \(body.prefix(200))")
                let text: String
                switch code {
                case 0: text = "CAN'T REACH SPOTIFY"
                case 404: text = "NOTHING IS PLAYING"
                case 429:
                    let wait = Double(http?.value(forHTTPHeaderField: "Retry-After") ?? "") ?? 30
                    self.backoffUntil = Date().addingTimeInterval(wait)
                    text = "SPOTIFY IS BUSY, TRY AGAIN SOON"
                case 403 where body.contains("PREMIUM"): text = "NEEDS SPOTIFY PREMIUM"
                case 403 where body.lowercased().contains("scope"): text = "ALLOW CONTROLS ON YOUR MAC"
                case 403 where path.hasPrefix("volume"): text = "CAN'T CHANGE VOLUME HERE"
                default: text = "SPOTIFY SAID NO"
                }
                done(ControlError(text: text))
            }
        }.resume()
    }

    // MARK: token storage

    private func loadTokens() {
        guard let data = try? Data(contentsOf: Paths.spotifyTokens),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        refreshToken = obj["refresh_token"] as? String ?? ""
    }

    private func saveTokens() {
        Paths.ensure()
        let obj: [String: Any] = ["refresh_token": refreshToken]
        guard let data = try? JSONSerialization.data(withJSONObject: obj) else { return }
        try? data.write(to: Paths.spotifyTokens, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: Paths.spotifyTokens.path)
    }

    private static func randomString(_ n: Int) -> String {
        let chars = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
        return String((0..<n).map { _ in chars.randomElement()! })
    }
}

private extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

private extension String {
    var formEncoded: String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return addingPercentEncoding(withAllowedCharacters: allowed) ?? self
    }
}
