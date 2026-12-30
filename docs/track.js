// The day as a race track: today's games are blocks on the road, and the car sits at "now".
// Same idea as screen-src/race-track/track.js, but it fits any width. All sizes are in units of --u.
const HOUR = 3600e3;
const LENGTH = { CFB: 3.5, NFL: 3.5, MLB: 3 };
const el = (cls, style, text) => {
  const d = document.createElement("div");
  d.className = cls;
  for (const k in style) d.style[k] = typeof style[k] === "number" ? `calc(var(--u) * ${style[k].toFixed(2)})` : style[k];
  if (text != null) d.textContent = text;
  return d;
};
const midnight = (t, add = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); return +d; };

export function day(games, now) {
  const all = games.filter(g => g.start && !g.tbd).map(g => ({
    s: g.start, e: g.start + (LENGTH[g.sport] || 2.5) * HOUR, t: `${g.away.abbr} @ ${g.home.abbr}`, live: g.live, done: g.state === "post",
  })).sort((a, b) => a.s - b.s || b.e - a.e);
  for (const x of all) { if (x.live) x.e = Math.max(x.e, now + HOUR / 4); else if (x.done) x.e = Math.min(x.e, Math.max(now, x.s + HOUR)); }
  const on = d => all.filter(x => x.s >= d && x.s < midnight(d, 1));
  let d = midnight(now), ev = on(d), tomorrow = false;
  if (new Date(now).getHours() >= 18 && !ev.some(x => !x.done)) { // evening with nothing left: show tomorrow
    const n = midnight(now, 1), e = on(n);
    if (e.length) { d = n; ev = e; tomorrow = true; }
  }
  let a = 8, b = 20;
  const h = t => (t - d) / HOUR;
  for (const x of ev) { a = Math.min(a, Math.floor(h(x.s))); b = Math.max(b, Math.min(24, Math.ceil(h(x.e)))); }
  return { d, ev, tomorrow, a, b, now };
}

const CAR = ["..kkkk....", "kkwwwwkkk.", "wwwwowwwwk", "kwwwwwwwww", ".kkk..kkk."];
const carSVG = `<svg viewBox="0 0 10 5" shape-rendering="crispEdges">${CAR.flatMap((row, y) => [...row].map((c, x) => c === "." ? "" :
  `<rect x="${x}" y="${y}" width="1.03" height="1.03" class="${c}"/>`)).join("")}</svg>`;

export function drawTrack(box, m, W, opt) {
  const { char, h24 } = opt, x = t => W * Math.max(0, Math.min(1, ((t - m.d) / HOUR - m.a) / (m.b - m.a)));
  const TOP = 19, H = 16, out = [el("road", { top: TOP, height: H, left: 0, right: "0" })];
  // overlapping games share the road in up to 3 lanes
  let group = [], ends = [], groupEnd = -1;
  const flush = () => { const n = Math.min(3, Math.max(1, ...group.map(g => g.lane + 1))); for (const g of group) { g.n = n; g.lane = Math.min(g.lane, 2); } group = []; ends = []; };
  for (const e of m.ev) {
    if (e.s >= groupEnd) { flush(); groupEnd = -1; }
    let l = ends.findIndex(t => t <= e.s);
    if (l < 0) l = ends.length;
    ends[l] = e.e; e.lane = l; groupEnd = Math.max(groupEnd, e.e); group.push(e);
  }
  flush();
  const cls = e => (e.done || (!m.tomorrow && e.e <= m.now) ? " past" : e.live ? " live" : "");
  const below = [];
  for (const row of [0, 1]) {
    let used = 0;
    const list = m.ev.filter(e => (e.lane > 0 ? 1 : 0) === row);
    list.forEach((e, k) => {
      const want = e.t.length * char, next = list[k + 1];
      let l = Math.max(x(e.s), used);
      const lim = next ? Math.max(x(next.s) - 10, l) : W;
      if (!next && lim - l < want) l = Math.max(used, lim - want);
      if (lim - l < want - 2) return; // no room: the block still shows, and the list below has the names
      used = l + want + 10;
      if (row) below.push([l - 6, l + want + 6]);
      out.push(el("lab" + cls(e), { left: l, top: row ? TOP + H + 4 : 0 }, e.t));
    });
  }
  const hours = m.b - m.a, step = hours > 12 ? 4 : hours > 8 && W < 500 ? 3 : 2;
  for (let h = m.a; h < m.b; h += step) {
    const l = (W * (h - m.a)) / hours;
    if (below.some(b => l + 26 > b[0] && l < b[1])) continue;
    out.push(el("hr", { left: l, top: TOP + H + 4 }, h24 ? String(h).padStart(2, "0") : `${((h + 11) % 12) + 1}${h % 24 < 12 ? "A" : "P"}`));
  }
  for (const e of m.ev) {
    const l = x(e.s), h = Math.floor(H / e.n);
    out.push(el("blk" + cls(e), { left: l, width: Math.max(4, x(e.e) - l - 2), top: TOP + e.lane * h, height: e.n > 1 ? h - 1 : H }));
  }
  if (!m.ev.length) out.push(el("lab past", { left: 0, top: 0 }, opt.empty));
  if (m.tomorrow) out.push(el("tom", { right: "0", top: TOP + H + 4 }, "TOMORROW"));
  out.push(el("fin", { right: "0", top: TOP, height: H }));
  if (!m.tomorrow) { const c = el("car", { left: x(m.now), top: TOP - 5 }); c.innerHTML = `<i></i>${carSVG}`; out.push(c); }
  box.replaceChildren(...out);
}
