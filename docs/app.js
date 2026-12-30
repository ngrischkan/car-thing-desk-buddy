import { Buddy, Painter, applyTheme, themeCanvas, sportAct, THEMES } from "./buddy.js";
import { Feed, LEAGUES, TEAMS, TEAM, WJC, wjcOn } from "./espn.js";
import { day, drawTrack } from "./track.js";

const $ = s => document.querySelector(s);
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null && k !== false)); return e; };
const params = new URLSearchParams(location.search), widget = params.has("widget"), native = !!globalThis.DESK_BUDDY_APP;
const stage = $("#stage"), standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// ---- settings ----
const DEFAULTS = { teams: [], theme: "original", name: "BUDDY", h24: false, night: true, awake: true };
const goodTeam = t => (t === WJC.key ? wjcOn() : Object.hasOwn(TEAM, t));
function clean(c) {
  const o = { ...DEFAULTS, ...c };
  o.teams = [...new Set(Array.isArray(o.teams) ? o.teams : [])].filter(goodTeam).slice(0, 20);
  if (!Object.hasOwn(THEMES, o.theme)) o.theme = "original";
  o.name = String(o.name || "").toUpperCase().slice(0, 8).trim() || "BUDDY";
  return o;
}
function saved() { try { return clean(JSON.parse(localStorage.getItem("db.config")) || {}); } catch { return clean({}); } }
// A setup link looks like #teams=nba.5,nfl.5&theme=michigan
function fromLink() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has("teams")) return null;
  const c = { teams: p.get("teams").split(",").map(t => t.replace(".", ":")) };
  if (p.has("theme")) c.theme = p.get("theme");
  if (p.has("name")) c.name = p.get("name");
  if (p.has("h24")) c.h24 = p.get("h24") === "1";
  return clean({ ...cfg, ...c });
}
const linkFor = c => {
  const p = [`teams=${c.teams.map(t => t.replace(":", ".")).join(",")}`];
  if (c.theme !== "original") p.push(`theme=${c.theme}`);
  if (c.name !== "BUDDY") p.push(`name=${encodeURIComponent(c.name)}`);
  if (c.h24) p.push("h24=1");
  return `${native ? "https://ngrischkan.github.io/car-thing-desk-buddy/" : location.origin + location.pathname}#${p.join("&")}`;
};
const tellApp = m => globalThis.webkit?.messageHandlers?.desk?.postMessage(m);
let cfg = saved();
function save(change) {
  cfg = clean({ ...cfg, ...change });
  try { localStorage.setItem("db.config", JSON.stringify(cfg)); } catch {}
  tellApp({ changed: true });
  apply();
}
function apply() {
  applyTheme(cfg.theme);
  $('meta[name="theme-color"]').content = THEMES[cfg.theme].p.bg;
  $("#name").textContent = cfg.name;
  if (cfg.teams.join() !== feed.teams.join()) feed.setTeams(cfg.teams);
  awake();
  layout();
  if ($("#settings").open) drawSettings();
}

// ---- time ----
const clock = t => { const d = new Date(t), H = d.getHours(); return `${cfg.h24 ? String(H).padStart(2, "0") : ((H + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")}`; };
const time = t => clock(t) + (cfg.h24 ? "" : new Date(t).getHours() < 12 ? "AM" : "PM");
const daysAway = t => Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
const MON = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" "), DAY = "SUN MON TUE WED THU FRI SAT".split(" ");
function dayName(t) { const n = daysAway(t), d = new Date(t); return n === 0 ? "" : n > 0 && n < 7 ? DAY[d.getDay()] : `${MON[d.getMonth()]} ${d.getDate()}`; }
const when = (g, sep = " · ") => [dayName(g.start) || (g.tbd ? "TODAY" : ""), g.tbd ? "TBD" : time(g.start)].filter(Boolean).join(sep);
const stale = () => Date.now() - feed.ok > 3 * 60e3;
const statusOf = g => (g.state === "pre" ? when(g) : g.status);

// ---- layout: "wide" is the Car Thing's own 800x480 screen made fluid, "tall" is for a phone, "mini" is the widget ----
let L = { mode: "wide", W: 800, H: 480 };
function layout() {
  const w = stage.clientWidth, hh = stage.clientHeight;
  if (!w || !hh) return;
  const mode = widget || (w < 560 && hh < 280) ? "mini" : w / hh < 1.05 ? "tall" : "wide";
  const u = mode === "mini" ? Math.min(w / 360, hh / 170) : mode === "tall" ? Math.min(w / 400, hh / 600) : Math.min(w / 800, hh / 480);
  const W = w / u, H = hh / u;
  const tick = { wide: 120, tall: 96, mini: 66 }[mode], top = { wide: 130, tall: 242, mini: 0 }[mode];
  let s = mode === "mini" ? Math.min(1.75, (H - tick) / 57) : Math.max(1.5, Math.min((H - tick - top) / 57, W / 164, mode === "tall" ? 3.2 : 9));
  const room = H - tick - top - 57 * s, board = mode === "tall" ? room : mode === "wide" && room > 130 ? room : 0;
  L = { mode, u, W, H, s, tick, rows: Math.max(0, Math.floor((board - 6) / 42)) };
  L.board = board - 6;
  stage.dataset.mode = mode;
  stage.style.setProperty("--u", `${u}px`);
  const cv = $("#scene"), x = mode === "mini" ? W - 186 * s : (W - 200 * s) / 2;
  Object.assign(cv.style, { width: `${200 * s * u}px`, height: `${120 * s * u}px`, left: `${x * u}px`, top: `${(H - tick - 97 * s) * u}px` });
  const g = $("#ground").style;
  g.height = `${2 * s * u}px`; g.bottom = `${tick * u}px`; g.setProperty("--g", `${6 * s * u}px`); g.backgroundPositionX = `${x * u}px`;
  draw(true);
}
new ResizeObserver(layout).observe(stage);

// ---- clock, next game, track, list ----
const DIG = { 0: "01110100011001110101110011000101110", 1: "00100011000010000100001000010001110", 2: "01110100010000100010001000100011111", 3: "11111000100010000010000011000101110", 4: "00010001100101010010111110001000010", 5: "11111100001111000001000011000101110", 6: "00110010001000011110100011000101110", 7: "11111000010001000100010000100001000", 8: "01110100011000101110100011000101110", 9: "01110100011000101111000010001001100" };
let clockShown = "";
function drawClock(t) {
  if (t === clockShown) return;
  clockShown = t;
  let x = 0, d = "";
  const dot = (a, b) => (d += `M${a} ${b}h1v1h-1z`);
  for (const c of t) {
    if (c === ":") { dot(x, 2); dot(x, 4); x += 2; continue; }
    [...DIG[c]].forEach((b, i) => b === "1" && dot(x + (i % 5), Math.floor(i / 5)));
    x += 6;
  }
  $("#clock").innerHTML = `<svg viewBox="0 0 ${x - 1} 7" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
  $("#clock svg").style.setProperty("--w", x - 1);
  $("#clock").setAttribute("aria-label", t);
}
// the World Juniors are on the ticker and in the list, but they are not "your" games
const mine = () => feed.games().filter(g => !g.event);
function drawNext(now) {
  const games = mine(), live = games.find(g => g.live && !stale());
  const g = live || games.filter(g => g.state === "pre" && g.start > now && !g.tbd).sort((a, b) => a.start - b.start)[0];
  const p = $("#next");
  p.classList.toggle("now", !!live);
  if (!g) return p.replaceChildren(...(cfg.teams.length ? [] : [h("span", "", "NO TEAMS YET")]));
  const min = Math.ceil((g.start - now) / 60e3), n = daysAway(g.start);
  const w = live ? "NOW" : min < 60 ? `IN ${min} MIN` : n === 0 ? `IN ${Math.floor(min / 60)}H ${min % 60}M` : `${n === 1 ? "TMRW" : dayName(g.start)} ${time(g.start)}`;
  p.replaceChildren(h("b", "", w), h("span", "", `${g.away.abbr} @ ${g.home.abbr}`));
}
const wins = g => { const a = parseFloat(g.away.score), b = parseFloat(g.home.score); return g.state === "post" ? [a > b, b > a] : [false, false]; };
function drawBoard(now) {
  const box = $("#board");
  box.hidden = !L.rows;
  if (!L.rows) return;
  if (!cfg.teams.length) { const b = h("button", "pick", "Pick your teams"); b.onclick = openSettings; return box.replaceChildren(h("li", "none", b)); }
  const order = g => (g.live ? 0 : g.state === "pre" && daysAway(g.start) <= 0 ? 1 : g.state === "post" ? 2 : 3);
  const list = [...new Map(feed.games().map(g => [g.id, g])).values()].sort((a, b) => order(a) - order(b) || a.start - b.start);
  if (!list.length) return box.replaceChildren(h("li", "none", feed.failed ? "Can't reach the score feed. Trying again every minute." : feed.busy || !feed.ok ? "Getting scores" : "No games in the next 10 days for your teams."));
  box.style.setProperty("--row", Math.min(58, L.board / Math.min(list.length, L.rows)).toFixed(1));
  box.replaceChildren(...list.slice(0, L.rows).map(g => {
    const [aw, hw] = wins(g), t = (s, w) => h("span", "t" + (w ? " win" : ""), s.rank ? h("i", "", s.rank) : null, h("span", "n", s.name), s.score !== "" ? h("b", "", s.score) : null);
    return h("li", g.live ? "live" : "", h("span", "lg", g.sport.split(" ")[0]), h("span", "ts", t(g.away, aw), t(g.home, hw)), h("span", "st", g.live && stale() ? "LAST SEEN" : statusOf(g)));
  }));
}

// ---- ticker, one page at a time like ESPN's BottomLine ----
let pages = [], at = 0, shown = "", timer = 0;
const idOf = p => p && (p.kind === "game" ? p.id : p.kind + p.sport + p.text);
const color = c => (/^[0-9a-f]{6}$/i.test(c || "") ? `#${c}` : null);
const bar = () => h("span", "bar");
function page(p) {
  if (!p) {
    const msg = !cfg.teams.length ? "Pick your teams to start the ticker" : feed.failed ? "Can't reach the score feed" : feed.busy || !feed.ok ? "Getting scores" : "No games or news right now";
    return { league: cfg.name, tag: "SPORTS", body: [h("div", "l1 idle", h("span", "tx", msg))] };
  }
  const logo = feed.logos[p.lg];
  if (p.kind === "news") return { logo, league: p.sport, tag: "NEWS", body: [h("div", "news", h("span", "who", p.side.abbr), h("span", "hl", p.text))] };
  const more = (who, text) => h("div", "l2", who ? h("b", "", who) : null, who ? h("i", "", "›") : null, h("span", "tx", text));
  if (p.kind === "stat") return { logo, league: p.sport, tag: "RECORD", body: [h("div", "l1", h("span", "nm", p.side.name), bar(), h("span", "st", "Season")), more(p.side.abbr, p.text)] };
  const [aw, hw] = wins(p), old = p.live && stale();
  const t = (s, w) => h("span", "team" + (w ? " win" : ""), s.rank ? h("span", "rk", s.rank) : null, h("span", "nm full", s.name), h("span", "nm ab", s.abbr), s.score !== "" ? h("span", "sc", s.score) : null);
  const rec = [p.away, p.home].filter(s => s.record).map(s => `${s.abbr} (${s.record})`).join("   vs   ");
  return {
    logo, league: p.sport, tag: p.live ? (old ? "LAST SEEN" : "LIVE") : p.state === "post" ? "FINAL" : "NEXT",
    body: [h("div", "l1" + (p.live ? " live" : ""), t(p.away, aw), bar(), t(p.home, hw), bar(), p.live && !old ? h("span", "dot") : null, h("span", "st", statusOf(p))),
      p.note ? more(p.note.who, p.note.text) : rec ? more(null, rec) : null].filter(Boolean),
  };
}
function drawTicker(turn) {
  const p = pages[at], v = page(p), box = $("#ticker"), secs = p?.kind === "news" ? 11 : 8;
  const promo = L.mode === "wide" && p && p.kind !== "news" ? pages.find(g => g.kind === "game" && g.state === "pre" && g.sport === p.sport && g !== p) : null;
  const sig = JSON.stringify([L.mode, L.W, v.league, v.logo, v.tag, v.body.map(b => b.outerHTML), promo?.id, cfg.h24]);
  if (turn || sig !== shown) {
    shown = sig;
    box.classList.toggle("still", !turn);
    const img = v.logo ? h("img") : null;
    if (img) { img.src = v.logo; img.alt = ""; img.onerror = () => { img.remove(); lg.classList.remove("has"); }; }
    const lg = box.querySelector(".league");
    lg.classList.toggle("has", !!img);
    lg.classList.toggle("long", v.league.length > 5);
    lg.replaceChildren(...[img, h("div", "lg", v.league), h("div", "tag" + (v.tag === "LIVE" ? " live" : ""), v.tag)].filter(Boolean));
    box.classList.toggle("promoted", !!promo);
    const pr = box.querySelector(".promo");
    pr.hidden = !promo;
    if (promo) {
      pr.style.setProperty("--pc", color(promo.home.color) || color(promo.away.color) || "#7a0f1c");
      pr.replaceChildren(h("div", "pm", h("span", "", promo.away.name), h("i", "", "at"), h("span", "", promo.home.name)), h("div", "pt", when(promo)));
    }
    const main = box.querySelector(".main"), l1 = v.body[0];
    main.replaceChildren(...v.body);
    // full names if they fit, otherwise abbreviations
    l1.classList.toggle("short", !!l1.querySelector(".team") && [l1, l1.querySelector(".st")].some(e => e.scrollWidth > e.clientWidth + 1));
    const bar = box.querySelector(".prog");
    if (turn) { bar.style.animation = "none"; bar.offsetWidth; bar.style.animation = pages.length > 1 ? `prog ${secs}s linear both` : "none"; }
  }
  buddy.sport = p?.sport || null;
  // the widget only has room for the right half of the room, so he stays there
  buddy.forceAct = L.mode === "mini" ? sportAct(p?.sport) || "wave" : null;
  if (turn) { clearTimeout(timer); timer = setTimeout(() => step(1), secs * 1e3); }
}
function step(n) { at = pages.length ? (at + n + pages.length) % pages.length : 0; drawTicker(true); }
$("#ticker").onclick = () => (pages.length ? step(1) : openSettings());

// ---- the driver ----
const buddy = new Buddy(), ctx = $("#scene").getContext("2d");
themeCanvas(ctx);
const paint = new Painter(ctx), PLAY = ["music", "read", "code", "think", "study", "chat"];
let play = null, playEnd = 0;
$("#scene").onclick = () => { play = PLAY[(PLAY.indexOf(play) + 1) % PLAY.length]; playEnd = Date.now() + 30e3; mood(); };
function mood() {
  const now = Date.now(), hour = new Date().getHours();
  if (now > playEnd) { play = null; }
  const m = play || params.get("mood") || (cfg.night && hour < 6 && !feed.games().some(g => g.live) ? "sleep" : "desk");
  buddy.audio = { playing: m === "music", volume: 70 };
  buddy.setMode(m);
}
let last = -1;
function frame(ms) {
  requestAnimationFrame(frame);
  const f = Math.floor((ms / 1e3) * (calm.matches ? 1 : 15));
  if (f === last) return;
  last = f;
  buddy.frame(paint, ms / 1e3);
}

// ---- drawing it all ----
const feed = new Feed(() => {
  const cur = idOf(pages[at]), had = pages.length;
  pages = feed.items();
  const i = pages.findIndex(p => idOf(p) === cur);
  at = i >= 0 ? i : pages.length ? at % pages.length : 0;
  draw(true);
  if (i < 0 || (had < 2 && pages.length > 1)) drawTicker(true);
});
let minute = "";
function draw(force) {
  const now = Date.now(), c = clock(now);
  if (!force && c === minute) return;
  minute = c;
  drawClock(c);
  drawNext(now);
  if (L.mode !== "mini") drawTrack($("#track"), day(mine(), now), L.W - (L.mode === "tall" ? 32 : 48), { char: L.mode === "tall" ? 8.6 : 10, h24: cfg.h24, empty: "OPEN TRACK TODAY" });
  drawBoard(now);
  drawTicker(false);
}
setInterval(() => { mood(); draw(false); }, 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { draw(true); awake(); } });

// ---- keep the screen on ----
let lock = null;
async function awake() {
  const want = cfg.awake && cfg.teams.length && !widget && !native && !document.hidden;
  if (!want) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
}
addEventListener("pointerdown", () => { wakeButtons(); awake(); });

// ---- buttons ----
let hide = 0;
function wakeButtons() { stage.classList.add("touched"); clearTimeout(hide); hide = setTimeout(() => stage.classList.remove("touched"), 6000); }
addEventListener("pointermove", wakeButtons);
$("#open").onclick = openSettings;
const root = document.documentElement;
if (root.requestFullscreen && !standalone && !native) $("#full").hidden = false;
$("#full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {});
addEventListener("keydown", e => {
  if ($("#settings").open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowRight") step(1);
  else if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "s" || e.key === ",") openSettings();
});
function toast(text, actions = []) {
  const t = $("#toast");
  t.replaceChildren(h("span", "", text), ...actions.map(([label, fn]) => { const b = h("button", "", label); b.onclick = () => { t.hidden = true; fn(); }; return b; }));
  t.hidden = false;
  clearTimeout(toast.t);
  if (!actions.length) toast.t = setTimeout(() => (t.hidden = true), 3500);
}

// ---- settings panel ----
let tab = "nfl";
const label = t => (t === WJC.key ? { name: WJC.name, tag: "WJC" } : { name: TEAM[t].name, tag: LEAGUES[TEAM[t].lg].tag });
function openSettings() { if (widget) return native ? null : open(location.pathname, "_blank"); if (!$("#settings").open) { $("#settings").showModal(); drawSettings(); $(".set-body").scrollTop = 0; } }
const toggle = t => save({ teams: cfg.teams.includes(t) ? cfg.teams.filter(x => x !== t) : [...cfg.teams, t] });
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function drawSettings() {
  $("#set-title").textContent = cfg.teams.length ? "Your teams" : "Pick your teams";
  $("#mine").replaceChildren(...cfg.teams.map(t => {
    const { name, tag } = label(t), b = h("button", "", h("small", "", tag), name, h("span", "x", "×"));
    b.type = "button"; b.setAttribute("aria-label", `Remove ${name}, ${tag}`); b.onclick = () => toggle(t);
    return h("li", "", b);
  }));
  $("#leagues").replaceChildren(...Object.entries(LEAGUES).map(([k, v]) => { const b = h("button", "", v.name); b.type = "button"; b.setAttribute("aria-pressed", k === tab); b.onclick = () => { tab = k; $("#search").value = ""; drawSettings(); }; return b; }));
  drawResults();
  $("#themes").replaceChildren(...Object.entries(THEMES).map(([k, v]) => {
    const b = h("button", "", h("i"), h("span", "", v.name.split(" (")[0]));
    b.type = "button"; b.setAttribute("aria-pressed", k === cfg.theme);
    b.style.cssText = `--b:${v.p.bg};--a:${v.p.accent};--t:${v.p.white}`;
    b.onclick = () => save({ theme: k });
    return b;
  }));
  if (document.activeElement !== $("#set-name")) $("#set-name").value = cfg.name;
  $("#set-h24").checked = cfg.h24; $("#set-night").checked = cfg.night; $("#set-awake").checked = cfg.awake;
  $("#awake-row").hidden = !navigator.wakeLock || native;
}
function drawResults() {
  const words = plain($("#search").value).split(/\s+/).filter(Boolean);
  let list = words.length ? TEAMS.filter(t => { const s = plain(`${t.name} ${t.abbr} ${LEAGUES[t.lg].tag} ${LEAGUES[t.lg].name}`); return words.every(w => s.includes(w)); }) : TEAMS.filter(t => t.lg === tab);
  // "michigan" should find Michigan before Michigan State, and "cavaliers" Cleveland before Virginia
  if (words.length) list.sort((a, b) => !plain(a.name).startsWith(words[0]) - !plain(b.name).startsWith(words[0]) || !!LEAGUES[a.lg].college - !!LEAGUES[b.lg].college || a.name.length - b.name.length);
  $("#leagues").classList.toggle("off", !!words.length);
  if (wjcOn() && (words.length ? words.every(w => "world juniors hockey wjc".includes(w)) : tab === "nhl" || tab === "ncaah")) list = [{ key: WJC.key, name: "World Juniors (until Jan 5)", lg: null }, ...list];
  const rows = list.slice(0, 400).map(t => {
    const b = h("button", "", h("span", "", t.name), words.length && t.lg ? h("small", "", LEAGUES[t.lg].tag) : null);
    b.type = "button"; b.setAttribute("aria-pressed", cfg.teams.includes(t.key)); b.onclick = () => toggle(t.key);
    return h("li", "", b);
  });
  const y = $("#results").scrollTop;
  $("#results").replaceChildren(...(rows.length ? rows : [h("li", "none", "No team by that name in the leagues above.")]));
  $("#results").scrollTop = y;
}
$("#search").oninput = () => { drawResults(); $("#results").scrollTop = 0; };
$("#search").onkeydown = e => { if (e.key === "Enter") e.preventDefault(); };
$("#set-name").onchange = e => save({ name: e.target.value });
$("#set-name").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } };
for (const k of ["h24", "night", "awake"]) $(`#set-${k}`).onchange = e => save({ [k]: e.target.checked });
$("#settings").onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
$("#share").onclick = async () => {
  const url = linkFor(cfg);
  try { if (native) tellApp({ copy: url }); else await navigator.clipboard.writeText(url); toast("Link copied. Open it on another screen."); }
  catch { prompt("Copy this link:", url); }
};

// ---- installing ----
let ask = null;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const mac = /Macintosh/.test(navigator.userAgent) && !ios, chrome = /Chrome|Edg\//.test(navigator.userAgent);
$("#install-how").textContent = native || standalone ? "To set up another phone, tablet or computer, copy a link and open it there."
  : ios ? "To install: tap Share, then Add to Home Screen. It opens full screen and keeps your teams."
  : mac && !chrome ? "To install: in Safari, choose File, then Add to Dock."
  : "To install: use the install button in your browser's address bar or menu. It opens in its own window.";
addEventListener("beforeinstallprompt", e => { e.preventDefault(); ask = e; $("#install").hidden = false; });
$("#install").onclick = async () => { if (!ask) return; ask.prompt(); await ask.userChoice; ask = null; $("#install").hidden = true; };
addEventListener("appinstalled", () => ($("#install").hidden = true));
if (isSecureContext && location.protocol.startsWith("http") && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
// the widget follows changes made in the main window
addEventListener("storage", e => { if (e.key === "db.config") { cfg = saved(); apply(); } });

// ---- go ----
const link = fromLink();
function useLink() {
  if (!link || !link.teams.length) return;
  if (widget) { cfg = link; return; }
  if (!cfg.teams.length) save(link);
  else if (JSON.stringify(link) !== JSON.stringify(cfg)) toast(`This link has its own setup (${link.teams.length} team${link.teams.length > 1 ? "s" : ""}).`, [["Use it", () => save(link)], ["Keep mine", () => {}]]);
  history.replaceState(null, "", location.pathname + location.search);
}
useLink();
apply();
feed.start();
mood();
drawTicker(true);
requestAnimationFrame(frame);
wakeButtons();
if (!cfg.teams.length && !widget) openSettings();
