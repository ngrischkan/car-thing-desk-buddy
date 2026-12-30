import Foundation

/// The men's World Junior Championship (under-20 hockey) on the ticker, only while it is being played.
/// ESPN does not carry it, so this reads theScore's public feed. Everything here switches itself off
/// after the gold medal game. For another year, change `lastDay`, `playoffs` and `groups`.
enum WorldJuniors {
    static let feedURL = "https://api.thescore.com/wjhc/events"
    /// The label holds "HOCKEY" so the driver on the screen plays hockey. It wraps onto two lines.
    static let sport = "WJC HOCKEY"
    /// IIHF under-20 championship badge. theScore's feed has no league logo. Downloaded once per start, like the others.
    static let logoURL = "https://thumb.wikimedia.org/wikipedia/en/thumb/b/b4/IIHF_U20_World_Championship_logo.svg/500px-IIHF_U20_World_Championship_logo.svg.png"

    private static func utc(_ s: String) -> Date { ISO8601DateFormatter().date(from: s)! }
    /// The team listed with the favourites in today's games.
    static let favourite = "CAN"
    /// Quarterfinals start Jan 2 2027, 12:00 in Alberta. Group standings are old news from then on.
    static let playoffs = utc("2027-01-02T19:00:00Z")
    /// The gold medal game starts Jan 5 2027, 7:30 PM in Alberta (02:30 UTC).
    /// At `lastDay` everything goes, except a game still being played; at `hardStop` that goes too.
    static let lastDay = utc("2027-01-06T06:00:00Z")
    static let hardStop = utc("2027-01-06T10:00:00Z")

    static let groups: [(name: String, teams: [String])] = [
        ("GROUP A", ["USA", "FIN", "SWE", "GER", "SVK"]),
        ("GROUP B", ["CAN", "CZE", "SUI", "LAT", "NOR"]),
    ]

    static func isOn(_ now: Date = Date()) -> Bool { now < hardStop }

    /// What the ticker shows right now.
    struct Board {
        var games: [SportsWatcher.Item] = []
        var standings: [SportsWatcher.Extra] = []
        var live: Bool { games.contains { $0.live } }
    }

    private struct Game {
        var item: SportsWatcher.Item; var date: Date; var group: Bool
        var away: String; var home: String; var awayGoals: Int; var homeGoals: Int; var extraTime: Bool
    }

    private static let gameDate: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss Z"   // Wed, 30 Dec 2026 19:00:00 -0000
        return f
    }()
    private static let startFmt: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "EEE h:mma"
        return f
    }()

    /// Live games, results less than 14 hours past their start (so last night's are gone by midday),
    /// and up to 4 games in the next 2 days.
    static func board(_ events: [[String: Any]], now: Date = Date()) -> Board {
        guard now < hardStop else { return Board() }
        let all = events.compactMap(parse).sorted { $0.date < $1.date }
        let live = all.filter { $0.item.live && now.timeIntervalSince($0.date) < 8 * 3600 }
        if now >= lastDay { return Board(games: live.map { $0.item }) }

        let table = groupTable(all)
        let done = all.filter { $0.item.state == "post" && now.timeIntervalSince($0.date) < 14 * 3600 }
        let next = all.filter { $0.item.state == "pre" && $0.date > now.addingTimeInterval(-3600)
                                && $0.date.timeIntervalSince(now) < 48 * 3600 }.prefix(4)
        let games = (live + done + next).map { g -> SportsWatcher.Item in
            var it = g.item
            if g.group {
                it.away.record = table[g.away]?.record ?? ""
                it.home.record = table[g.home]?.record ?? ""
            }
            return it
        }
        return Board(games: games, standings: now < playoffs ? standings(table, all) : [])
    }

    /// Today's games for the list on the screen: the favourite's in the group stage, all of them from the quarterfinals on.
    static func today(_ events: [[String: Any]], now: Date = Date()) -> [SportsWatcher.Today] {
        guard now < hardStop else { return [] }
        return events.compactMap(parse).filter { g in
            SportsWatcher.isToday(g.date, live: g.item.live, now: now) && (!g.group || g.away == favourite || g.home == favourite)
        }.map { g in
            var it = g.item
            it.fav = g.away == favourite || g.home == favourite
            if it.status != "TIME TBD" { it.start = Int(g.date.timeIntervalSince1970) }
            return SportsWatcher.Today(item: it, at: Int(g.date.timeIntervalSince1970), event: "wjc \(g.away) \(g.home)")
        }
    }

    private static func parse(_ e: [String: Any]) -> Game? {
        guard let ds = e["game_date"] as? String, let date = gameDate.date(from: ds) else { return nil }
        let box = e["box_score"] as? [String: Any]
        let prog = (box?["progress"] as? [String: Any]) ?? [:]
        let raw = ((e["event_status"] as? String) ?? (e["status"] as? String) ?? "").lowercased()
        let label = ((prog["clock_label"] as? String) ?? "").uppercased()

        let state: String, status: String
        switch raw {
        case "pre_game":
            state = "pre"
            status = (e["tba"] as? Bool) == true ? "TIME TBD" : startFmt.string(from: date).uppercased()
        case "in_progress":
            state = "in"; status = label.isEmpty ? "LIVE" : label
        case "final":
            state = "post"; status = label.isEmpty ? "FINAL" : label
        default:
            return nil   // postponed, cancelled or something new: better nothing than a wrong score
        }

        let sc = box?["score"] as? [String: Any]
        func goals(_ side: String) -> Int? { ((sc?[side] as? [String: Any])?["score"] as? NSNumber)?.intValue }
        func side(_ key: String, _ goals: Int?) -> SportsWatcher.Side {
            let t = (e[key] as? [String: Any]) ?? [:]
            let abbr = (t["abbreviation"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "TBD"
            let logos = (t["logos"] as? [String: Any]) ?? [:]
            let logo = (logos["w72xh72"] as? String) ?? (logos["small"] as? String) ?? ""
            let color = ((t["colour_1"] as? String) ?? "").replacingOccurrences(of: "#", with: "")
            return SportsWatcher.Side(abbr: abbr, score: state == "pre" ? "" : goals.map(String.init) ?? "",
                                      rank: 99, logo: logo, name: (t["name"] as? String) ?? abbr, color: color)
        }
        let ag = goals("away"), hg = goals("home")
        if state == "post" && (ag == nil || hg == nil) { return nil }
        let a = side("away_team", ag), h = side("home_team", hg)
        if a.abbr == "TBD" && h.abbr == "TBD" { return nil }
        // start stays 0: these are not favourite teams, so they don't belong on the day track
        let item = SportsWatcher.Item(sport: sport, away: a, home: h, status: status, state: state,
                                      live: state == "in", fav: true)
        return Game(item: item, date: date, group: (e["game_type"] as? String) == "Regular Season",
                    away: a.abbr, home: h.abbr, awayGoals: ag ?? 0, homeGoals: hg ?? 0,
                    extraTime: (prog["overtime"] as? Bool) == true || (prog["shootout"] as? Bool) == true)
    }

    // MARK: group standings, worked out from the results

    private struct Row {
        var wins = 0, losses = 0, points = 0, diff = 0, goals = 0
        var record: String { "\(wins)-\(losses), \(points) \(points == 1 ? "PT" : "PTS")" }
    }

    /// Win 3 points, overtime win 2, overtime loss 1. Empty unless all 20 group games are in the feed,
    /// because a partial list would give wrong records.
    private static func groupTable(_ all: [Game]) -> [String: Row] {
        let g = all.filter { $0.group }
        guard g.count == 20 else { return [:] }
        var t: [String: Row] = [:]
        for team in groups.flatMap({ $0.teams }) { t[team] = Row() }
        for x in g where x.item.state == "post" {
            for (team, mine, theirs) in [(x.away, x.awayGoals, x.homeGoals), (x.home, x.homeGoals, x.awayGoals)] {
                guard var r = t[team] else { continue }
                if mine > theirs { r.wins += 1; r.points += x.extraTime ? 2 : 3 }
                else { r.losses += 1; r.points += x.extraTime ? 1 : 0 }
                r.diff += mine - theirs; r.goals += mine
                t[team] = r
            }
        }
        return t
    }

    private static func standings(_ table: [String: Row], _ all: [Game]) -> [SportsWatcher.Extra] {
        guard !table.isEmpty else { return [] }
        return groups.map { grp in
            var order = grp.teams.sorted { a, b in
                let x = table[a]!, y = table[b]!
                return (x.points, x.diff, x.goals) > (y.points, y.diff, y.goals)
            }
            // two teams level on points: the one that won their game goes first
            for i in 0..<(order.count - 1) {
                let a = order[i], b = order[i + 1], p = table[a]!.points
                guard order.filter({ table[$0]!.points == p }).count == 2, table[b]!.points == p,
                      let m = all.first(where: { $0.group && $0.item.state == "post" && Set([$0.away, $0.home]) == Set([a, b]) })
                else { continue }
                if (m.awayGoals > m.homeGoals ? m.away : m.home) == b { order.swapAt(i, i + 1) }
            }
            let text = order.map { "\($0) \(table[$0]!.points)" }.joined(separator: "  ·  ")
            return SportsWatcher.Extra(kind: "news", sport: sport, label: "NEWS",
                                       team: SportsWatcher.Side(abbr: grp.name, score: "", rank: 99, logo: ""),
                                       text: "Points: " + text)
        }
    }
}
