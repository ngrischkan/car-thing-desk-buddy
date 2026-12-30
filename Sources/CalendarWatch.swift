import EventKit
import Foundation

/// The next (or current) timed event from the Mac's Calendar app, for the top-left corner.
final class CalendarWatcher {
    struct Next: Equatable { var title = ""; var when = ""; var now = false }

    var onUpdate: ((Next) -> Void)?
    private(set) var next = Next()
    /// One timed event for the race-track day view (seconds since 1970).
    struct Block: Equatable { var start: Int; var end: Int; var title: String }
    /// Today, tomorrow and the day after, so the screen can carry on while the Mac is away.
    private(set) var blocks: [Block] = []
    private let store = EKEventStore()
    private var timer: Timer?
    private var allowed = false

    func start() {
        let done: (Bool, Error?) -> Void = { [weak self] ok, err in
            DispatchQueue.main.async {
                self?.allowed = ok
                Log.info("calendar: access \(ok ? "granted" : "not granted")\(err.map { " (\($0.localizedDescription))" } ?? "")")
                self?.refresh()
            }
        }
        if #available(macOS 14.0, *) {
            store.requestFullAccessToEvents(completion: done)
        } else {
            store.requestAccess(to: .event, completion: done)
        }
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            self?.refresh()
        }
        timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in self?.refresh() }
    }

    private static let timeFmt: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "h:mma"
        return f
    }()

    func refresh() {
        guard allowed else { return }
        let now = Date()
        let end = now.addingTimeInterval(36 * 3600)
        let pred = store.predicateForEvents(withStart: now, end: end, calendars: nil)
        let events = store.events(matching: pred)
            .filter { !$0.isAllDay && $0.endDate > now }
            .sorted { $0.startDate < $1.startDate }
        var n = Next()
        if let e = events.first {
            n.title = (e.title ?? "").uppercased()
            n.now = e.startDate <= now
            let cal = Calendar.current
            if n.now {
                n.when = "UNTIL " + Self.timeFmt.string(from: e.endDate).uppercased()
            } else {
                let mins = Int(e.startDate.timeIntervalSince(now) / 60)
                if mins < 60 { n.when = "IN \(max(1, mins)) MIN" }
                else if cal.isDateInToday(e.startDate) { n.when = Self.timeFmt.string(from: e.startDate).uppercased() }
                else { n.when = "TMRW " + Self.timeFmt.string(from: e.startDate).uppercased() }
            }
        }
        let dayStart = Calendar.current.startOfDay(for: now)
        let blockPred = store.predicateForEvents(withStart: dayStart, end: dayStart.addingTimeInterval(3 * 86400), calendars: nil)
        let timed = store.events(matching: blockPred)
            .filter { !$0.isAllDay && $0.endDate > dayStart }
            .sorted { $0.startDate < $1.startDate }
        var b: [Block] = []
        for e in timed.prefix(40) {
            let title = String((e.title ?? "").uppercased().prefix(40))
            let block = Block(start: Int(e.startDate.timeIntervalSince1970), end: Int(e.endDate.timeIntervalSince1970), title: title)
            if !b.contains(block) { b.append(block) }   // same event on two calendars
        }
        if n != next || b != blocks {
            next = n
            blocks = b
            onUpdate?(n)
        }
    }
}
