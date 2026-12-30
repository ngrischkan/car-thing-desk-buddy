import Foundation
import IOBluetooth

/// Bluetooth RFCOMM link to a Car Thing running Nocturne, speaking Nocturne's companion RPC.
final class CarThingLink: NSObject, IOBluetoothRFCOMMChannelDelegate {
    enum State: String { case searching, connecting, connected, idle }

    private(set) var state: State = .idle { didSet { if state != oldValue { onStateChange?(state) } } }
    var onStateChange: ((State) -> Void)?
    /// Called once the link is up and the daemon is ready; send your current state here.
    var onReady: (() -> Void)?
    /// Sees every message first; returns true if it dealt with it. Used for screen updates.
    var onMessage: (([String: Any?]) -> Bool)?

    private let config: Config
    private var channel: IOBluetoothRFCOMMChannel?
    private var device: IOBluetoothDevice?
    private let reader = ChunkReader()
    private var lineBuffer = Data()
    private var retryTimer: Timer?
    private var keepAliveTimer: Timer?
    private var connectStarted: Date?
    private var lastNotFoundLog = Date.distantPast
    private(set) var deviceName: String = ""

    init(config: Config) {
        self.config = config
        super.init()
    }

    func start() {
        retryTimer?.invalidate()
        retryTimer = Timer.scheduledTimer(withTimeInterval: 8, repeats: true) { [weak self] _ in
            self?.tick()
        }
        tick()
    }

    private func tick() {
        switch state {
        case .connected:
            return
        case .connecting:
            // give an open attempt 25s before trying again
            if let s = connectStarted, Date().timeIntervalSince(s) > 25 {
                Log.info("link: open attempt timed out, retrying")
                closeChannel()
                state = .idle
            }
            return
        default:
            connect()
        }
    }

    private func findDevice() -> IOBluetoothDevice? {
        guard let paired = IOBluetoothDevice.pairedDevices() as? [IOBluetoothDevice] else { return nil }
        let prefix = config.deviceNamePrefix.lowercased()
        return paired.first { ($0.name ?? "").lowercased().hasPrefix(prefix) }
    }

    private func connect() {
        state = .searching
        guard let dev = findDevice() else {
            if Date().timeIntervalSince(lastNotFoundLog) > 60 {
                let names = (IOBluetoothDevice.pairedDevices() as? [IOBluetoothDevice] ?? []).map { $0.name ?? "?" }
                Log.info("link: no paired device named \(config.deviceNamePrefix)*. Paired devices: \(names)")
                lastNotFoundLog = Date()
            }
            state = .idle
            return
        }
        device = dev
        deviceName = dev.name ?? "Car Thing"
        let ch = BluetoothRFCOMMChannelID(config.rfcommChannel)
        Log.info("link: opening RFCOMM channel \(ch) to \(deviceName) [\(dev.addressString ?? "?")]")
        state = .connecting
        connectStarted = Date()
        var newChannel: IOBluetoothRFCOMMChannel?
        let result = dev.openRFCOMMChannelAsync(&newChannel, withChannelID: ch, delegate: self)
        if result != kIOReturnSuccess {
            Log.info("link: openRFCOMMChannelAsync failed immediately: \(String(format: "0x%08x", result))")
            state = .idle
            return
        }
        channel = newChannel
    }

    private func closeChannel() {
        keepAliveTimer?.invalidate()
        keepAliveTimer = nil
        if let ch = channel {
            ch.setDelegate(nil)
            ch.close()
        }
        channel = nil
        reader.reset()
        lineBuffer.removeAll()
    }

    // MARK: IOBluetoothRFCOMMChannelDelegate

    func rfcommChannelOpenComplete(_ rfcommChannel: IOBluetoothRFCOMMChannel!, status error: IOReturn) {
        if error != kIOReturnSuccess {
            Log.info("link: open failed \(String(format: "0x%08x", error))")
            closeChannel()
            state = .idle
            return
        }
        channel = rfcommChannel
        Log.info("link: connected to \(deviceName) (mtu \(rfcommChannel.getMTU()))")
        state = .connected
        call("ping", ["message": "Desk Buddy helper connected"])
        sendAppReady()
        keepAliveTimer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            self?.call("ping", ["message": "keepalive", "volumePercent": 50])
        }
        onReady?()
    }

    func rfcommChannelClosed(_ rfcommChannel: IOBluetoothRFCOMMChannel!) {
        Log.info("link: channel closed")
        keepAliveTimer?.invalidate()
        keepAliveTimer = nil
        channel = nil
        reader.reset()
        lineBuffer.removeAll()
        state = .idle
    }

    func rfcommChannelData(_ rfcommChannel: IOBluetoothRFCOMMChannel!, data dataPointer: UnsafeMutableRawPointer!, length dataLength: Int) {
        guard let p = dataPointer, dataLength > 0 else { return }
        lineBuffer.append(Data(bytes: p, count: dataLength))
        if lineBuffer.count > 512 * 1024 { lineBuffer.removeAll() }
        // Each line is one base64-encoded chunk envelope.
        while let nl = lineBuffer.firstIndex(of: 0x0A) {
            let line = lineBuffer[lineBuffer.startIndex..<nl]
            lineBuffer.removeSubrange(lineBuffer.startIndex...nl)
            let text = String(decoding: line, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
            if text.isEmpty { continue }
            guard let raw = Data(base64Encoded: text) else {
                Log.info("link: skipped a line that was not base64 (\(text.count) chars)")
                continue
            }
            for message in reader.feed(raw) {
                handle(message)
            }
        }
    }

    // MARK: RPC

    private func handle(_ payload: Data) {
        guard let obj = try? MsgPack.decode(payload) as? [String: Any?] else {
            Log.info("link: could not decode a \(payload.count)-byte message")
            return
        }
        if onMessage?(obj) == true { return }
        let type = obj["type"] as? String ?? ""
        switch type {
        case "call":
            let id = obj["id"] as? String ?? ""
            let method = obj["method"] as? String ?? ""
            switch method {
            case "ping":
                send(["type": "result", "id": id, "result": ["pong": "pong"]])
            case "device.info":
                send(["type": "result", "id": id, "result": ["device": "deskbuddy-helper", "version": "0.4.0"]])
            default:
                send(["type": "error", "id": id, "error": "unknown_method: \(method)"])
            }
        case "event":
            let topic = obj["topic"] as? String ?? ""
            if topic != "daemon.ready" { Log.info("link: got event \(topic)") }
            if topic == "daemon.ready" {
                Log.info("link: daemon.ready -> app.ready")
                sendAppReady()
                onReady?()
            }
        default:
            break // results of our own pings
        }
    }

    private func sendAppReady() {
        let tz = TimeZone.current
        sendEvent("app.ready", [
            "platform": "web",
            "timestamp": Int(Date().timeIntervalSince1970 * 1000),
            "spotifySkipped": true,
            "timezone": [
                "identifier": tz.identifier,
                "secondsFromGMT": tz.secondsFromGMT(),
                "abbreviation": tz.abbreviation() ?? "",
                "isDaylightSavingTime": tz.isDaylightSavingTime(),
            ] as [String: Any],
        ])
    }

    func call(_ method: String, _ params: [String: Any]) {
        send(["type": "call", "id": UUID().uuidString.lowercased(), "method": method, "params": params])
    }

    func sendEvent(_ topic: String, _ data: [String: Any]) {
        send(["type": "event", "topic": topic, "data": data])
    }

    func send(_ message: [String: Any]) {
        guard state == .connected, let ch = channel else { return }
        let payload = MsgPack.encode(message)
        let mtu = max(64, Int(ch.getMTU()))
        for chunk in Chunker.chunks(for: payload) {
            // Nocturne's SPP link is line-based: each chunk travels as base64 text + "\n".
            var bytes = [UInt8]((Data(chunk).base64EncodedString() + "\n").utf8)
            var offset = 0
            while offset < bytes.count {
                let n = min(mtu, bytes.count - offset)
                let r = bytes.withUnsafeMutableBytes { buf -> IOReturn in
                    ch.writeSync(buf.baseAddress!.advanced(by: offset), length: UInt16(n))
                }
                if r != kIOReturnSuccess {
                    Log.info("link: write failed \(String(format: "0x%08x", r)); dropping link")
                    closeChannel()
                    state = .idle
                    return
                }
                offset += n
            }
        }
    }
}
