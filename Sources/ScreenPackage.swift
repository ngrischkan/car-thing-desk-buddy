import Foundation

/// Turns a folder holding a built screen (index.html + assets) into the package Nocturne's
/// daemon installs as its web app: a tar inside a zstd frame.
enum ScreenPackage {
    struct PackageError: Error, CustomStringConvertible {
        let description: String
    }

    /// Added to index.html so the Car Thing shows a new screen as soon as it is installed.
    /// sessionStorage stops one update from ever reloading the page twice.
    static let reloader = """
    <script>(function(){var n=0;function go(){var s;try{s=new WebSocket("ws://localhost:5000")}catch(e){return again()}\
    s.onopen=function(){n=0};s.onclose=again;s.onmessage=function(m){var d;try{d=JSON.parse(m.data)}catch(e){return}\
    if(!d||d.type!=="event"||d.topic!=="ota.complete")return;var id=String((d.data||{}).updateId||"");\
    if(id.indexOf("deskbuddy-")!==0||sessionStorage.getItem("dbUpdate")===id)return;\
    sessionStorage.setItem("dbUpdate",id);setTimeout(function(){location.reload()},500)}}\
    function again(){n=Math.min(n+1,6);setTimeout(go,1000*n)}go()})();</script>
    """

    static func build(from folder: URL) throws -> Data {
        zstdFrame(try tar(collect(from: folder)))
    }

    // MARK: files

    /// index.html plus every file it leads to, by name. Old bundles left in assets/ stay behind.
    static func collect(from folder: URL) throws -> [(path: String, data: Data)] {
        let fm = FileManager.default
        var files: [String: Data] = [:]
        let base = folder.resolvingSymlinksInPath().path
        for sub in try fm.subpathsOfDirectory(atPath: base).sorted() {
            let name = (sub as NSString).lastPathComponent
            var isDir: ObjCBool = false
            let full = base + "/" + sub
            guard !name.hasPrefix("."), fm.fileExists(atPath: full, isDirectory: &isDir), !isDir.boolValue else { continue }
            files[sub] = try Data(contentsOf: URL(fileURLWithPath: full))
        }
        guard let index = files["index.html"], var html = String(data: index, encoding: .utf8) else {
            throw PackageError(description: "there is no index.html in \(folder.path)")
        }

        // Every script and stylesheet the page names has to be there, or the screen would come up blank.
        for ref in localReferences(in: html) where files[ref] == nil {
            throw PackageError(description: "index.html needs \(ref), which is missing")
        }

        var wanted: Set<String> = ["index.html"]
        var queue = ["index.html"]
        while let path = queue.popLast() {
            let ext = (path as NSString).pathExtension.lowercased()
            guard ["html", "js", "mjs", "css", "json", "svg"].contains(ext), let data = files[path] else { continue }
            let text = String(decoding: data, as: UTF8.self)
            for other in files.keys where !wanted.contains(other) && text.contains((other as NSString).lastPathComponent) {
                wanted.insert(other)
                queue.append(other)
            }
        }

        // A changed file under an old name would otherwise come from the browser's cache.
        for ref in localReferences(in: html) {
            guard let data = files[ref] else { continue }
            let tag = String(sha256Hex(data).prefix(10))
            for q in ["\"", "'"] {
                for prefix in ["./", "/", ""] {
                    html = html.replacingOccurrences(of: "=\(q)\(prefix)\(ref)\(q)", with: "=\(q)\(prefix)\(ref)?v=\(tag)\(q)")
                }
            }
        }
        if let head = html.range(of: "</head>", options: .caseInsensitive) {
            html.insert(contentsOf: reloader, at: head.lowerBound)
        } else {
            html = reloader + html
        }
        files["index.html"] = Data(html.utf8)
        return wanted.sorted().map { (path: $0, data: files[$0]!) }
    }

    private static func localReferences(in html: String) -> [String] {
        let re = try! NSRegularExpression(pattern: #"(?:src|href)\s*=\s*["']([^"'?#]+)["']"#, options: [.caseInsensitive])
        let ns = html as NSString
        return re.matches(in: html, range: NSRange(location: 0, length: ns.length)).compactMap { m in
            var ref = ns.substring(with: m.range(at: 1))
            if ref.contains(":") || ref.hasPrefix("//") { return nil }
            while ref.hasPrefix("./") { ref.removeFirst(2) }
            while ref.hasPrefix("/") { ref.removeFirst() }
            return ref.isEmpty ? nil : ref
        }
    }

    // MARK: tar (ustar)

    static func tar(_ files: [(path: String, data: Data)]) throws -> Data {
        var out = Data()
        for f in files {
            guard f.path.utf8.count <= 100 else { throw PackageError(description: "file name too long: \(f.path)") }
            var h = [UInt8](repeating: 0, count: 512)
            func put(_ s: String, _ at: Int) { for (i, b) in s.utf8.enumerated() { h[at + i] = b } }
            func octal(_ n: Int, _ width: Int) -> String {
                let s = String(n, radix: 8)
                return String(repeating: "0", count: max(0, width - s.count)) + s
            }
            put(f.path, 0)
            put(octal(0o644, 7), 100)
            put(octal(0, 7), 108)
            put(octal(0, 7), 116)
            put(octal(f.data.count, 11), 124)
            put(octal(0, 11), 136)
            put("        ", 148)
            put("0", 156)
            put("ustar", 257)
            put("00", 263)
            let sum = h.reduce(0) { $0 + Int($1) }
            put(octal(sum, 6), 148)
            h[154] = 0
            h[155] = 0x20
            out.append(contentsOf: h)
            out.append(f.data)
            out.append(Data(count: (512 - f.data.count % 512) % 512))
        }
        out.append(Data(count: 1024))
        return out
    }

    // MARK: zstd

    /// A valid zstd frame made of stored blocks. macOS has no zstd encoder, the daemon only takes
    /// zstd, and a screen is a few hundred KB, so it goes uncompressed.
    static func zstdFrame(_ data: Data) -> Data {
        let bytes = [UInt8](data)
        var out = Data([0x28, 0xb5, 0x2f, 0xfd, 0xa0]) // magic; single segment, 4-byte content size
        let n = UInt32(bytes.count)
        for s in [0, 8, 16, 24] { out.append(UInt8((n >> UInt32(s)) & 0xff)) }
        let maxBlock = 128 * 1024
        var i = 0
        repeat {
            let len = min(maxBlock, bytes.count - i)
            let last = i + len >= bytes.count
            let header = (len << 3) | (last ? 1 : 0)
            for s in [0, 8, 16] { out.append(UInt8((header >> s) & 0xff)) }
            out.append(contentsOf: bytes[i..<(i + len)])
            i += len
        } while i < bytes.count
        return out
    }
}
