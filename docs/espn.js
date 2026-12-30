// Scores, records and headlines straight from ESPN's public feeds. A port of Sources/Sports.swift for the browser.
// A team is "league:id", for example "nba:5". The Mac app serves the same addresses itself through DESK_BUDDY_API.
import { PRO, COLLEGE } from "./teams.js";

const API = globalThis.DESK_BUDDY_API || "https://site.api.espn.com/apis/site/v2/sports/";
const WJC_FEED = globalThis.DESK_BUDDY_WJC || "https://api.thescore.com/wjhc/events";

export const LEAGUES = {
  nfl: { path: "football/nfl", tag: "NFL", name: "NFL" },
  nba: { path: "basketball/nba", tag: "NBA", name: "NBA" },
  mlb: { path: "baseball/mlb", tag: "MLB", name: "MLB" },
  nhl: { path: "hockey/nhl", tag: "NHL", name: "NHL" },
  cfb: { path: "football/college-football", tag: "CFB", name: "College football", college: "c" },
  ncaam: { path: "basketball/mens-college-basketball", tag: "NCAAM", name: "Men's college hoops", college: "m" },
  ncaaw: { path: "basketball/womens-college-basketball", tag: "NCAAW", name: "Women's college hoops", college: "w" },
  ncaah: { path: "hockey/mens-college-hockey", tag: "NCAAH", name: "College hockey", college: "h",
    // ESPN's own icon is thin sticks with black tape, which disappears on the black league block
    logo: "https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png" },
  wnba: { path: "basketball/wnba", tag: "WNBA", name: "WNBA" },
  mls: { path: "soccer/usa.1", tag: "MLS", name: "MLS", soccer: true },
  epl: { path: "soccer/eng.1", tag: "EPL", name: "Premier League", soccer: true },
  nwsl: { path: "soccer/usa.nwsl", tag: "NWSL", name: "NWSL", soccer: true },
};

// Every team in the picker
export const TEAMS = [];
for (const [lg, list] of Object.entries(PRO))
  for (const t of list.split(";")) {
    const [id, abbr, name] = t.split("|");
    TEAMS.push({ key: `${lg}:${id}`, lg, abbr, name });
  }
for (const t of COLLEGE.split(";")) {
  const [id, abbr, name, flags] = t.split("|");
  for (const [lg, L] of Object.entries(LEAGUES))
    if (L.college && flags.includes(L.college)) TEAMS.push({ key: `${lg}:${id}`, lg, abbr, name });
}
export const TEAM = Object.fromEntries(TEAMS.map(t => [t.key, t]));

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

async function get(url) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20e3);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return await r.json();
  } finally { clearTimeout(t); }
}
const quiet = p => p.catch(e => (console.warn("feed:", e.message), null));
// a few at a time, so ten teams don't mean forty requests at once
async function pool(jobs, n = 4) {
  const q = jobs.slice();
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); }));
}

// ---- reading ESPN's answers ----
const comp = e => (e.competitions || [])[0];
const stateOf = e => (comp(e)?.status || e.status)?.type?.state || "pre";
const LEADER = { Points: "PTS", Assists: "AST", Rebounds: "REB", Goals: "G", Saves: "SV" };

function side(c, lg) {
  const t = c.team || {}, L = LEAGUES[lg], s = c.score;
  const rank = c.curatedRank?.current ?? c.rank ?? 99;
  const rec = (c.records || c.record || [])[0];
  return {
    id: String(t.id || ""), abbr: t.abbreviation || "?",
    name: (L.college ? t.location : t.shortDisplayName || t.name) || t.displayName || t.abbreviation || "?",
    score: s == null ? "" : typeof s === "object" ? String(s.displayValue ?? s.value ?? "") : String(s),
    rank: rank >= 1 && rank <= 25 ? rank : 0, color: t.color || "", record: rec?.summary || rec?.displayValue || "",
  };
}
function parseGame(e, lg, fav = true) {
  const c = comp(e), cs = c?.competitors;
  if (!cs || cs.length !== 2) return null;
  const state = stateOf(e), away = side(cs.find(x => x.homeAway === "away") || cs[0], lg), home = side(cs.find(x => x.homeAway === "home") || cs[1], lg);
  const type = (c.status || e.status)?.type || {}, name = type.name || "";
  if (/POSTPONED|CANCELED|CANCELLED/.test(name)) return null;
  if (state === "pre") away.score = home.score = "";
  return {
    kind: "game", id: String(e.id), lg, sport: LEAGUES[lg].tag, state, live: state === "in", fav, away, home,
    start: Date.parse(e.date || c.date) || 0, tbd: (e.timeValid ?? c.timeValid) === false,
    status: state === "post" ? finalLabel(type) : (type.shortDetail || "").toUpperCase(),
  };
}
const finalLabel = t => { const m = /(\d?OT|SO|\/\d+)/.exec(t.shortDetail || ""); return m ? "FINAL " + m[1].replace("/", "") : "FINAL"; };

// The live game, or the last result (2 days) and the next game (10 days)
function pick(games, now) {
  const live = games.find(g => g.live);
  if (live) return [live];
  const last = games.filter(g => g.state === "post" && now - g.start < 2 * DAY && g.start <= now).sort((a, b) => b.start - a.start)[0];
  const next = games.filter(g => g.state === "pre" && g.start > now - 6 * HOUR && g.start - now < 10 * DAY).sort((a, b) => a.start - b.start)[0];
  return [last, next].filter(Boolean);
}
function leaderLines(json) {
  const out = {};
  for (const t of json.leaders || []) {
    const lines = [];
    for (const cat of (t.leaders || []).slice(0, 2)) {
      const top = cat.leaders?.[0], who = top?.athlete?.shortName, v = top?.displayValue?.replace(/^Matches: \d+, /, "");
      if (!who || !v || v === "0") continue;
      const label = cat.shortDisplayName || cat.abbreviation || LEADER[cat.displayName] || cat.displayName || "";
      lines.push(`${who} ${/^[\d.]+$/.test(v) ? `${v} ${label}`.trim() : v}`);
    }
    if (t.team?.abbreviation && lines.length) out[t.team.abbreviation] = lines.join("  ·  ");
  }
  return out;
}

// ---- World Juniors: theScore's feed, only while the tournament is on (see Sources/WorldJuniors.swift) ----
export const WJC = { key: "wjc", tag: "WJC HOCKEY", name: "World Juniors", ends: Date.parse("2027-01-06T06:00:00Z") };
export const wjcOn = (now = Date.now()) => now < WJC.ends;
export function parseWJC(events, now) {
  const all = [];
  for (const e of events || []) {
    const start = Date.parse(e.game_date), raw = String(e.event_status || e.status || "").toLowerCase();
    const state = { pre_game: "pre", in_progress: "in", final: "post" }[raw];
    if (!start || !state) continue;
    const label = String(e.box_score?.progress?.clock_label || "").toUpperCase(), sc = e.box_score?.score;
    const s = k => {
      const t = e[k + "_team"] || {}, abbr = t.abbreviation || "TBD";
      return { id: "", abbr, name: t.name || abbr, score: state === "pre" ? "" : String(sc?.[k]?.score ?? ""), rank: 0, color: String(t.colour_1 || "").replace("#", ""), record: "" };
    };
    const away = s("away"), home = s("home");
    if ((away.abbr === "TBD" && home.abbr === "TBD") || (state === "post" && (away.score === "" || home.score === ""))) continue;
    all.push({ kind: "game", id: "wjc" + e.id, lg: "wjc", sport: WJC.tag, state, live: state === "in", fav: true, away, home, start, tbd: e.tba === true, status: label || (state === "post" ? "FINAL" : "LIVE"), event: true });
  }
  all.sort((a, b) => a.start - b.start);
  return [
    ...all.filter(g => g.live && now - g.start < 8 * HOUR),
    ...all.filter(g => g.state === "post" && now - g.start < 14 * HOUR),
    ...all.filter(g => g.state === "pre" && g.start > now - HOUR && g.start - now < 2 * DAY).slice(0, 4),
  ];
}

// ---- the feed ----
export class Feed {
  constructor(onUpdate) {
    this.onUpdate = onUpdate;
    this.teams = []; this.sched = {}; this.news = {}; this.leaders = {}; this.logos = {}; this.wjc = [];
    this.lastAll = 0; this.lastNews = 0; this.lastLive = 0; this.ok = 0; this.failed = false; this.busy = false; this.again = false;
    try { const c = JSON.parse(localStorage.getItem("db.feed")); if (c && Date.now() - c.ok < DAY) Object.assign(this, c); } catch {}
  }
  setTeams(teams) {
    const added = teams.some(t => !this.teams.includes(t));
    this.teams = teams.slice();
    this.emit();
    if (added) { this.lastNews = 0; this.refresh(true); }
  }
  start() {
    setInterval(() => this.tick(), 10e3);
    document.addEventListener("visibilitychange", () => this.tick());
    addEventListener("online", () => this.refresh(true));
    this.tick();
  }
  games() { return this.teams.flatMap(t => this.sched[t]?.games || []).concat(this.teams.includes("wjc") && wjcOn() ? this.wjc : []); }
  // live, or due to have started
  hot(now = Date.now()) { return this.games().filter(g => g.live || (g.state === "pre" && !g.tbd && g.start <= now && now - g.start < 5 * HOUR)); }
  tick() {
    if (document.hidden || !this.teams.length) return;
    const now = Date.now();
    if (now - this.lastAll > (this.failed ? MIN : 10 * MIN)) this.refresh();
    else if (this.hot(now).length && now - this.lastLive > 30e3) this.refreshLive();
  }
  async refresh(force) {
    if (this.busy) { this.again ||= force; return; }
    this.busy = true;
    const now = Date.now(), teams = this.teams.filter(t => TEAM[t]), doNews = now - this.lastNews > 30 * MIN;
    this.lastAll = this.lastLive = now;
    let good = 0;
    const jobs = teams.map(key => async () => {
      const [lg, id] = key.split(":"), L = LEAGUES[lg], base = `${API}${L.path}/teams/${id}/schedule`;
      const parts = await Promise.all((L.soccer ? [base, base + "?fixture=true"] : [base]).map(u => quiet(get(u))));
      const j = parts.find(Boolean);
      if (!j) return;
      good++;
      const t = j.team || {}, clean = s => (s && !/null|undefined/.test(s) ? s : "");
      const games = parts.flatMap(p => p?.events || []).map(e => parseGame(e, lg)).filter(Boolean);
      this.sched[key] = {
        side: { abbr: t.abbreviation || TEAM[key].abbr, name: (L.college ? t.location : t.name) || TEAM[key].name, color: t.color || "" },
        record: clean(t.recordSummary), standing: clean(t.standingSummary), games: pick(games, now),
      };
    });
    if (doNews) for (const key of teams) jobs.push(async () => {
      const [lg, id] = key.split(":"), j = await quiet(get(`${API}${LEAGUES[lg].path}/news?team=${id}&limit=10`));
      if (j) this.news[key] = (j.articles || []).filter(a => a.headline && a.type !== "Media" && !(now - Date.parse(a.published) > 3 * DAY)).slice(0, 2).map(a => a.headline);
    });
    for (const lg of new Set(teams.map(t => t.split(":")[0]))) if (LEAGUES[lg].logo) this.logos[lg] = LEAGUES[lg].logo;
    else if (!(lg in this.logos)) jobs.push(async () => {
      const j = await quiet(get(`${API}${LEAGUES[lg].path}/scoreboard`)), ls = j?.leagues?.[0]?.logos;
      if (j) this.logos[lg] = (ls?.find(l => l.rel?.includes("dark")) || ls?.[0])?.href || "";
    });
    if (this.teams.includes("wjc") && wjcOn()) jobs.push(async () => { if (await this.loadWJC()) good++; });
    await pool(jobs);
    const want = teams.length + (this.teams.includes("wjc") && wjcOn() ? 1 : 0);
    this.failed = want > 0 && !good;
    if (good) { this.ok = Date.now(); if (doNews) this.lastNews = now; }
    this.emit();
    // leaders for the games on show, then again only while a game is live
    const need = teams.flatMap(t => this.sched[t]?.games || []).filter(g => this.leaders[g.id]?.state !== g.state || g.live);
    await pool([...new Map(need.map(g => [g.id, g])).values()].map(g => () => this.loadSummary(g)));
    this.busy = false;
    this.emit();
    if (this.again) { this.again = false; this.refresh(true); }
  }
  async refreshLive() {
    if (this.busy) return;
    this.busy = true; this.lastLive = Date.now();
    const hot = [...new Map(this.hot().map(g => [g.id, g])).values()];
    await pool([...hot.filter(g => g.lg !== "wjc").map(g => () => this.loadSummary(g)), ...(hot.some(g => g.lg === "wjc") ? [() => this.loadWJC()] : [])]);
    this.busy = false;
    this.emit();
    if (this.again) { this.again = false; this.refresh(true); }
  }
  async loadWJC() {
    const j = await quiet(get(WJC_FEED));
    if (Array.isArray(j)) { this.wjc = parseWJC(j, Date.now()); this.ok = Date.now(); }
    return !!j;
  }
  // one game's summary has the current score as well as its leaders
  async loadSummary(g) {
    const j = await quiet(get(`${API}${LEAGUES[g.lg].path}/summary?event=${g.id}`));
    if (!j) return;
    this.ok = Date.now();
    const h = j.header && parseGame({ id: g.id, date: j.header.competitions?.[0]?.date, competitions: j.header.competitions }, g.lg);
    this.leaders[g.id] = { state: h?.state || g.state, by: leaderLines(j) };
    if (!h) return;
    for (const t of this.teams) for (const x of this.sched[t]?.games || []) if (x.id === g.id) {
      for (const s of ["away", "home"]) { x[s].score = h[s].score; x[s].record = h[s].record || x[s].record; }
      x.state = h.state; x.live = h.live; x.status = h.status;
    }
  }
  // Ticker order: live teams first; each team's games with leaders, then its record, then headlines
  items() {
    const out = [], seen = new Set(), said = new Set();
    const isLive = t => (t === "wjc" ? this.wjc : this.sched[t]?.games || []).some(g => g.live);
    for (const t of this.teams.slice().sort((a, b) => isLive(b) - isLive(a))) {
      if (t === "wjc") { if (wjcOn()) out.push(...this.wjc); continue; }
      const s = this.sched[t];
      if (!s) continue;
      const lg = t.split(":")[0], sport = LEAGUES[lg].tag;
      for (const g of s.games) if (!seen.has(g.id)) {
        seen.add(g.id);
        const text = this.leaders[g.id]?.by?.[s.side.abbr];
        out.push({ ...g, note: text ? { who: s.side.abbr, text } : null });
      }
      if (s.record) out.push({ kind: "stat", lg, sport, side: s.side, text: [s.record, s.standing].filter(Boolean).join("  ·  ") });
      for (const h of this.news[t] || []) if (!said.has(h)) { said.add(h); out.push({ kind: "news", lg, sport, side: s.side, text: h }); }
    }
    return out;
  }
  emit() {
    const { sched, news, leaders, logos, wjc, ok } = this, keep = {};
    for (const g of this.games()) if (leaders[g.id]) keep[g.id] = leaders[g.id];
    try { localStorage.setItem("db.feed", JSON.stringify({ sched, news, leaders: keep, logos, wjc, ok })); } catch {}
    this.onUpdate();
  }
}
