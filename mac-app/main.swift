import AppKit
import ServiceManagement
import WebKit

// Desk Buddy for the Mac desktop: the browser version in docs/, as a window and as a widget that sits on the desktop.
// It has nothing to do with the Car Thing helper in Sources/ and can run next to it.

/// Serves the bundled page as deskbuddy://app/..., and passes score requests on to the two public feeds.
final class Pages: NSObject, WKURLSchemeHandler {
    static let feeds = ["/api/": "https://site.api.espn.com/apis/site/v2/sports/", "/wjc": "https://api.thescore.com/wjhc/events"]
    static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png",
                        "woff2": "font/woff2", "webmanifest": "application/manifest+json"]
    private let root = Bundle.main.resourceURL!.appendingPathComponent("web").standardizedFileURL
    private var running: [ObjectIdentifier: URLSessionDataTask] = [:]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        for (prefix, feed) in Self.feeds where url.path.hasPrefix(prefix) {
            let rest = String(url.path.dropFirst(prefix.count)) + (url.query.map { "?" + $0 } ?? "")
            guard let u = URL(string: feed + rest) else { return fail(task) }
            let id = ObjectIdentifier(task)
            let t = URLSession.shared.dataTask(with: URLRequest(url: u, timeoutInterval: 20)) { [weak self] data, resp, _ in
                DispatchQueue.main.async {
                    // gone from the list means the page gave up on it, and answering then would crash
                    guard let self = self, self.running.removeValue(forKey: id) != nil else { return }
                    guard let data = data else { return self.fail(task) }
                    self.answer(task, url, (resp as? HTTPURLResponse)?.statusCode ?? 502, "application/json", data)
                }
            }
            running[id] = t
            t.resume()
            return
        }
        let file = root.appendingPathComponent(url.path == "/" ? "index.html" : url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            return answer(task, url, 404, "text/plain", Data())
        }
        answer(task, url, 200, Self.types[file.pathExtension] ?? "application/octet-stream", data)
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { running.removeValue(forKey: ObjectIdentifier(task))?.cancel() }

    private func fail(_ task: WKURLSchemeTask) { task.didFailWithError(URLError(.cannotLoadFromNetwork)) }
    private func answer(_ task: WKURLSchemeTask, _ url: URL, _ status: Int, _ type: String, _ data: Data) {
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                        headerFields: ["Content-Type": type, "Cache-Control": "no-store"])!)
        task.didReceive(data)
        task.didFinish()
    }
}

/// Lies over the widget so it can be dragged. Double-click opens the dashboard, right-click shows the menu.
final class DragCover: NSView {
    var onOpen: (() -> Void)?
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { onOpen?() } else { window?.performDrag(with: event) }
    }
}

final class App: NSObject, NSApplicationDelegate, NSMenuDelegate, WKScriptMessageHandler {
    private let pages = Pages(), prefs = UserDefaults.standard
    private var item: NSStatusItem!
    private var main: NSWindow?, widget: NSPanel?
    private static let sizes: [(name: String, width: CGFloat)] = [("Small", 300), ("Medium", 380), ("Large", 520)]

    func applicationDidFinishLaunching(_ n: Notification) {
        prefs.register(defaults: ["widget": true, "onTop": false, "size": 1])
        NSApp.mainMenu = appMenu()
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let img = NSImage(systemSymbolName: "sportscourt", accessibilityDescription: "Desk Buddy") { item.button?.image = img } else { item.button?.title = "DB" }
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
        if prefs.bool(forKey: "widget") { showWidget() }
        openMain()
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { openMain(); return false }

    // MARK: windows

    private func web(_ page: String) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(pages, forURLScheme: "deskbuddy")
        c.userContentController.addUserScript(WKUserScript(source: """
            window.DESK_BUDDY_APP = true;
            window.DESK_BUDDY_API = "deskbuddy://app/api/";
            window.DESK_BUDDY_WJC = "deskbuddy://app/wjc";
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.add(self, name: "desk")
        let v = WKWebView(frame: .zero, configuration: c)
        v.setValue(false, forKey: "drawsBackground")
        v.load(URLRequest(url: URL(string: "deskbuddy://app/" + page)!))
        return v
    }

    @objc func openMain() {
        if main == nil {
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 960, height: 576),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            w.title = "Desk Buddy"
            w.isReleasedWhenClosed = false
            w.backgroundColor = NSColor(red: 0.043, green: 0.043, blue: 0.047, alpha: 1)
            w.titlebarAppearsTransparent = true
            w.appearance = NSAppearance(named: .darkAqua)
            w.collectionBehavior = [.fullScreenPrimary]
            w.minSize = NSSize(width: 360, height: 300)
            w.contentView = web("index.html")
            w.center()
            w.setFrameAutosaveName("main")
            main = w
        }
        NSApp.activate(ignoringOtherApps: true)
        main?.makeKeyAndOrderFront(nil)
    }

    private func showWidget() {
        if widget == nil {
            let p = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            p.isReleasedWhenClosed = false
            p.hidesOnDeactivate = false
            p.isOpaque = false
            p.backgroundColor = .clear
            p.hasShadow = true
            p.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
            let box = NSView()
            box.wantsLayer = true
            box.layer?.cornerRadius = 20
            box.layer?.cornerCurve = .continuous
            box.layer?.masksToBounds = true
            let v = web("index.html?widget"), cover = DragCover()
            cover.onOpen = { [weak self] in self?.openMain() }
            cover.menu = item.menu
            for x in [v, cover] { x.autoresizingMask = [.width, .height]; box.addSubview(x) }
            p.contentView = box
            widget = p
            sizeWidget()
            if !p.setFrameUsingName("widget"), let s = NSScreen.main?.visibleFrame {
                p.setFrameOrigin(NSPoint(x: s.maxX - p.frame.width - 24, y: s.maxY - p.frame.height - 24))
            }
            p.setFrameAutosaveName("widget")
            sizeWidget()
        }
        levelWidget()
        widget?.orderFrontRegardless()
    }
    private func sizeWidget() {
        guard let p = widget else { return }
        let w = Self.sizes[min(max(prefs.integer(forKey: "size"), 0), Self.sizes.count - 1)].width, h = (w * 170 / 360).rounded()
        let f = p.frame
        p.setFrame(NSRect(x: f.minX, y: f.maxY - h, width: w, height: h), display: true) // the top left corner stays put
    }
    /// Normally on the desktop, above the icons and below every window.
    private func levelWidget() {
        widget?.level = prefs.bool(forKey: "onTop") ? .floating : NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
    }

    // MARK: menus

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector, on: Bool = false, tag: Int = 0, to m: NSMenu) {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: "")
            i.target = self; i.state = on ? .on : .off; i.tag = tag
            m.addItem(i)
        }
        add("Open Desk Buddy", #selector(openMain), to: menu)
        menu.addItem(.separator())
        add("Show Desktop Widget", #selector(toggleWidget), on: prefs.bool(forKey: "widget"), to: menu)
        add("Keep Widget on Top", #selector(toggleTop), on: prefs.bool(forKey: "onTop"), to: menu)
        let sizes = NSMenu(), holder = NSMenuItem(title: "Widget Size", action: nil, keyEquivalent: "")
        for (i, s) in Self.sizes.enumerated() { add(s.name, #selector(pickSize), on: prefs.integer(forKey: "size") == i, tag: i, to: sizes) }
        holder.submenu = sizes
        menu.addItem(holder)
        menu.addItem(.separator())
        if #available(macOS 13, *) { add("Open at Login", #selector(toggleLogin), on: SMAppService.mainApp.status == .enabled, to: menu) }
        menu.addItem(NSMenuItem(title: "Quit Desk Buddy", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
    }
    @objc func toggleWidget() {
        let on = !prefs.bool(forKey: "widget")
        prefs.set(on, forKey: "widget")
        if on { showWidget() } else { widget?.orderOut(nil) }
    }
    @objc func toggleTop() { prefs.set(!prefs.bool(forKey: "onTop"), forKey: "onTop"); levelWidget() }
    @objc func pickSize(_ i: NSMenuItem) { prefs.set(i.tag, forKey: "size"); sizeWidget() }
    @objc func toggleLogin() {
        guard #available(macOS 13, *) else { return }
        do { if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() } else { try SMAppService.mainApp.register() } }
        catch { NSAlert(error: error).runModal() }
    }
    /// Without an Edit menu, copy and paste don't work in the search box.
    private func appMenu() -> NSMenu {
        let bar = NSMenu()
        func sub(_ title: String, _ items: [(String, Selector, String)]) {
            let i = NSMenuItem(), m = NSMenu(title: title)
            for (t, a, k) in items { m.addItem(withTitle: t, action: a, keyEquivalent: k) }
            i.submenu = m
            bar.addItem(i)
        }
        sub("Desk Buddy", [("Hide Desk Buddy", #selector(NSApplication.hide(_:)), "h"), ("Quit Desk Buddy", #selector(NSApplication.terminate(_:)), "q")])
        sub("Edit", [("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        sub("Window", [("Close", #selector(NSWindow.performClose(_:)), "w"), ("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")])
        return bar
    }

    // MARK: messages from the page

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let text = body["copy"] as? String {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        }
        if body["changed"] != nil, let w = widget?.contentView?.subviews.first as? WKWebView, w !== message.webView {
            w.evaluateJavaScript("dispatchEvent(new StorageEvent('storage', { key: 'db.config' }))")
        }
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
