import Foundation

// Nocturne's companion wire format:
//   RPC messages are MessagePack maps ({type, id, method, params} / {type, topic, data} / ...)
//   split into chunks: [idLen:u8][id (36-char UUID)][index:u16][total:u16][crc32:u32][len:u16][payload]
// Ported from usenocturne/nocturne-connector src/server/rpc (Apache-2.0).

// MARK: - MessagePack (the subset we need)

enum MsgPack {
    static func encode(_ value: Any?) -> Data {
        var out = Data()
        write(value, into: &out)
        return out
    }

    private static func write(_ value: Any?, into out: inout Data) {
        guard let value = value, !(value is NSNull) else {
            out.append(0xc0)
            return
        }
        switch value {
        case let b as Bool:
            out.append(b ? 0xc3 : 0xc2)
        case let s as String:
            let bytes = Array(s.utf8)
            let n = bytes.count
            if n < 32 { out.append(0xa0 | UInt8(n)) }
            else if n < 256 { out.append(0xd9); out.append(UInt8(n)) }
            else if n < 65536 { out.append(0xda); appendBE(UInt16(n), &out) }
            else { out.append(0xdb); appendBE(UInt32(n), &out) }
            out.append(contentsOf: bytes)
        case let i as Int:
            writeInt(Int64(i), &out)
        case let i as Int64:
            writeInt(i, &out)
        case let i as Int32:
            writeInt(Int64(i), &out)
        case let u as UInt:
            writeInt(Int64(u), &out)
        case let d as Double:
            out.append(0xcb)
            appendBE(d.bitPattern, &out)
        case let f as Float:
            out.append(0xcb)
            appendBE(Double(f).bitPattern, &out)
        case let data as Data:
            let n = data.count
            if n < 256 { out.append(0xc4); out.append(UInt8(n)) }
            else if n < 65536 { out.append(0xc5); appendBE(UInt16(n), &out) }
            else { out.append(0xc6); appendBE(UInt32(n), &out) }
            out.append(data)
        case let arr as [Any?]:
            let n = arr.count
            if n < 16 { out.append(0x90 | UInt8(n)) }
            else if n < 65536 { out.append(0xdc); appendBE(UInt16(n), &out) }
            else { out.append(0xdd); appendBE(UInt32(n), &out) }
            for v in arr { write(v, into: &out) }
        case let arr as [Any]:
            write(arr.map { Optional($0) }, into: &out)
        case let dict as [String: Any?]:
            let n = dict.count
            if n < 16 { out.append(0x80 | UInt8(n)) }
            else if n < 65536 { out.append(0xde); appendBE(UInt16(n), &out) }
            else { out.append(0xdf); appendBE(UInt32(n), &out) }
            for (k, v) in dict.sorted(by: { $0.key < $1.key }) {
                write(k, into: &out)
                write(v, into: &out)
            }
        case let dict as [String: Any]:
            write(dict.mapValues { Optional($0) } as [String: Any?], into: &out)
        case let n as NSNumber:
            // JSONSerialization numbers
            if CFGetTypeID(n) == CFBooleanGetTypeID() {
                out.append(n.boolValue ? 0xc3 : 0xc2)
            } else if CFNumberIsFloatType(n) {
                out.append(0xcb)
                appendBE(n.doubleValue.bitPattern, &out)
            } else {
                writeInt(n.int64Value, &out)
            }
        default:
            write(String(describing: value), into: &out)
        }
    }

    private static func writeInt(_ i: Int64, _ out: inout Data) {
        if i >= 0 {
            if i < 128 { out.append(UInt8(i)) }
            else if i < 256 { out.append(0xcc); out.append(UInt8(i)) }
            else if i < 65536 { out.append(0xcd); appendBE(UInt16(i), &out) }
            else if i < 4_294_967_296 { out.append(0xce); appendBE(UInt32(i), &out) }
            else { out.append(0xcf); appendBE(UInt64(i), &out) }
        } else {
            if i >= -32 { out.append(UInt8(bitPattern: Int8(i))) }
            else if i >= -128 { out.append(0xd0); out.append(UInt8(bitPattern: Int8(i))) }
            else if i >= -32768 { out.append(0xd1); appendBE(UInt16(bitPattern: Int16(i)), &out) }
            else if i >= -2_147_483_648 { out.append(0xd2); appendBE(UInt32(bitPattern: Int32(i)), &out) }
            else { out.append(0xd3); appendBE(UInt64(bitPattern: i), &out) }
        }
    }

    private static func appendBE<T: FixedWidthInteger>(_ v: T, _ out: inout Data) {
        var be = v.bigEndian
        withUnsafeBytes(of: &be) { out.append(contentsOf: $0) }
    }

    // MARK: decode

    struct DecodeError: Error { let reason: String }

    static func decode(_ data: Data) throws -> Any? {
        var r = Reader(bytes: [UInt8](data))
        return try r.value()
    }

    private struct Reader {
        let bytes: [UInt8]
        var pos = 0

        mutating func u8() throws -> UInt8 {
            guard pos < bytes.count else { throw DecodeError(reason: "eof") }
            defer { pos += 1 }
            return bytes[pos]
        }
        mutating func take(_ n: Int) throws -> ArraySlice<UInt8> {
            guard n >= 0, pos + n <= bytes.count else { throw DecodeError(reason: "eof") }
            defer { pos += n }
            return bytes[pos..<(pos + n)]
        }
        mutating func be<T: FixedWidthInteger>(_: T.Type) throws -> T {
            let s = try take(MemoryLayout<T>.size)
            var v: T = 0
            for b in s { v = (v << 8) | T(b) }
            return v
        }
        mutating func str(_ n: Int) throws -> String {
            String(decoding: try take(n), as: UTF8.self)
        }
        mutating func arr(_ n: Int) throws -> [Any?] {
            var a: [Any?] = []
            a.reserveCapacity(n)
            for _ in 0..<n { a.append(try value()) }
            return a
        }
        mutating func map(_ n: Int) throws -> [String: Any?] {
            var m: [String: Any?] = [:]
            for _ in 0..<n {
                let k = try value()
                let v = try value()
                m[k.map { "\($0)" } ?? "nil"] = v
            }
            return m
        }

        mutating func value() throws -> Any? {
            let b = try u8()
            switch b {
            case 0x00...0x7f: return Int(b)
            case 0x80...0x8f: return try map(Int(b & 0x0f))
            case 0x90...0x9f: return try arr(Int(b & 0x0f))
            case 0xa0...0xbf: return try str(Int(b & 0x1f))
            case 0xc0: return nil
            case 0xc2: return false
            case 0xc3: return true
            case 0xc4: return Data(try take(Int(try u8())))
            case 0xc5: return Data(try take(Int(try be(UInt16.self))))
            case 0xc6: return Data(try take(Int(try be(UInt32.self))))
            case 0xca: return Double(Float(bitPattern: try be(UInt32.self)))
            case 0xcb: return Double(bitPattern: try be(UInt64.self))
            case 0xcc: return Int(try u8())
            case 0xcd: return Int(try be(UInt16.self))
            case 0xce: return Int(try be(UInt32.self))
            case 0xcf: return Int(truncatingIfNeeded: try be(UInt64.self))
            case 0xd0: return Int(Int8(bitPattern: try u8()))
            case 0xd1: return Int(Int16(bitPattern: try be(UInt16.self)))
            case 0xd2: return Int(Int32(bitPattern: try be(UInt32.self)))
            case 0xd3: return Int(Int64(bitPattern: try be(UInt64.self)))
            case 0xd9: return try str(Int(try u8()))
            case 0xda: return try str(Int(try be(UInt16.self)))
            case 0xdb: return try str(Int(try be(UInt32.self)))
            case 0xdc: return try arr(Int(try be(UInt16.self)))
            case 0xdd: return try arr(Int(try be(UInt32.self)))
            case 0xde: return try map(Int(try be(UInt16.self)))
            case 0xdf: return try map(Int(try be(UInt32.self)))
            case 0xd4: _ = try take(2); return nil // fixext1
            case 0xd5: _ = try take(3); return nil
            case 0xd6: _ = try take(5); return nil
            case 0xd7: _ = try take(9); return nil
            case 0xd8: _ = try take(17); return nil
            case 0xc7: let n = Int(try u8()); _ = try take(n + 1); return nil
            case 0xc8: let n = Int(try be(UInt16.self)); _ = try take(n + 1); return nil
            case 0xc9: let n = Int(try be(UInt32.self)); _ = try take(n + 1); return nil
            case 0xe0...0xff: return Int(Int8(bitPattern: b))
            default: throw DecodeError(reason: "unsupported byte \(b)")
            }
        }
    }
}

// MARK: - CRC32 (IEEE, same as zlib)

enum CRC32 {
    private static let table: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 { c = (c >> 1) ^ ((c & 1) != 0 ? 0xedb88320 : 0) }
        return c
    }

    static func checksum(_ bytes: ArraySlice<UInt8>) -> UInt32 {
        var crc: UInt32 = 0xffffffff
        for b in bytes { crc = (crc >> 8) ^ table[Int((crc ^ UInt32(b)) & 0xff)] }
        return crc ^ 0xffffffff
    }
}

// MARK: - Chunk envelopes

enum Chunker {
    static let chunkSize = 2000

    static func chunks(for payload: Data, messageId: String = UUID().uuidString.lowercased()) -> [Data] {
        let bytes = [UInt8](payload)
        let idBytes = Array(messageId.utf8)
        let total = max(1, Int((Double(bytes.count) / Double(chunkSize)).rounded(.up)))
        var result: [Data] = []
        for i in 0..<total {
            let start = i * chunkSize
            let end = min(start + chunkSize, bytes.count)
            let part = bytes[start..<end]
            var d = Data()
            d.append(UInt8(idBytes.count))
            d.append(contentsOf: idBytes)
            appendBE(UInt16(i), &d)
            appendBE(UInt16(total), &d)
            appendBE(CRC32.checksum(part), &d)
            appendBE(UInt16(part.count), &d)
            d.append(contentsOf: part)
            result.append(d)
        }
        return result
    }

    private static func appendBE<T: FixedWidthInteger>(_ v: T, _ out: inout Data) {
        var be = v.bigEndian
        withUnsafeBytes(of: &be) { out.append(contentsOf: $0) }
    }
}

/// Reassembles complete messages from a byte stream of chunk envelopes.
final class ChunkReader {
    private var buffer: [UInt8] = []
    private var pending: [String: (total: Int, parts: [Int: [UInt8]], at: Date)] = [:]

    /// Feed raw bytes; returns any complete message payloads.
    func feed(_ data: Data) -> [Data] {
        buffer.append(contentsOf: data)
        var out: [Data] = []
        while !buffer.isEmpty {
            let idLen = Int(buffer[0])
            if idLen == 0 || idLen > 64 { buffer.removeFirst(); continue }
            let header = 1 + idLen + 2 + 2 + 4 + 2
            if buffer.count < header { break }
            let idSlice = buffer[1..<(1 + idLen)]
            let messageId = String(decoding: idSlice, as: UTF8.self)
            let t = 1 + idLen
            let index = Int(be16(t))
            let total = Int(be16(t + 2))
            let crc = be32(t + 4)
            let len = Int(be16(t + 8))
            if idLen != 36 || total == 0 || total > 1000 || index >= total || len > 4096 {
                buffer.removeFirst()
                continue
            }
            if buffer.count < header + len { break }
            let payload = Array(buffer[header..<(header + len)])
            if CRC32.checksum(payload[...]) != crc {
                buffer.removeFirst()
                continue
            }
            buffer.removeFirst(header + len)

            var entry = pending[messageId] ?? (total: total, parts: [:], at: Date())
            entry.parts[index] = payload
            entry.at = Date()
            if entry.parts.count == entry.total {
                pending[messageId] = nil
                var whole: [UInt8] = []
                for i in 0..<entry.total { whole.append(contentsOf: entry.parts[i] ?? []) }
                out.append(Data(whole))
            } else {
                pending[messageId] = entry
            }
        }
        // drop stale partial messages
        let cutoff = Date().addingTimeInterval(-30)
        pending = pending.filter { $0.value.at > cutoff }
        return out
    }

    func reset() {
        buffer.removeAll()
        pending.removeAll()
    }

    private func be16(_ i: Int) -> UInt16 { (UInt16(buffer[i]) << 8) | UInt16(buffer[i + 1]) }
    private func be32(_ i: Int) -> UInt32 {
        (UInt32(buffer[i]) << 24) | (UInt32(buffer[i + 1]) << 16) | (UInt32(buffer[i + 2]) << 8) | UInt32(buffer[i + 3])
    }
}
