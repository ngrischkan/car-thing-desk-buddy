import AppKit
import Foundation

/// Scores for the bottom ticker, from ESPN's free public scoreboard feed.
/// Favourite teams come from config.json "teams": ["football/college-football:130", ...]
/// (ESPN league path : ESPN team id). 130 is Michigan in ESPN's college sports.
final class SportsWatcher {
    struct Side: Equatable { var abbr: String; var score: String; var rank: Int; var logo: String; var name: String = ""; var color: String = ""; var record: String = "" }
    struct Item: Equatable {
        var sport: String; var away: Side; var home: Side; var status: String
        var state: String; var live: Bool; var fav: Bool
        var start: Int = 0   // seconds since 1970, 0 when the time is TBD
        var key: String { "\(sport) \(away.abbr) \(home.abbr) \(status)" }
        var dict: [String: Any] {
            func side(_ x: Side) -> [String: Any] { ["abbr": x.abbr, "score": x.score, "rank": x.rank, "logo": x.logo, "name": x.name, "color": x.color, "record": x.record] }
            return ["kind": "game", "sport": sport, "away": side(away), "home": side(home), "status": status,
                    "state": state, "live": live, "fav": fav, "start": start]
        }
    }
    /// logo key -> data: URL (small PNG), downloaded once
    private(set) var logos: [String: String] = [:]
    private var logoPending = Set<String>()
    var onLogo: ((String, String) -> Void)?

    var onUpdate: (([Item]) -> Void)?
    private(set) var items: [Item] = []
    private var timer: Timer?
    private var anyLive = false
    private var lastFetch = Date.distantPast

    static let defaultTeams = [
        "football/college-football:130",
        "basketball/mens-college-basketball:130",
        "basketball/womens-college-basketball:130",
        "hockey/mens-college-hockey:130",
        "basketball/nba:5",
        "baseball/mlb:5",
        "hockey/nhl:29",
        "soccer/usa.1:183",
    ]
    static func sportLabel(_ league: String) -> String {
        switch league {
        case "football/college-football": return "CFB"
        case "basketball/mens-college-basketball": return "NCAAM"
        case "basketball/womens-college-basketball": return "NCAAW"
        case "hockey/mens-college-hockey": return "NCAAH"
        case "soccer/usa.1": return "MLS"
        case "soccer/usa.nwsl": return "NWSL"
        case "soccer/eng.1": return "EPL"
        default: return (league.split(separator: "/").last.map(String.init) ?? league).uppercased()
        }
    }
    /// Ranked-vs-ranked games from these leagues are added as "big games".
    static let bigGameLeagues = ["football/college-football", "basketball/mens-college-basketball"]

    func start() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in self?.tick() }
        refresh()
    }

    private func tick() {
        // every minute while something is live, otherwise every 10 minutes
        let gap: TimeInterval = anyLive ? 55 : 600
        if Date().timeIntervalSince(lastFetch) >= gap { refresh() }
    }

    private func teams() -> [(String, String)] {
        var list = SportsWatcher.defaultTeams
        if let data = try? Data(contentsOf: Paths.config),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let t = obj["teams"] as? [String], !t.isEmpty {
            list = t
        }
        return list.compactMap { s in
            let p = s.split(separator: ":")
            return p.count == 2 ? (String(p[0]), String(p[1])) : nil
        }
    }

    // MARK: BottomLine extras (headlines, records, game leaders)

    /// One non-game entry on the BottomLine: a headline or a stat line for a favourite team.
    struct Extra: Equatable {
        var kind: String      // "news" or "stat"
        var sport: String
        var label: String     // NEWS, RECORD, LEADERS
        var team: Side
        var text: String
        var dict: [String: Any] {
            ["kind": kind, "sport": sport, "label": label, "text": text, "fav": true,
             "team": ["abbr": team.abbr, "score": "", "rank": team.rank, "logo": team.logo, "name": team.name, "color": team.color]]
        }
    }
    private struct TeamInfo { var side: Side; var record: String; var standing: String }
    private struct Headline { var text: String; var date: Date }

    /// Everything the screen shows, in BottomLine order, as plain dictionaries.
    private(set) var feed: [[String: Any]] = []
    private var info: [String: TeamInfo] = [:]       // "league:id" -> record/standing
    private var news: [String: [Headline]] = [:]     // "league:id" -> recent headlines
    private var lastInfo = Date.distantPast
    private var juniors: [[String: Any]] = []        // World Juniors games as last fetched
    private var juniorsAt = Date.distantPast
    private var leagueLogo: [String: String] = [:]   // sport label (NBA, CFB…) -> league logo URL

    /// ESPN's own college hockey icon is thin sticks with black tape, which disappears on the black league block.
    private static let betterLeagueLogos = ["hockey/mens-college-hockey": "https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png"]

    /// League logo from a scoreboard response, preferring the version made for dark backgrounds.
    private static func leagueLogoURL(_ json: [String: Any]?, league: String) -> String? {
        if let better = betterLeagueLogos[league] { return better }
        guard let lg = (json?["leagues"] as? [[String: Any]])?.first,
              let logos = lg["logos"] as? [[String: Any]], !logos.isEmpty else { return nil }
        let dark = logos.first { (($0["rel"] as? [String]) ?? []).contains("dark") }
        return ((dark ?? logos[0])["href"] as? String)
    }

    func refresh() {
        lastFetch = Date()
        let teamList = teams()
        let doInfo = Date().timeIntervalSince(lastInfo) > 1800   // records + news every 30 min
        if doInfo { lastInfo = Date() }
        let group = DispatchGroup()
        let lock = NSLock()
        var games: [Int: [(item: Item, event: String, abbr: String)]] = [:]
        var big: [Item] = []
        var newInfo: [String: TeamInfo] = [:]
        var newNews: [String: [Headline]] = [:]
        var newLeagueLogos: [String: String] = [:]

        for (idx, (league, id)) in teamList.enumerated() {
            let key = "\(league):\(id)"
            group.enter()
            fetchSchedule(league, id) { events, abbr in
                defer { group.leave() }
                var out: [(item: Item, event: String, abbr: String)] = []
                for e in Self.pickTeamGames(events) {
                    if let it = Self.item(e, fav: true, league: league) { out.append((it, (e["id"] as? String) ?? "", abbr)) }
                }
                lock.lock(); games[idx] = out; lock.unlock()
            }
            if leagueLogo[Self.sportLabel(league)] == nil && !Self.bigGameLeagues.contains(league) {
                group.enter()
                fetch("https://site.api.espn.com/apis/site/v2/sports/\(league)/scoreboard") { json in
                    defer { group.leave() }
                    if let u = Self.leagueLogoURL(json, league: league) { lock.lock(); newLeagueLogos[Self.sportLabel(league)] = u; lock.unlock() }
                }
            }
            if doInfo {
                group.enter()
                fetch("https://site.api.espn.com/apis/site/v2/sports/\(league)/teams/\(id)") { json in
                    defer { group.leave() }
                    guard let t = json?["team"] as? [String: Any], let ti = Self.teamInfo(t, college: league.contains("college")) else { return }
                    lock.lock(); newInfo[key] = ti; lock.unlock()
                }
                group.enter()
                fetch("https://site.api.espn.com/apis/site/v2/sports/\(league)/news?team=\(id)&limit=10") { json in
                    defer { group.leave() }
                    guard let arts = json?["articles"] as? [[String: Any]] else { return }
                    let hs = Self.headlines(arts)
                    lock.lock(); newNews[key] = hs; lock.unlock()
                }
            }
        }
        if WorldJuniors.isOn() {
            group.enter()
            fetchAny(WorldJuniors.feedURL) { [weak self] obj in
                DispatchQueue.main.async {
                    if let self = self, let events = obj as? [[String: Any]] { self.juniors = events; self.juniorsAt = Date() }
                    group.leave()
                }
            }
        }
        for league in Self.bigGameLeagues {
            group.enter()
            fetch("https://site.api.espn.com/apis/site/v2/sports/\(league)/scoreboard") { json in
                defer { group.leave() }
                if let u = Self.leagueLogoURL(json, league: league) { lock.lock(); newLeagueLogos[Self.sportLabel(league)] = u; lock.unlock() }
                guard let events = json?["events"] as? [[String: Any]] else { return }
                lock.lock()
                for e in events where Self.isBigGame(e) {
                    if let it = Self.item(e, fav: false, league: league) { big.append(it) }
                }
                lock.unlock()
            }
        }
        group.notify(queue: .main) { [weak self] in
            guard let self = self else { return }
            for (k, v) in newLeagueLogos { self.leagueLogo[k] = v }
            if doInfo {
                // keep the old values for any team whose fetch failed this time
                for (k, v) in newInfo { self.info[k] = v }
                for (k, v) in newNews { self.news[k] = v }
            }
            // second pass: game leaders for each favourite's game
            let g2 = DispatchGroup()
            var leaders: [String: [String: [String]]] = [:]   // event id -> team abbr -> lines
            var eventLeagues = Set<String>()
            for (idx, t) in teamList.enumerated() {
                for g in games[idx] ?? [] where !g.event.isEmpty { eventLeagues.insert("\(t.0)|\(g.event)") }
            }
            for el in eventLeagues {
                let parts = el.split(separator: "|").map(String.init)
                guard parts.count == 2 else { continue }
                g2.enter()
                self.fetch("https://site.api.espn.com/apis/site/v2/sports/\(parts[0])/summary?event=\(parts[1])") { json in
                    defer { g2.leave() }
                    guard let json = json else { return }
                    let l = Self.leaderLines(json)
                    lock.lock(); leaders[parts[1]] = l; lock.unlock()
                }
            }
            g2.notify(queue: .main) { [weak self] in
                guard let self = self else { return }
                self.buildFeed(teamList: teamList, games: games, big: big, leaders: leaders)
            }
        }
    }

    private func buildFeed(teamList: [(String, String)], games: [Int: [(item: Item, event: String, abbr: String)]],
                           big: [Item], leaders: [String: [String: [String]]]) {
        var gameItems: [Item] = []
        var out: [[String: Any]] = []
        var seenNews = Set<String>()
        // live games first, like the BottomLine jumping to a game in progress
        let order = teamList.indices.sorted { a, b in
            let la = (games[a] ?? []).contains { $0.item.live }, lb = (games[b] ?? []).contains { $0.item.live }
            return la && !lb
        }
        for idx in order {
            let (league, id) = teamList[idx]
            let key = "\(league):\(id)"
            let sport = Self.sportLabel(league)
            let ti = info[key]
            for g in games[idx] ?? [] {
                gameItems.append(g.item)
                out.append(g.item.dict)
                let mine = g.item.away.abbr == g.abbr ? g.item.away : g.item.home
                if let lines = leaders[g.event]?[g.abbr], !lines.isEmpty {
                    out.append(Extra(kind: "stat", sport: sport, label: g.item.state == "pre" ? "SEASON" : "LEADERS",
                                     team: ti?.side ?? mine, text: lines.joined(separator: "  ·  ")).dict)
                }
            }
            if let ti = ti, !ti.record.isEmpty {
                let text = ti.standing.isEmpty ? ti.record : "\(ti.record)  ·  \(ti.standing)"
                out.append(Extra(kind: "stat", sport: sport, label: "RECORD", team: ti.side, text: text).dict)
            }
            for h in (news[key] ?? []) where !seenNews.contains(h.text) {
                seenNews.insert(h.text)
                out.append(Extra(kind: "news", sport: sport, label: "NEWS",
                                 team: ti?.side ?? Side(abbr: "", score: "", rank: 99, logo: ""), text: h.text).dict)
            }
        }
        let favKeys = Set(gameItems.map { $0.key })
        // World Juniors: first while a game is on, otherwise after the favourites. Nothing if the feed went quiet.
        if Date().timeIntervalSince(juniorsAt) < 25 * 60 {
            let wj = WorldJuniors.board(juniors)
            let entries = wj.games.map { $0.dict } + wj.standings.map { $0.dict }
            if wj.live { out = entries + out } else { out += entries }
            gameItems += wj.games
            if !entries.isEmpty { leagueLogo[WorldJuniors.sport] = WorldJuniors.logoURL }
        }
        for b in big.filter({ !favKeys.contains($0.key) }).prefix(8) {
            gameItems.append(b)
            out.append(b.dict)
        }
        out = out.map { d in
            var d = d
            if let sp = d["sport"] as? String, let u = leagueLogo[sp] { d["leagueLogo"] = u }
            return d
        }
        for u in leagueLogo.values { wantLogo(u) }
        for it in gameItems { wantLogo(it.away.logo); wantLogo(it.home.logo) }
        for t in info.values { wantLogo(t.side.logo) }
        anyLive = gameItems.contains { $0.live }
        items = gameItems
        if !(out as NSArray).isEqual(to: feed) {
            feed = out
            let nNews = out.filter { ($0["kind"] as? String) == "news" }.count
            let nStat = out.filter { ($0["kind"] as? String) == "stat" }.count
            Log.info("sports: \(gameItems.count) games (\(gameItems.filter { $0.live }.count) live), \(nStat) stats, \(nNews) headlines")
            onUpdate?(items)
        }
    }

    private static func teamInfo(_ t: [String: Any], college: Bool) -> TeamInfo? {
        let abbr = (t["abbreviation"] as? String) ?? ""
        guard !abbr.isEmpty else { return nil }
        var logo = ""
        if let ls = t["logos"] as? [[String: Any]], let h = ls.first?["href"] as? String { logo = h }
        let rankNum = (t["rank"] as? NSNumber)?.intValue ?? 99
        let items = ((t["record"] as? [String: Any])?["items"] as? [[String: Any]]) ?? []
        let total = items.first { ($0["type"] as? String) == "total" } ?? items.first
        let record = (total?["summary"] as? String) ?? ""
        let standing = (t["standingSummary"] as? String) ?? ""
        // college teams read best by school ("Michigan"), pro teams by nickname ("Cavaliers")
        let disp = ((college ? t["location"] : t["shortDisplayName"]) as? String) ?? (t["displayName"] as? String) ?? abbr
        return TeamInfo(side: Side(abbr: abbr, score: "", rank: rankNum, logo: logo, name: disp,
                                   color: (t["color"] as? String) ?? ""), record: record, standing: standing)
    }

    /// Up to 2 headlines from the last 3 days, skipping video clips.
    private static func headlines(_ arts: [[String: Any]]) -> [Headline] {
        let now = Date()
        var out: [Headline] = []
        for a in arts {
            guard let h = a["headline"] as? String, !h.isEmpty else { continue }
            if (a["type"] as? String) == "Media" { continue }
            let d = (a["published"] as? String).flatMap { Self.isoFrac.date(from: $0) ?? Self.iso.date(from: $0) } ?? now
            if now.timeIntervalSince(d) > 3 * 86400 { continue }
            out.append(Headline(text: h, date: d))
            if out.count == 2 { break }
        }
        return out
    }
    private static let isoFrac: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    /// Top performers per team from ESPN's game summary: "D. MITCHELL 31 PTS".
    static func leaderLines(_ json: [String: Any]) -> [String: [String]] {
        guard let arr = json["leaders"] as? [[String: Any]] else { return [:] }
        var out: [String: [String]] = [:]
        for t in arr {
            let abbr = ((t["team"] as? [String: Any])?["abbreviation"] as? String) ?? ""
            var lines: [String] = []
            for cat in ((t["leaders"] as? [[String: Any]]) ?? []).prefix(2) {
                guard let top = (cat["leaders"] as? [[String: Any]])?.first else { continue }
                let name = ((top["athlete"] as? [String: Any])?["shortName"] as? String) ?? ""
                // soccer says "Matches: 12, Goals: 5": keep the part that matters
                let dv = ((top["displayValue"] as? String) ?? "")
                    .replacingOccurrences(of: "^Matches: \\d+, ", with: "", options: .regularExpression)
                let catName = ((cat["shortDisplayName"] as? String) ?? (cat["abbreviation"] as? String)
                               ?? (cat["displayName"] as? String) ?? "")
                var val = dv
                // a bare number ("31" or "24.7") gets the category name after it
                if !dv.isEmpty, Double(dv) != nil, !catName.isEmpty { val = "\(dv) \(catName)" }
                if !name.isEmpty && !val.isEmpty { lines.append("\(name) \(val)") }
            }
            if !abbr.isEmpty { out[abbr] = lines }
        }
        return out
    }

    /// A team's games and its abbreviation. ESPN lists soccer results and upcoming matches separately, so soccer needs both.
    private func fetchSchedule(_ league: String, _ id: String, done: @escaping ([[String: Any]], String) -> Void) {
        let url = "https://site.api.espn.com/apis/site/v2/sports/\(league)/teams/\(id)/schedule"
        func read(_ json: [String: Any]?) -> ([[String: Any]], String) {
            ((json?["events"] as? [[String: Any]]) ?? [], ((json?["team"] as? [String: Any])?["abbreviation"] as? String) ?? "")
        }
        fetch(url) { [weak self] json in
            let (events, abbr) = read(json)
            guard league.hasPrefix("soccer/"), let self = self else { return done(events, abbr) }
            self.fetch(url + "?fixture=true") { json in
                let (more, abbr2) = read(json)
                done(events + more, abbr.isEmpty ? abbr2 : abbr)
            }
        }
    }

    private func fetch(_ url: String, done: @escaping ([String: Any]?) -> Void) {
        fetchAny(url) { done($0 as? [String: Any]) }
    }

    private func fetchAny(_ url: String, done: @escaping (Any?) -> Void) {
        guard let u = URL(string: url) else { return done(nil) }
        var req = URLRequest(url: u, timeoutInterval: 20)
        req.setValue("DeskBuddy/0.4", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { data, _, err in
            if let err = err { Log.info("sports: fetch failed \(u.path): \(err.localizedDescription)") }
            let obj = data.flatMap { try? JSONSerialization.jsonObject(with: $0) }
            done(obj)
        }.resume()
    }

    // MARK: parsing (ESPN site API)

    private static func comp(_ e: [String: Any]) -> [String: Any]? {
        (e["competitions"] as? [[String: Any]])?.first
    }
    private static func state(_ e: [String: Any]) -> String {
        let st = (comp(e)?["status"] as? [String: Any]) ?? (e["status"] as? [String: Any])
        return ((st?["type"] as? [String: Any])?["state"] as? String) ?? "pre"
    }
    private static func detail(_ e: [String: Any]) -> String {
        let st = (comp(e)?["status"] as? [String: Any]) ?? (e["status"] as? [String: Any])
        return ((st?["type"] as? [String: Any])?["shortDetail"] as? String) ?? ""
    }
    private static let iso: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()
    private static func date(_ e: [String: Any]) -> Date? {
        guard var s = e["date"] as? String else { return nil }
        if s.count == 17 { s.insert(contentsOf: ":00", at: s.index(s.startIndex, offsetBy: 16)) } // 2026-12-20T19:30Z
        return iso.date(from: s)
    }

    /// Live game, the last result (if within 2 days) and the next game (if within 10 days).
    static func pickTeamGames(_ events: [[String: Any]]) -> [[String: Any]] {
        let now = Date()
        if let live = events.first(where: { state($0) == "in" }) { return [live] }
        var out: [[String: Any]] = []
        let done = events.filter { state($0) == "post" }.compactMap { e in date(e).map { (e, $0) } }
        if let last = done.max(by: { $0.1 < $1.1 }), now.timeIntervalSince(last.1) < 2 * 86400 { out.append(last.0) }
        let upcoming = events.filter { state($0) == "pre" }.compactMap { e in date(e).map { (e, $0) } }
            .filter { $0.1 > now.addingTimeInterval(-6 * 3600) }
        if let next = upcoming.min(by: { $0.1 < $1.1 }), next.1.timeIntervalSince(now) < 10 * 86400 { out.append(next.0) }
        return out
    }

    private static func rank(_ c: [String: Any]) -> Int {
        let r = (c["curatedRank"] as? [String: Any])?["current"]
        return (r as? NSNumber)?.intValue ?? 99
    }

    static func isBigGame(_ e: [String: Any]) -> Bool {
        guard let cs = comp(e)?["competitors"] as? [[String: Any]], cs.count == 2 else { return false }
        return cs.allSatisfy { let r = rank($0); return r >= 1 && r <= 25 } && state(e) != "post" || {
            // finished ranked games stay for the rest of the day
            guard cs.allSatisfy({ let r = rank($0); return r >= 1 && r <= 25 }), let d = date(e) else { return false }
            return Date().timeIntervalSince(d) < 14 * 3600
        }()
    }

    private static func score(_ c: [String: Any]) -> String {
        if let s = c["score"] as? String { return s }
        if let d = c["score"] as? [String: Any] {
            if let s = d["displayValue"] as? String { return s }
            if let v = d["value"] as? NSNumber { return String(v.intValue) }
        }
        return ""
    }

    private static let dayFmt: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "EEE h:mma"
        return f
    }()

    private static func startSeconds(_ e: [String: Any]) -> Int {
        let valid = (e["timeValid"] as? Bool) ?? (comp(e)?["timeValid"] as? Bool) ?? true
        guard valid, let d = date(e) else { return 0 }
        return Int(d.timeIntervalSince1970)
    }

    static func item(_ e: [String: Any], fav: Bool, league: String) -> Item? {
        guard let cs = comp(e)?["competitors"] as? [[String: Any]], cs.count == 2 else { return nil }
        let away = cs.first { ($0["homeAway"] as? String) == "away" } ?? cs[0]
        let home = cs.first { ($0["homeAway"] as? String) == "home" } ?? cs[1]
        func side(_ c: [String: Any]) -> Side {
            let team = (c["team"] as? [String: Any]) ?? [:]
            let abbr = (team["abbreviation"] as? String) ?? "?"
            var logo = (team["logo"] as? String) ?? ""
            if logo.isEmpty, let ls = team["logos"] as? [[String: Any]], let h = ls.first?["href"] as? String { logo = h }
            let college = league.contains("college")
            let nm = ((college ? team["location"] : team["shortDisplayName"]) as? String)
                ?? (team["shortDisplayName"] as? String) ?? (team["displayName"] as? String) ?? abbr
            let rec = ((c["records"] as? [[String: Any]])?.first?["summary"] as? String)
                ?? ((c["record"] as? [[String: Any]])?.first?["displayValue"] as? String) ?? ""
            return Side(abbr: abbr, score: score(c), rank: rank(c), logo: logo, name: nm,
                        color: (team["color"] as? String) ?? "", record: rec)
        }
        let st = state(e)
        let status: String
        if st == "pre" { status = date(e).map { dayFmt.string(from: $0).uppercased() } ?? detail(e).uppercased() }
        else if st == "post" { status = "FINAL" }
        else { status = detail(e).uppercased() }
        return Item(sport: sportLabel(league), away: side(away), home: side(home), status: status,
                    state: st, live: st == "in", fav: fav, start: startSeconds(e))
    }

    // MARK: logos (downloaded on the Mac, shrunk, sent to the Car Thing as data URLs)

    private func wantLogo(_ url: String) {
        guard !url.isEmpty, logos[url] == nil, !logoPending.contains(url), let u = URL(string: url) else { return }
        logoPending.insert(url)
        URLSession.shared.dataTask(with: u) { [weak self] data, _, _ in
            let small = data.flatMap { Self.shrink($0, to: 48) }
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.logoPending.remove(url)
                guard let png = small else { Log.info("sports: logo failed \(url)"); return }
                let d = "data:image/png;base64," + png.base64EncodedString()
                self.logos[url] = d
                self.onLogo?(url, d)
            }
        }.resume()
    }

    private static func shrink(_ data: Data, to px: Int) -> Data? {
        guard let src = NSImage(data: data),
              let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                                         samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                         colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        NSGraphicsContext.current?.imageInterpolation = .high
        // keep the logo's shape: tall or wide ones are centred in the square, not stretched
        let side = CGFloat(px), big = max(src.size.width, src.size.height)
        let w = big > 0 ? side * src.size.width / big : side, h = big > 0 ? side * src.size.height / big : side
        src.draw(in: NSRect(x: (side - w) / 2, y: (side - h) / 2, width: w, height: h), from: .zero, operation: .copy, fraction: 1)
        NSGraphicsContext.restoreGraphicsState()
        return rep.representation(using: .png, properties: [:])
    }
}
