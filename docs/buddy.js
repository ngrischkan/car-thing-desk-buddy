// The pixel driver and everything he does. Lifted out of screen-src/base (the original source is lost), so the short names
// are the minifier's. `Buddy` runs the scene, `Painter` draws on a 200x120 canvas, `applyTheme` sets the page colours.
const K = (o, k, v) => {
  o[k] = v;
};
const yu = 200,
  Jc = 120,
  U = {
    bg: "#0b0b0c",
    desk: "#26262a",
    white: "#f2efe6",
    shade: "#b8b3a6",
    orange: "#ff6a13",
    orangeDim: "#7a3410",
    gray: "#55555c",
    paper: "#ece6d4",
  };
class Ip {
  constructor(t) {
    K(this, "ctx");
    this.ctx = t;
  }
  clear(t = U.bg) {
    ((this.ctx.fillStyle = t), this.ctx.fillRect(0, 0, yu, Jc));
  }
  px(t, n, r) {
    ((this.ctx.fillStyle = r), this.ctx.fillRect(Math.round(t), Math.round(n), 1, 1));
  }
  rect(t, n, r, l, o) {
    r <= 0 || l <= 0 || ((this.ctx.fillStyle = o), this.ctx.fillRect(Math.round(t), Math.round(n), Math.round(r), Math.round(l)));
  }
  ellipse(t, n, r, l, o) {
    ((this.ctx.fillStyle = o), (t = Math.round(t)), (n = Math.round(n)));
    for (let i = -l; i <= l; i++) {
      const u = 1 - ((i + (i < 0 ? 0.5 : -0.5)) / (l + 0.5)) ** 2;
      if (u <= 0) continue;
      const s = Math.round(r * Math.sqrt(u));
      this.ctx.fillRect(t - s, n + i, 2 * s + 1, 1);
    }
  }
  arc(t, n, r, l, o, i, u, s = 1) {
    for (let a = 0; a < s; a++) {
      const p = Math.ceil((r + l + a) * 4);
      for (let h = 0; h <= p; h++) {
        const m = o + ((i - o) * h) / p;
        this.px(t + Math.cos(m) * (r + a), n + Math.sin(m) * (l + a), u);
      }
    }
  }
  line(t, n, r, l, o) {
    ((t = Math.round(t)), (n = Math.round(n)), (r = Math.round(r)), (l = Math.round(l)));
    const i = Math.abs(r - t),
      u = t < r ? 1 : -1,
      s = -Math.abs(l - n),
      a = n < l ? 1 : -1;
    let p = i + s;
    for (; this.px(t, n, o), !(t === r && n === l);) {
      const h = 2 * p;
      (h >= s && ((p += s), (t += u)), h <= i && ((p += i), (n += a)));
    }
  }
  thick(t, n, r, l, o) {
    (this.line(t, n, r, l, o), this.line(t + 1, n, r + 1, l, o));
  }
  sprite(t, n, r, l) {
    ((n = Math.round(n)), (r = Math.round(r)));
    for (let o = 0; o < t.length; o++) {
      const i = t[o];
      for (let u = 0; u < i.length; u++) {
        const s = i[u];
        if (s === "." || s === " ") continue;
        const a = typeof l == "string" ? l : l[s];
        a && this.px(n + u, r + o, a);
      }
    }
  }
  bubble(t, n, r, l, o) {
    (this.rect(t + 1, n, r - 2, l, o), this.rect(t, n + 1, r, l - 2, o));
  }
}
const zl = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "###", "#.#", "#.#"],
  N: ["##.", "#.#", "#.#", "#.#", "#.#"],
  O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", "##.", ".##"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#.#", "#.#", "###", "###", "#.#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  0: ["###", "#.#", "#.#", "#.#", "###"],
  1: [".#.", "##.", ".#.", ".#.", "###"],
  2: ["##.", "..#", ".#.", "#..", "###"],
  3: ["##.", "..#", ".#.", "..#", "##."],
  4: ["#.#", "#.#", "###", "..#", "..#"],
  5: ["###", "#..", "##.", "..#", "##."],
  6: [".##", "#..", "###", "#.#", "###"],
  7: ["###", "..#", ".#.", ".#.", ".#."],
  8: ["###", "#.#", "###", "#.#", "###"],
  9: ["###", "#.#", "###", "..#", "##."],
  "!": ["#", "#", "#", ".", "#"],
  "?": ["##.", "..#", ".#.", "...", ".#."],
  ".": [".", ".", ".", ".", "#"],
  "-": ["...", "...", "###", "...", "..."],
  ":": [".", "#", ".", "#", "."],
  "%": ["#.#", "..#", ".#.", "#..", "#.#"],
  "+": ["...", ".#.", "###", ".#.", "..."],
  "'": ["#", "#", ".", ".", "."],
  " ": ["..", "..", "..", "..", ".."],
};
function Fp(e) {
  let t = 0;
  for (const n of e.toUpperCase()) t += (zl[n] ?? zl[" "])[0].length + 1;
  return Math.max(0, t - 1);
}
function ll(e, t, n, r, l) {
  let o = Math.round(n);
  for (const i of t.toUpperCase()) {
    const u = zl[i] ?? zl[" "];
    (e.sprite(u, o, r, l), (o += u[0].length + 1));
  }
}
const Ce = {
    note1: ["..#..", "..##.", "..#.#", "..#..", ".##..", "###..", ".#..."],
    note2: [".#####", ".#...#", ".#...#", ".#...#", "##..##", "##..##"],
    integral: ["..##", ".#..", ".#..", ".#..", ".#..", ".#..", "##.."],
    sigma: ["#####", ".#...", "..#..", ".#...", "#####"],
    pi: ["#####", ".#.#.", ".#.#.", ".#.#.", "#..#."],
    sqrt: ["...###", "...#..", "#..#..", ".#.#..", "..#..."],
    x2: ["....###", "......#", "....###", "#.#.#..", ".#..###", "#.#...."],
    inf: [".##.##.", "#..#..#", ".##.##."],
    braceL: ["..#", ".#.", ".#.", "#..", ".#.", ".#.", "..#"],
    braceR: ["#..", ".#.", ".#.", "..#", ".#.", ".#.", "#.."],
    lt: ["..#", ".#.", "#..", ".#.", "..#"],
    gt: ["#..", ".#.", "..#", ".#.", "#.."],
    slash: ["..#", "..#", ".#.", "#..", "#.."],
    zero: ["###", "#.#", "#.#", "#.#", "###"],
    one: [".#.", "##.", ".#.", ".#.", "###"],
    zBig: ["#####", "...#.", "..#..", ".#...", "#####"],
    zSmall: ["###", ".#.", "###"],
    check: ["....#", "...#.", "#.#..", ".#..."],
    heart: [".#.#.", "#####", "#####", ".###.", "..#.."],
    excl: ["#", "#", "#", ".", "#"],
    ques: ["###", "..#", ".##", "...", ".#."],
    sparkA: ["..#..", "..#..", "#####", "..#..", "..#.."],
    sparkB: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
    sparkC: [".....", "..#..", ".###.", "..#..", "....."],
    sparkBig: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
  },
  Ve = (e) => {
    const t = Math.sin(e * 127.1 + 311.7) * 43758.5453;
    return t - Math.floor(t);
  };
function Un(e, t, n) {
  const [r, l] = n.colors ?? [U.orange, U.orangeDim],
    o = n.seed ?? 0;
  for (let i = 0; i < n.n; i++) {
    const u = t + (i * n.period) / n.n + o,
      s = Math.floor(u / n.period),
      a = (u % n.period) / n.period,
      p = Ve(i * 97 + s * 13 + o),
      m = Ve(i * 31 + s * 7 + o + 5) > 0.5 ? 1 : -1,
      v =
        n.x0 +
        Math.floor(p * n.spread) +
        Math.round((n.drift ?? 0) * a * m) +
        (n.wobble ? Math.round(Math.sin(a * 9 + i) * 1.5) : 0),
      y = n.y0 - Math.floor(a * n.rise),
      w = Ce[n.glyphs[(i + s) % n.glyphs.length]];
    a < 0.06 || e.sprite(w, v, y, a > 0.72 ? l : r);
  }
}
const vi = {
    original: {
      name: "Original (black + orange)",
      p: {
        bg: "#0b0b0c",
        shadow: "#141416",
        ground: "#26262a",
        mid1: "#2a2a30",
        mid2: "#3a3a40",
        dark: "#1b1b1f",
        grey: "#5d5a53",
        lightgrey: "#9a9aa2",
        white: "#f2efe6",
        accent: "#ff6a13",
        accentDark: "#c24a0a",
        accentDeep: "#7a3410",
        accentLight: "#ff9a55",
        accentPale: "#ffd2b0",
        panel: "#141416",
        accent2: "#ff6a13",
        text2: "#9a9aa2",
        dim: "#5d5a53",
        sep: "#26262a",
      },
    },
    midnight: {
      name: "Midnight Pink",
      p: {
        bg: "#0c0c12",
        shadow: "#060609",
        ground: "#1b1b26",
        mid1: "#22222e",
        mid2: "#33334a",
        dark: "#0b1a2e",
        grey: "#4b4b66",
        lightgrey: "#9a9ab8",
        white: "#fcffff",
        accent: "#d83995",
        accentDark: "#a8256f",
        accentDeep: "#5c1640",
        accentLight: "#f07ab8",
        accentPale: "#ffd6ec",
        panel: "#14141e",
        accent2: "#0593c6",
        text2: "#b9b9d0",
        dim: "#5a5a78",
        sep: "#2a2a3c",
      },
    },
    electric: {
      name: "Electric Blue",
      p: {
        bg: "#05070d",
        shadow: "#020306",
        ground: "#0d1624",
        mid1: "#121d2e",
        mid2: "#1e3350",
        dark: "#0b2540",
        grey: "#2f4d6e",
        lightgrey: "#8fb4d6",
        white: "#fcffff",
        accent: "#0593c6",
        accentDark: "#04709a",
        accentDeep: "#033d55",
        accentLight: "#4fc0ea",
        accentPale: "#c9efff",
        panel: "#0a111d",
        accent2: "#d83995",
        text2: "#a9c4dd",
        dim: "#46627f",
        sep: "#16263a",
      },
    },
    michigan: {
      name: "Michigan",
      p: {
        bg: "#04162b",
        shadow: "#020c18",
        ground: "#0e2c50",
        mid1: "#143456",
        mid2: "#1f4670",
        dark: "#00274c",
        grey: "#3a5d86",
        lightgrey: "#a9bdd8",
        white: "#f2efe6",
        accent: "#ffcb05",
        accentDark: "#d4a600",
        accentDeep: "#5c4a00",
        accentLight: "#ffdd55",
        accentPale: "#fff1a6",
        panel: "#00274c",
        accent2: "#ffcb05",
        text2: "#a9bdd8",
        dim: "#56739a",
        sep: "#1f4670",
      },
    },
    sunset: {
      name: "Sunset",
      p: {
        bg: "#140d22",
        shadow: "#0a0612",
        ground: "#24173a",
        mid1: "#2c1d45",
        mid2: "#43305f",
        dark: "#1a1030",
        grey: "#5d4a7a",
        lightgrey: "#c0a9d8",
        white: "#fff6f0",
        accent: "#ff6f61",
        accentDark: "#d94a3d",
        accentDeep: "#6e2220",
        accentLight: "#ffa38a",
        accentPale: "#ffe0d6",
        panel: "#1d1230",
        accent2: "#d83995",
        text2: "#cbb8e0",
        dim: "#6e5a8c",
        sep: "#33244f",
      },
    },
    mono: {
      name: "Graphite + Pink",
      p: {
        bg: "#151517",
        shadow: "#0b0b0c",
        ground: "#26262a",
        mid1: "#2a2a30",
        mid2: "#3a3a42",
        dark: "#1b1b1f",
        grey: "#55555c",
        lightgrey: "#a2a2aa",
        white: "#fcffff",
        accent: "#ff4fa3",
        accentDark: "#c9307c",
        accentDeep: "#5c1640",
        accentLight: "#ff8cc4",
        accentPale: "#ffd6ec",
        panel: "#1e1e22",
        accent2: "#ff4fa3",
        text2: "#b4b4bc",
        dim: "#5d5d66",
        sep: "#2e2e34",
      },
    },
    racing: {
      name: "Racing Green",
      p: {
        bg: "#0b1a14",
        shadow: "#06100c",
        ground: "#143024",
        mid1: "#183a2b",
        mid2: "#245240",
        dark: "#0a2418",
        grey: "#3d6b56",
        lightgrey: "#a8c9b8",
        white: "#f4efe0",
        accent: "#e8b84a",
        accentDark: "#b88d2c",
        accentDeep: "#5a4314",
        accentLight: "#f2d27e",
        accentPale: "#fbecc4",
        panel: "#0f241b",
        accent2: "#e8b84a",
        text2: "#b8d4c6",
        dim: "#4f7a66",
        sep: "#1d3d2f",
      },
    },
  },
  qc = "original";
function bc(e) {
  const t = [
      [["#0b0b0c"], e.bg],
      [["#141416"], e.shadow],
      [["#26262a", "#26262c"], e.ground],
      [["#1d1d22", "#2a2a30", "#2c2c33", "#2e2e33"], e.mid1],
      [["#3a3a40", "#3a3a42", "#55555c"], e.mid2],
      [["#1b1b1f", "#3f3f48", "#141414", "#4a4a55", "#16181e"], e.dark],
      [["#4a4a52", "#5d5a53", "#5b6573"], e.grey],
      [["#6b6b75", "#8a8a94", "#9a9aa2"], e.lightgrey],
      [["#f2efe6"], e.white],
      [["#ff6a13"], e.accent],
      [["#c24a0a", "#b84a0c"], e.accentDark],
      [["#7a3410", "#5c2608"], e.accentDeep],
      [["#ff9a55", "#ff9a62", "#ff8a3d", "#ff7f33"], e.accentLight],
      [["#ffd2b0"], e.accentPale],
    ],
    n = {};
  for (const [r, l] of t) for (const o of r) n[o] = l;
  return n;
}
let ef = bc(vi[qc].p);
function Ap(e) {
  const t = vi[e] || vi[qc];
  ((ef = bc(t.p)), t.p.accent);
  const n = {
    "--bg": t.p.bg,
    "--panel": t.p.panel,
    "--accent": t.p.accent,
    "--accent2": t.p.accent2,
    "--accent-light": t.p.accentLight,
    "--text": t.p.white,
    "--text2": t.p.text2,
    "--dim": t.p.dim,
    "--sep": t.p.sep,
  };
  for (const r in n) document.documentElement.style.setProperty(r, n[r]);
}
const Up = (e) => (typeof e == "string" ? (ef[e.toLowerCase()] ?? e) : e);
function $p(e) {
  const t = Object.getPrototypeOf(e);
  for (const n of ["fillStyle", "strokeStyle"]) {
    const r = Object.getOwnPropertyDescriptor(t, n);
    !r ||
      !r.set ||
      !r.get ||
      Object.defineProperty(e, n, {
        configurable: !0,
        get() {
          return r.get.call(this);
        },
        set(l) {
          r.set.call(this, Up(l));
        },
      });
  }
}
const C = {
    suit: "#ff6a13",
    suitDark: "#c24a0a",
    white: "#f2efe6",
    shade: "#c9c3b5",
    helmetTop: "#ff6a13",
    visor: "#16181e",
    visorHi: "#5b6573",
    eye: "#eafcff",
    glove: "#4a4a55",
    boot: "#3f3f48",
    sole: "#8a8a94",
    belt: "#1b1b1f",
  },
  Bp = (e, t) => ({ x: e, y: t, dir: 1, legs: "stand", step: 0, bob: 0, eyes: "open", lookX: 0, lookY: 0, tilt: 0 });
class Ls {
  constructor(t, n, r, l) {
    ((this.P = t), (this.ox = n), (this.oy = r), (this.dir = l));
  }
  X(t) {
    return this.ox + this.dir * t;
  }
  rect(t, n, r, l, o) {
    const i = this.dir === 1 ? this.ox + t : this.ox - t - r + 1;
    this.P.rect(i, this.oy + n, r, l, o);
  }
  px(t, n, r) {
    this.P.px(this.X(t), this.oy + n, r);
  }
  limb(t, n, r, l, o) {
    const i = this.X(t),
      u = this.X(r),
      s = this.dir === 1 ? 1 : -1;
    (this.P.line(i, this.oy + n, u, this.oy + l, o), this.P.line(i + s, this.oy + n, u + s, this.oy + l, o));
  }
  ellipse(t, n, r, l, o) {
    this.P.ellipse(this.X(t), this.oy + n, r, l, o);
  }
}
const Vp = [
    { a: 4, b: -4, la: 0, lb: 1, bob: 0 },
    { a: 1, b: -1, la: 0, lb: 3, bob: -1 },
    { a: -4, b: 4, la: 1, lb: 0, bob: 0 },
    { a: -1, b: 1, la: 3, lb: 0, bob: -1 },
  ],
  Hp = [
    { a: 2, b: -2, la: 0, lb: 0, bob: 0 },
    { a: 1, b: -1, la: 0, lb: 1, bob: -1 },
    { a: -2, b: 2, la: 0, lb: 0, bob: 0 },
    { a: -1, b: 1, la: 1, lb: 0, bob: -1 },
  ];
function ct(e, t, n, r, l) {
  const i = -2 - r;
  (e.limb(t, -7, n, i, l), e.rect(n - 1, i + 1, 4, 2, C.boot), e.rect(n - 1, i + 2, 4, 1, C.sole));
}
function zs(e, t, n, r, l, o) {
  if (r) {
    if (o) {
      for (const [i, u] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ])
        e.limb(t + i, n + u, t + r.dx + i, n + r.dy + u, o);
      e.rect(t + r.dx - 1, n + r.dy - 1, 4, 4, o);
    }
    (e.limb(t, n, t + r.dx, n + r.dy, l), e.rect(t + r.dx, n + r.dy, 2, 2, o ? C.white : C.glove));
  }
}
function Je(e, t) {
  if (t.hidden) return;
  const n = t.legs === "run" ? Vp[t.step % 4] : t.legs === "walk" ? Hp[t.step % 4] : null,
    r = t.bob + (n ? n.bob : 0) + (t.legs === "crouch" ? 2 : 0) + (t.legs === "sit" ? 6 : 0),
    l = new Ls(e, Math.round(t.x), Math.round(t.y), t.dir),
    o = new Ls(e, Math.round(t.x), Math.round(t.y + r), t.dir);
  let i = t.front === void 0 ? { dx: 2, dy: 6 } : t.front,
    u = t.back === void 0 ? { dx: -3, dy: 6 } : t.back;
  (n &&
    t.front === void 0 &&
    (i =
      t.legs === "run"
        ? [
            { dx: -3, dy: 4 },
            { dx: 0, dy: 5 },
            { dx: 4, dy: 2 },
            { dx: 0, dy: 5 },
          ][t.step % 4]
        : { dx: 0, dy: 5 }),
    n &&
      t.back === void 0 &&
      (u =
        t.legs === "run"
          ? [
              { dx: 4, dy: 2 },
              { dx: 0, dy: 5 },
              { dx: -3, dy: 4 },
              { dx: 0, dy: 5 },
            ][t.step % 4]
          : { dx: 0, dy: 5 }),
    zs(o, -4, -13, u, C.suitDark),
    t.legs === "sit"
      ? (o.limb(-1, -8, 5, -8, C.suitDark),
        o.limb(5, -8, 5, -3, C.suitDark),
        o.rect(5, -3, 4, 2, C.boot),
        o.limb(0, -7, 7, -7, C.suit),
        o.limb(7, -7, 8, -2, C.suit),
        o.rect(8, -2, 4, 2, C.boot))
      : t.legs === "floor"
        ? (o.limb(-1, -6, 7, -4, C.suitDark),
          o.rect(7, -6, 2, 3, C.boot),
          o.limb(1, -5, 9, -3, C.suit),
          o.rect(9, -5, 2, 3, C.boot))
        : t.legs === "jump"
          ? (ct(o, -1, -3, 2, C.suitDark), ct(o, 1, 3, 1, C.suit))
          : t.legs === "crouch"
            ? (ct(l, -1, -3, 0, C.suitDark), ct(l, 1, 3, 0, C.suit))
            : n
              ? (ct(l, -1, n.b, n.lb, C.suitDark), ct(l, 1, n.a, n.la, C.suit))
              : (ct(l, -2, -2, 0, C.suitDark), ct(l, 1, 2, 0, C.suit)),
    o.rect(-5, -15, 10, 9, C.suit),
    o.rect(-5, -15, 2, 9, C.suitDark),
    o.rect(-3, -13, 8, 1, C.white),
    o.rect(-5, -8, 10, 1, C.belt),
    o.px(3, -11, C.white),
    o.rect(-3, -16, 7, 1, C.belt));
  const s = 1,
    a = -24 + Math.max(0, t.tilt);
  (o.ellipse(s, a, 9, 8, C.helmetTop), o.ellipse(s - 1, a - 1, 8, 7, "#ff7f33"));
  for (let v = 0; v <= 8; v++) {
    const y = a + v,
      w = 1 - ((v - 0.5) / 8.5) ** 2;
    if (w <= 0 || v < 1) continue;
    const z = Math.round(9 * Math.sqrt(w));
    o.rect(s - z, y, 2 * z + 1, 1, v > 6 ? C.shade : C.white);
  }
  (o.rect(s - 8, a - 4, 8, 1, C.white), o.rect(s - 6, a - 6, 5, 1, C.white));
  const p = a - 2 + (t.tilt < 0 ? -1 : 0);
  (o.rect(s, p, 9, 6, C.visor),
    o.rect(s + 1, p - 1, 7, 1, C.visor),
    o.px(s + 9, p + 1, C.visor),
    o.px(s + 9, p + 4, C.visor),
    o.px(s + 7, p, C.visorHi),
    o.px(s + 8, p + 1, C.visorHi),
    o.px(s + 6, a + 6, C.visor),
    o.px(s + 8, a + 5, C.visor));
  const h = s + 3 + Math.round(t.lookX),
    m = p + 1 + Math.round(t.lookY);
  for (const v of [0, 4]) {
    const y = h + v;
    switch (t.eyes) {
      case "open":
        o.rect(y, m, 2, 3, C.eye);
        break;
      case "wide":
        (o.rect(y, m - 1, 2, 4, C.eye), o.px(y + (v ? 1 : -1), m, C.eye));
        break;
      case "blink":
        o.rect(y, m + 2, 2, 1, C.eye);
        break;
      case "happy":
        (o.px(y - 0, m + 1, C.eye), o.px(y + 1, m, C.eye), o.px(y + 2, m + 1, C.eye));
        break;
      case "sleep":
        o.rect(y, m + 2, 3, 1, C.visorHi);
        break;
      case "focus":
        (o.rect(y, m + 1, 2, 2, C.eye), o.px(v ? y : y + 1, m, C.eye));
        break;
    }
  }
  zs(o, 3, -13, i, "#ff8a3d", "#5c2608");
}
const Wp = ["desk", "code", "study", "chat", "music", "read", "think", "sleep"],
  R = 78,
  tf = 160,
  Qp = 20,
  Yp = 16,
  jt = 7,
  gi = 2,
  wi = 1,
  xo = 9,
  Kp = 196 - (jt * (gi + wi) - wi),
  Xp = 13,
  It = 96,
  Ft = 114,
  Gp = 120,
  Zp = 62,
  Jp = 22,
  Dt = (e) => e % 3.9 < 0.12 || (e % 10.7 > 0.3 && e % 10.7 < 0.42),
  we = (e, t, n) => Math.max(t, Math.min(n, e)),
  Vr = (e, t, n) => e + (t - e) * we(n, 0, 1),
  Ts = (e) => ((e = we(e, 0, 1)), e * e * (3 - 2 * e));
function qp(e) {
  for (let t = 0; t < yu; t += 6) {
    const n = Math.floor(t / 6) % 2;
    e.rect(t, R + 1, 6, 2, n ? "#7a3410" : "#3a3a40");
  }
}
function Rs(e, t, n, r) {
  (e.ellipse(t, n, 4, 4, "#1d1d22"), e.ellipse(t, n, 3, 3, "#2c2c33"), e.rect(t - 1, n - 1, 2, 2, "#6b6b75"));
  const l = r;
  (e.px(t + Math.round(Math.cos(l) * 2.5), n + Math.round(Math.sin(l) * 2.5), "#9a9aa2"),
    e.px(t + Math.round(Math.cos(l + Math.PI) * 2.5), n + Math.round(Math.sin(l + Math.PI) * 2.5), "#9a9aa2"));
}
function bp(e, t, n) {
  t = Math.round(t);
  const r = R,
    l = "#ff6a13",
    o = "#c24a0a",
    i = "#2a2a30";
  if (
    (e.rect(t, r - 13, 2, 9, i),
    e.rect(t, r - 14, 8, 2, l),
    e.rect(t, r - 12, 8, 1, o),
    e.rect(t + 2, r - 4, 32, 1, i),
    e.rect(t + 2, r - 8, 30, 4, l),
    e.rect(t + 2, r - 5, 30, 1, o),
    e.rect(t + 4, r - 7, 24, 1, "#f2efe6"),
    e.rect(t + 6, r - 11, 14, 3, l),
    e.rect(t + 8, r - 12, 10, 1, l),
    e.rect(t + 12, r - 14, 4, 2, l),
    e.rect(t + 13, r - 13, 2, 1, i),
    e.rect(t + 19, r - 10, 7, 2, i),
    e.rect(t + 26, r - 9, 6, 2, l),
    e.rect(t + 30, r - 7, 6, 2, l),
    e.rect(t + 35, r - 6, 2, 1, l),
    e.rect(t + 31, r - 3, 8, 1, i),
    e.rect(t + 38, r - 5, 1, 3, i),
    e.rect(t + 8, r - 10, 5, 4, "#f2efe6"),
    e.rect(t + 10, r - 10, 1, 4, "#141414"),
    e.px(t + 9, r - 9, "#141414"),
    n.occupied)
  ) {
    (e.ellipse(t + 22, r - 13, 3, 3, C.helmetTop), e.rect(t + 19, r - 12, 7, 2, C.white), e.rect(t + 22, r - 14, 4, 2, C.visor));
    const u = n.eyes ?? "focus";
    u === "happy"
      ? (e.px(t + 23, r - 14, C.eye), e.px(t + 25, r - 14, C.eye))
      : (e.px(t + 23, r - 14, C.eye),
        e.px(t + 25, r - 14, C.eye),
        u === "open" && (e.px(t + 23, r - 13, C.eye), e.px(t + 25, r - 13, C.eye)));
  }
  (e.rect(t + 18, r - 15, 8, 1, "#55555c"),
    e.rect(t + 25, r - 15, 1, 5, "#55555c"),
    Rs(e, t + 7, r - 3, n.rot),
    Rs(e, t + 30, r - 3, n.rot));
}
function Ds(e, t, n) {
  for (let r = 0; r < n; r++) {
    const l = R - 2 - r * 5;
    (e.ellipse(t, l, 8, 2, "#1d1d22"),
      e.rect(t - 8, l - 2, 17, 4, "#26262c"),
      e.rect(t - 8, l - 2, 17, 1, "#3a3a42"),
      e.rect(t - 6, l, 13, 1, r % 2 ? "#7a3410" : "#5d5a53"));
  }
}
function eh(e, t, n) {
  const r = R - 10;
  (e.rect(t, r, n, 11, "#26262c"),
    e.rect(t, r, n, 1, "#4a4a55"),
    e.rect(t, r + 1, n, 1, "#ff6a13"),
    e.rect(t + 1, r + 3, n - 2, 1, "#1b1b1f"),
    e.rect(t + 2, r + 5, 3, 3, "#3a3a42"),
    e.rect(t + n - 5, r + 5, 3, 3, "#3a3a42"));
}
function th(e, t) {
  (e.rect(t, R - 6, 3, 6, "#ff6a13"), e.rect(t, R - 4, 3, 1, "#f2efe6"), e.rect(t + 1, R - 8, 1, 2, "#9a9aa2"));
}
function nh(e) {
  (e.ellipse(140, 32, 5, 5, "#3a3a40"), e.ellipse(142, 30, 4, 4, U.bg));
}
function Os(e, t, n, r, l, o, i) {
  const s = Fp(t) + 6,
    a = 9;
  let p = Math.round(n - s / 2);
  p = we(p, 2, tf - s - 2);
  const h = r - a;
  (e.bubble(p, h, s, a, l), ll(e, t, p + 3, h + 2, o));
  const m = we(Math.round(i), p + 2, p + s - 3);
  (e.px(m, r, l), e.px(m + 1, r, l), e.px(m, r + 1, l));
}
function rh(e, t, n, r, l) {
  (l > 0.15 && e.rect(t - 1, n + 13, 2, 2, U.white),
    l > 0.35 && e.rect(t + 2, n + 9, 3, 3, U.white),
    l > 0.6 &&
      (e.ellipse(t + 10, n, 11, 6, U.white),
      e.ellipse(t + 4, n - 3, 5, 4, U.white),
      e.ellipse(t + 14, n - 4, 6, 4, U.white),
      r(t + 10, n)));
}
const lh = ["..###..", ".#####.", ".#####.", ".#####.", "..###..", "..#.#..", "..###.."],
  ki = 16,
  nf = 36,
  rf = 62,
  Si = 12,
  Hr = ["lap", "paint", "plant", "drink", "polish", "wave", "lap", "paint"];
function Ps(e, t) {
  const n = Math.floor(e / Si),
    r = e - n * Si;
  if (t.forceAct) return { act: t.forceAct, c: r, seg: n };
  let l = t.deskPicks[n];
  if (!l && t.sport && dbSportAct(t.sport) && n % 3 !== 2) {
    l = dbSportAct(t.sport);
    t.deskPicks[n] = l;
  }
  if (!l) {
    const o = t.deskPicks[n - 1];
    let i = Math.floor(Ve(n * 7919 + t.seed) * Hr.length);
    (Hr[i] === o && (i = (i + 1) % Hr.length), (l = Hr[i]), (t.deskPicks[n] = l));
  }
  return { act: l, c: r, seg: n };
}
const Eo = (e, t, n) => ({ x: e.x + e.dir * (3 + t), y: R - 13 + n + e.bob });
function oh(e, t, n) {
  (e.rect(t - 4, R - 6, 9, 6, "#c4683a"), e.rect(t - 5, R - 7, 11, 2, "#d9804f"), e.rect(t - 3, R - 2, 7, 1, "#9c4f2a"));
  const r = 6 + Math.round(n * 10);
  e.rect(t, R - 7 - r, 1, r, "#2f8f46");
  const l = 2 + Math.round(n * 5);
  for (let o = 0; o < l; o++) {
    const i = R - 9 - Math.round((o / Math.max(1, l - 1)) * (r - 3)),
      u = o % 2 ? 1 : -1;
    e.rect(u > 0 ? t + 1 : t - 3, i, 3, 2, o % 3 === 0 ? "#57c26e" : "#3fae5a");
  }
  n > 0.85 && e.rect(t - 1, R - 9 - r, 3, 2, "#ff6a13");
}
function ih(e, t, n) {
  const r = "#8a5a2b";
  (e.rect(t - 7, R - 24, 1, 24, r),
    e.rect(t + 7, R - 24, 1, 24, r),
    e.rect(t, R - 26, 1, 26, "#6e4620"),
    e.rect(t - 8, R - 9, 17, 1, r),
    e.rect(t - 6, R - 25, 13, 15, "#f2efe6"),
    e.rect(t - 6, R - 25, 13, 1, "#c9c3b5"));
  for (const l of n) e.rect(t - 5 + l.x, R - 23 + l.y, 2, 1, l.c);
}
const Wr = ["#ff6a13", "#0593c6", "#1b1b1f", "#ff9a55", "#3fae5a", "#d83995", "#ff6a13"];
function uh(e, t, n, r) {
  (e.rect(t - 3, n, 6, 4, "#8aa3c2"),
    e.rect(t - 3, n, 6, 1, "#c7d6e8"),
    e.px(t + r * 3, n + 1, "#8aa3c2"),
    e.px(t + r * 4, n, "#8aa3c2"),
    e.px(t + r * 5, n - 1, "#8aa3c2"));
}
const js = {
    lap: {
      plan(e) {
        return e < 8.6 ? { x: Ft + 22, speed: "run" } : { x: It, speed: "walk", face: 1 };
      },
      draw({ w: e, P: t, pose: n, t: r, arrived: l }, o) {
        let i = Ft;
        const u = o >= 2.4 && o < 8;
        if (u) {
          const a = (o - 2.4) / 5.6;
          if (a < 0.45) {
            const p = Ts(a / 0.45);
            i = Vr(Ft, tf + 30, p * p);
          } else i = Vr(-60, Ft, 1 - (1 - Ts((a - 0.45) / 0.55)) ** 2);
        }
        e.wheelRot += u ? 0.9 : 0;
        const s = l && o >= 2 && o < 8.4;
        if (u)
          for (let a = 0; a < 4; a++) {
            const p = R - 4 - a * 3,
              h = 6 + Math.floor(Ve(Math.floor(r * 12) + a) * 8);
            t.rect(i - h - 2, p, h, 1, a % 2 ? "#55555c" : "#3a3a40");
          }
        return (
          o >= 8 && o < 8.4
            ? ((n.legs = "jump"), (n.bob = -4), (n.eyes = "happy"))
            : o >= 8.4 && o < 9.4 && ((n.eyes = "happy"), (n.front = { dx: 4, dy: -12 })),
          { carX: i, inCar: s, carEyes: u ? "focus" : "happy" }
        );
      },
    },
    polish: {
      plan(e) {
        return e < 10 ? { x: Ft + 40, speed: "walk", face: -1 } : { x: It, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, arrived: r }, l) {
        if (r && l < 10) {
          const o = Math.floor(n * 8) % 4;
          ((t.front = { dx: 4 + (o < 2 ? o : 3 - o) * 2, dy: 6 }),
            (t.lookY = 1),
            Math.floor(n * 4) % 3 === 0 && e.sprite(Ce.sparkC, Ft + 31, R - 15, "#ffd2b0"));
        }
        return {};
      },
    },
    paint: {
      plan(e) {
        return e < 10.5 ? { x: nf + 18, speed: "walk", face: -1 } : { x: It, speed: "walk", face: 1 };
      },
      draw({ w: e, P: t, pose: n, lt: r, arrived: l }, o) {
        if (l && o < 10.5) {
          e.paintFresh && (e.paint.length > 40 && (e.paint = []), (e.paintFresh = !1));
          const i = Math.floor(r * 5) % 4;
          ((n.front = { dx: 5 + (i % 2), dy: -6 + (i < 2 ? i : 3 - i) * 2 }), (n.lookY = -1));
          const u = Eo(n, n.front.dx, n.front.dy);
          t.rect(u.x - n.dir * 2, u.y - 1, 1, 1, Wr[e.paint.length % Wr.length]);
          const s = Math.floor(r * 3);
          if (s !== e.paintTick) {
            e.paintTick = s;
            const a = e.paint.length;
            e.paint.push({
              x: Math.floor(Ve(a * 13 + e.seed) * 10),
              y: Math.floor(Ve(a * 29 + 3 + e.seed) * 12),
              c: Wr[Math.floor(a / 4) % Wr.length],
            });
          }
          o > 9.5 && (n.eyes = "happy");
        } else e.paintFresh = !0;
        return {};
      },
    },
    plant: {
      plan(e) {
        return e < 9 ? { x: ki + 13, speed: "walk", face: -1 } : { x: It, speed: "walk", face: 1 };
      },
      draw({ w: e, P: t, pose: n, lt: r, arrived: l }, o) {
        if (!(l && o < 9)) return {};
        ((n.front = { dx: 5, dy: -1 }), (n.lookY = 1));
        const i = Eo(n, 5, -1);
        return {
          after: () => {
            uh(t, i.x, i.y, n.dir);
            for (let u = 0; u < 3; u++) {
              const s = (r * 2.2 + u / 3) % 1,
                a = i.x + n.dir * 5;
              t.px(Vr(a, ki + 1, s), Vr(i.y - 1, R - 10, s), "#fcffff");
            }
            ((e.plantGrowth = Math.min(1, e.plantGrowth + 0.0025)), o > 7.5 && (n.eyes = "happy"));
          },
        };
      },
    },
    drink: {
      plan(e) {
        return e < 10 ? { x: rf + 8, speed: "walk", face: -1 } : { x: It, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, arrived: n }, r) {
        if (!(n && r >= 1 && r < 10)) return {};
        const l = r > 2.2 && r < 8;
        ((t.front = l ? { dx: 3, dy: -9 } : { dx: 4, dy: 2 }), (t.lookY = l ? -1 : 0), l && (t.eyes = "happy"));
        const o = Eo(t, t.front.dx, t.front.dy);
        return {
          after: () => {
            (e.rect(o.x - 1, o.y - 3, 3, 6, "#ff6a13"),
              e.rect(o.x - 1, o.y - 1, 3, 1, "#f2efe6"),
              l && Math.floor(r * 4) % 3 === 0 && e.px(o.x + t.dir * 3, o.y - 4, "#fcffff"));
          },
        };
      },
    },
    wave: {
      plan(e) {
        return e < 2.5
          ? { x: 70 + Math.round(Ve(Math.floor(e / 100) + 5) * 40), speed: "run" }
          : { x: It, speed: (e < 9, "walk"), face: 1 };
      },
      draw({ pose: e, lt: t, arrived: n }, r) {
        return n
          ? (r >= 3 && r < 5
              ? ((e.front = { dx: 3, dy: -12 }), (e.back = { dx: -4, dy: -12 }), (e.eyes = "happy"), (e.bob = -1))
              : r >= 5 &&
                r < 9 &&
                ((e.dir = 1), (e.front = { dx: 5, dy: -10 + (Math.floor(t * 6) % 2) * 2 }), (e.eyes = "happy")),
            {})
          : {};
      },
    },
  },
  sh = {
    desk: {
      plan(e, t) {
        const { act: n, c: r } = Ps(e, t);
        return js[n].plan(r);
      },
      draw(e) {
        const { w: t, P: n, pose: r, lt: l, t: o } = e,
          { act: i, c: u } = Ps(l, t);
        (oh(n, ki, t.plantGrowth), ih(n, nf, t.paint), (i !== "drink" || u < 1 || u >= Si - 1) && th(n, rf));
        const s = js[i].draw(e, u);
        (s.hideCar || bp(n, s.carX ?? Ft, { occupied: !!s.inCar, rot: t.wheelRot, eyes: s.carEyes ?? "happy" }),
          !s.inCar && r.legs === "stand" && r.eyes === "open" && Dt(o) && (r.eyes = "blink"),
          t.groove(r),
          s.inCar || Je(n, r),
          s.after && s.after());
      },
    },
    code: {
      plan(e) {
        const t = e % 14;
        return t >= 8.4 && t < 9.4 ? { x: 140, speed: "run" } : { x: 86, speed: "run", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, t: r, arrived: l }) {
        const o = n % 14,
          i = o >= 8 && o < 10.2,
          u = o >= 12 && o < 13.4,
          s = o >= 10.2 && o < 12,
          a = 98;
        eh(e, a, 34);
        const h = a + 3,
          m = R - 10;
        e.rect(h, m - 1, 18, 1, "#6b6b75");
        const v = h + 4,
          y = m - 12;
        (e.rect(v, y, 15, 11, "#4a4a55"), e.rect(v + 1, y + 1, 13, 9, i && Math.floor(r * 6) % 2 ? "#5a1a1a" : "#16181e"));
        const w = Math.floor(n * (s ? 10 : 4));
        for (let z = 0; z < 4; z++) {
          const f = w + z,
            c = Math.floor(Ve(f * 3.1) * 3) * 2,
            d = 3 + Math.floor(Ve(f * 7.7) * 8),
            g = i ? "#ff3b3b" : [U.orange, "#eafcff", "#8a8a94", "#ffd2b0"][Math.floor(Ve(f * 1.3) * 4)];
          e.rect(v + 2 + c, y + 2 + z * 2, Math.min(d, 11 - c), 1, g);
        }
        if (
          (Un(e, n, {
            n: 5,
            period: 2.4,
            glyphs: ["braceL", "lt", "one", "slash", "zero", "gt", "braceR"],
            x0: v - 4,
            spread: 26,
            y0: y - 4,
            rise: 24,
          }),
          l && !i)
        ) {
          const z = Math.floor(n * (s ? 16 : 9));
          ((t.front = { dx: 9, dy: 2 - (z % 2) }),
            (t.back = { dx: 7, dy: 3 - ((z + 1) % 2) }),
            (t.lookY = 1),
            (t.eyes = s ? "focus" : Dt(r) ? "blink" : "open"));
        }
        (i &&
          ((t.eyes = "wide"),
          o < 8.4 && ((t.legs = "jump"), (t.bob = -3), (t.front = { dx: 4, dy: -12 }), (t.back = { dx: -4, dy: -12 })),
          e.sprite(Ce.excl, t.x + t.dir * 2, R - 42, "#ff3b3b"),
          ll(e, "BUG", we(t.x - 4, 2, 150), R - 48, "#ff3b3b")),
          u && ((t.eyes = "happy"), (t.front = { dx: 4, dy: -12 }), e.sprite(Ce.check, t.x - 1, R - 43, U.orange)),
          Je(e, t));
      },
    },
    study: {
      plan(e) {
        const t = e % 13;
        return t < 1.2
          ? { x: 92, speed: "run", face: 1 }
          : t < 6.2
            ? { x: 92 + Math.min(1, (t - 1.2) / 5) * 22, speed: "walk", face: 1 }
            : t < 9
              ? { x: 80, speed: "walk", face: 1 }
              : { x: 96, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, t: r, arrived: l, w: o }) {
        const i = n % 13,
          u = 104,
          s = R - 34,
          a = 40,
          p = 22;
        (e.line(u + 6, s + p, u + 2, R, "#5d5a53"),
          e.line(u + a - 6, s + p, u + a - 2, R, "#5d5a53"),
          e.rect(u - 1, s - 1, a + 2, p + 2, "#5d5a53"),
          e.rect(u, s, a, p, "#ece6d4"));
        const h = u + 4,
          m = s + p - 4;
        i > 0.6 && (e.rect(h, s + 3, 1, p - 6, "#8a8a94"), e.rect(h, m, a - 8, 1, "#8a8a94"));
        const v = (c) => Math.round(m - 3 - (Math.sin(c * 5.2) * 0.5 + 0.5) * 11 - c * 2),
          y = a - 10;
        let w = 0;
        (i >= 1.2 && i < 11 && (w = Math.min(y, Math.floor(((i - 1.2) / 5) * y))), i >= 6.2 && i < 11 && (w = y));
        let z = 0;
        (i >= 10.6 && i < 12 && (z = Math.floor(((i - 10.6) / 1.2) * (a + 4))), i >= 12 && (w = 0));
        let f = { x: h + 1, y: v(0) };
        for (let c = 0; c < w; c++) {
          const d = h + 1 + c,
            g = v(c / y),
            S = v((c + 1) / y);
          d < u + z || (e.line(d, g, d + 1, S, U.orange), (f = { x: d + 1, y: S }));
        }
        if (
          (i >= 7.8 && i < 11 && (ll(e, "MAX", u + 20, s + 2, "#4a4a52"), e.rect(u + 17, s + 4, 1, 1, "#4a4a52")),
          z > 0 && i < 12 && e.rect(u, s, Math.min(a, z), p, "#ece6d4"),
          l || t.legs === "walk")
        )
          if (i >= 1.2 && i < 6.2) {
            const c = t.x + 3,
              d = R - 13;
            ((t.front = { dx: we(f.x - c, -2, 12), dy: we(f.y - d, -12, 2) }),
              (t.lookY = -1),
              (t.lookX = 1),
              (t.eyes = Dt(r) ? "blink" : "focus"));
          } else
            i >= 6.2 && i < 8.2
              ? ((t.lookY = -1), (t.back = { dx: 2, dy: 1 }), i > 7 && e.sprite(Ce.ques, t.x + 8, R - 44, U.orange))
              : i >= 8.2 && i < 9
                ? ((t.eyes = "happy"),
                  (t.legs = "jump"),
                  (t.bob = -3),
                  (t.front = { dx: 4, dy: -12 }),
                  e.sprite(Ce.sparkBig, t.x + 6, R - 46, U.orange))
                : i >= 10.6 && i < 12
                  ? (t.front = { dx: we(u + z - (t.x + 3), -2, 12), dy: -8 + (Math.floor(n * 10) % 2) * 3 })
                  : Dt(r) && (t.eyes = "blink");
        (Un(e, n, {
          n: 3,
          period: 3.6,
          glyphs: ["integral", "sigma", "pi", "x2", "sqrt"],
          x0: 56,
          spread: 40,
          y0: R - 30,
          rise: 22,
          seed: 2,
          wobble: !0,
        }),
          o.groove(t),
          Je(e, t));
      },
    },
    chat: {
      plan(e) {
        const t = e % 8,
          n = Math.floor(e / 8) % 2 ? 1 : 0;
        return t < 3.6 ? { x: 92, speed: "run", face: -1 } : { x: n ? 116 : 104, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, t: r, w: l }) {
        const o = Math.floor(n / 4),
          i = n % 4,
          u = ["BOX BOX", "PUSH NOW", "GREAT LAP", "YOU'RE P1", "COPY?", "GAP 1.2"],
          s = ["COPY", "LETS GO!", "GG", "P1!!", "OK OK", "SEND IT"],
          a = o % 2 === 0,
          p = Math.floor(o / 2);
        if (a)
          (i > 0.25 && i < 3.6 && Os(e, u[p % u.length], 76, 37, "#4a4a55", "#f2efe6", 84),
            i > 0.25 && i < 3.6 && ll(e, "TEAM", 70, 22, "#5d5a53"),
            (t.lookX = -1),
            (t.lookY = -1),
            (t.front = { dx: 0, dy: -9 }),
            Dt(r) && (t.eyes = "blink"));
        else {
          const h = s[p % s.length];
          (i > 0.15 && i < 3.6 && Os(e, h, t.x + 4, R - 36, "#f2efe6", "#141414", t.x + t.dir * 4),
            (t.front = Math.floor(n * 5) % 2 ? { dx: 5, dy: -6 } : { dx: 6, dy: -3 }),
            (t.eyes = /!|GG/.test(h) ? "happy" : "open"),
            t.legs === "stand" && (t.bob = Math.floor(n * 4) % 2 ? -1 : 0));
        }
        (Math.floor(n * 4) % 2 === 0 && (e.px(t.x - t.dir * 9, R - 26, "#5d5a53"), e.px(t.x - t.dir * 10, R - 25, "#5d5a53")),
          l.groove(t),
          Je(e, t));
      },
    },
    music: {
      plan(e, t) {
        const n = Math.floor(t.beat);
        return { x: [96, 96, 88, 88, 96, 96, 104, 104][n % 8], speed: "run" };
      },
      draw({ P: e, pose: t, lt: n, w: r }) {
        const l = r.beat,
          o = Math.floor(l),
          i = l % 1 < 0.35,
          u = Math.floor(o / 8) % 3;
        if (((t.eyes = "happy"), t.legs === "stand"))
          if (u === 0)
            ((t.bob = i ? 0 : -2),
              (t.front = o % 2 ? { dx: 4, dy: -12 } : { dx: 3, dy: 3 }),
              (t.back = o % 2 ? { dx: -3, dy: 3 } : { dx: -4, dy: -12 }),
              (t.dir = o % 4 < 2 ? 1 : -1));
          else if (u === 1) {
            const s = o % 2 === 0 && l % 1 < 0.6;
            ((t.legs = s ? "jump" : "crouch"),
              (t.bob = s ? -5 : 0),
              (t.front = { dx: 4, dy: -12 }),
              (t.back = { dx: -4, dy: -12 }));
          } else ((t.dir = o % 2 ? 1 : -1), (t.front = { dx: 7, dy: -2 }), (t.back = { dx: -7, dy: -2 }), (t.bob = i ? -1 : 0));
        (Un(e, n, {
          n: 4,
          period: 2.2,
          glyphs: ["note1", "note2"],
          x0: 60,
          spread: 70,
          y0: R - 32,
          rise: 26,
          drift: 6,
          colors: [U.orange, U.orangeDim],
        }),
          Un(e, n, {
            n: 3,
            period: 2.6,
            glyphs: ["note2", "note1"],
            x0: 70,
            spread: 60,
            y0: R - 26,
            rise: 22,
            drift: 6,
            colors: [U.white, U.gray],
            seed: 1.3,
          }),
          i && (e.rect(t.x - 12, R + 1, 4, 2, U.orange), e.rect(t.x + 9, R + 1, 4, 2, U.orange)),
          Je(e, t));
      },
    },
    read: {
      plan() {
        return { x: 104, speed: "run", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, t: r, arrived: l, w: o }) {
        if ((Ds(e, 107, 3), !l)) {
          Je(e, t);
          return;
        }
        ((t.legs = "sit"), (t.y = R - 14), (t.x = 103));
        const i = 1.1,
          u = 4,
          s = 0.5,
          a = i * u + s,
          p = n % a,
          h = p >= i * u,
          m = (p % i) / i,
          v = n % 15 > 12 && n % 15 < 13.2;
        ((t.lookX = h ? 0 : Math.round(-1 + Math.min(1, m / 0.85) * 2)),
          (t.lookY = v ? -1 : 1),
          (t.tilt = v ? 0 : 1),
          v ? (t.eyes = "happy") : Dt(r) && (t.eyes = "blink"));
        const y = t.x + 6,
          w = t.y - 11;
        ((t.front = { dx: 4, dy: 5 }),
          (t.back = { dx: 3, dy: 6 }),
          o.groove(t),
          Je(e, t),
          e.rect(y - 1, w - 1, 12, 9, "#5d5a53"),
          e.rect(y, w, 5, 7, U.paper),
          e.rect(y + 5, w, 5, 7, U.paper),
          e.rect(y + 5, w, 1, 7, "#cfc7b2"));
        for (let z = 0; z < 3; z++) (e.rect(y + 1, w + 1 + z * 2, 3, 1, U.shade), e.rect(y + 6, w + 1 + z * 2, 3, 1, U.shade));
        if ((e.rect(y - 1, w + 7, 12, 1, U.orange), h)) {
          const z = Math.min(3, Math.floor(((p - i * u) / s) * 4)),
            c = [
              { x: y + 5, w: 5 },
              { x: y + 5, w: 3 },
              { x: y + 4, w: 2 },
              { x: y + 2, w: 3 },
            ][z];
          e.rect(c.x, w - 1, c.w, 8, "#fffaf0");
        }
      },
    },
    think: {
      plan(e) {
        const t = e % 10;
        return t < 6.5 ? { x: Math.floor(t / 2.2) % 2 ? 76 : 118, speed: "walk" } : { x: 98, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, t: r, w: l }) {
        const o = n % 10,
          i = o >= 8 && o < 9.4;
        ((t.front = { dx: 4, dy: -6 }),
          (t.lookY = -1),
          (t.lookX = 1),
          Dt(r) && (t.eyes = "blink"),
          o >= 6.5 && o < 8 && t.legs === "stand" && (t.bob = Math.floor(n * 3) % 2 ? 0 : -1),
          i &&
            ((t.eyes = "happy"),
            (t.legs = "jump"),
            (t.bob = o < 8.5 ? -5 : 0),
            o >= 8.5 && (t.legs = "stand"),
            (t.front = { dx: 4, dy: -12 }),
            (t.back = { dx: -4, dy: -12 })));
        const u = i ? 1 : Math.min(1, (o % 10) / 1.2);
        (rh(
          e,
          we(t.x + 8, 10, 126),
          R - 46,
          (s, a) => {
            if (i) e.sprite(lh, s - 3, a - 4, Math.floor(n * 8) % 2 ? U.orange : "#ffd2b0");
            else {
              const p = [Ce.sparkA, Ce.sparkC, Ce.sparkA, Ce.sparkC][Math.floor(r * 5) % 4];
              (e.sprite(p, s - 8, a - 2, U.orange),
                e.sprite(Ce.ques, s + 1, a - 2, "#4a4a52"),
                e.sprite([Ce.sparkC, Ce.sparkA][Math.floor(r * 5) % 2], s + 6, a - 3, U.orangeDim));
            }
          },
          u,
        ),
          l.groove(t),
          Je(e, t));
      },
    },
    sleep: {
      plan() {
        return { x: 92, speed: "walk", face: 1 };
      },
      draw({ P: e, pose: t, lt: n, arrived: r }) {
        (nh(e),
          Ds(e, 107, 2),
          r
            ? ((t.legs = "floor"),
              (t.y = R + 6),
              (t.eyes = "sleep"),
              (t.tilt = 1),
              (t.bob = Math.floor(n / 1.3) % 2 ? 0 : -1),
              (t.front = { dx: 3, dy: 5 }),
              (t.back = { dx: -2, dy: 5 }),
              Un(e, n, {
                n: 3,
                period: 3,
                glyphs: ["zSmall", "zBig"],
                x0: t.x + 6,
                spread: 4,
                y0: R - 32,
                rise: 22,
                drift: 10,
                colors: [U.white, U.gray],
              }))
            : (t.eyes = "sleep"),
          Je(e, t));
      },
    },
  };
class ah {
  constructor() {
    K(this, "t", 0);
    K(this, "mode", "desk");
    K(this, "modeT0", 0);
    K(this, "x", It);
    K(this, "dir", 1);
    K(this, "dist", 0);
    K(this, "beat", 0);
    K(this, "wheelRot", 0);
    K(this, "audio", { playing: !1, volume: 60 });
    K(this, "showBars", "auto");
    K(this, "song", "");
    K(this, "seed", Math.floor(Math.random() * 1e3));
    K(this, "forceAct", null);
    K(this, "deskPicks", {});
    K(this, "plantGrowth", 0.3);
    K(this, "paint", []);
    K(this, "paintFresh", !0);
    K(this, "paintTick", -1);
    K(this, "level", new Array(jt).fill(0));
    K(this, "peak", new Array(jt).fill(0));
    K(this, "moving", null);
  }
  setMode(t) {
    t !== this.mode && ((this.mode = t), (this.modeT0 = this.t));
  }
  groove(t) {
    !this.audio.playing || t.legs !== "stand" || t.bob !== 0 || (this.beat % 1 < 0.3 && (t.bob = 1));
  }
  frame(t, n) {
    const r = we(n - this.t, 0, 0.25);
    ((this.t = n), (this.beat = (n * Gp) / 60));
    const l = n - this.modeT0,
      o = sh[this.mode],
      i = o.plan(l, this),
      u = we(i.x, 10, 150),
      s = u - this.x;
    if (((this.moving = null), Math.abs(s) > 0.5)) {
      const m = i.speed ?? "run",
        v = (m === "run" ? Zp : Jp) * r,
        y = Math.min(Math.abs(s), v);
      ((this.x += Math.sign(s) * y), (this.dist += y), (this.dir = s > 0 ? 1 : -1), (this.moving = m));
    } else ((this.x = u), i.face && (this.dir = i.face));
    const a = !this.moving,
      p = Bp(Math.round(this.x), R);
    ((p.dir = this.dir),
      this.moving && ((p.legs = this.moving), (p.step = Math.floor(this.dist / (this.moving === "run" ? 3.2 : 2.4)) % 4)),
      this.updateBars(r),
      t.clear());
    const h = t.ctx;
    (h.save(),
      h.translate(0, Yp),
      qp(t),
      h.translate(Qp, 0),
      o.draw({ w: this, P: t, pose: p, lt: l, t: n, arrived: a }),
      h.restore(),
      this.drawBars(t));
  }
  barsVisible() {
    return this.showBars === "off"
      ? !1
      : this.showBars === "always"
        ? !0
        : this.audio.playing || this.level.some((t) => t > 0.02);
  }
  updateBars(t) {
    const n = this.audio,
      r = n.muted ? 0 : we(n.volume / 100, 0, 1),
      l = n.playing ? 0.3 + 0.7 * r : 0,
      o = this.beat,
      i = o % 1,
      u = Math.exp(-i * 7),
      s = Math.floor(o) % 2 === 1 ? Math.exp(-i * 9) : 0,
      a = Math.exp(-((o * 2) % 1) * 12),
      p = this.t;
    for (let h = 0; h < jt; h++) {
      let m;
      if (n.levels && n.levels.length >= jt) m = we(n.levels[h], 0, 1) * (n.playing ? 1 : 0);
      else {
        const w = h / (jt - 1),
          z = 0.5 + 0.5 * Math.sin(p * (2.3 + h * 0.77) + h * 1.7) * Math.sin(p * (1.1 + h * 0.37) + h * 2.3),
          f = Ve(Math.floor(p * 15) * 13 + h * 7),
          c = (1 - w) ** 1.5 * (0.3 + 0.7 * u),
          d = Math.max(0, 1 - Math.abs(w - 0.45) * 2.6) * (0.35 + 0.65 * s),
          g = w ** 1.4 * (0.25 + 0.75 * a),
          S = Math.max(c, d * 0.95, g * 0.85);
        m = we(S * (0.55 + 0.35 * z + 0.3 * f) * 1.25, 0, 1) * l;
      }
      const v = this.level[h],
        y = m > v ? Math.min(1, t * 30) : Math.min(1, t * 7);
      ((this.level[h] = v + (m - v) * y), (this.peak[h] = Math.max(this.level[h], this.peak[h] - t * 0.45)));
    }
  }
  drawBars(t) {
    if (this.barsVisible())
      for (let n = 0; n < jt; n++) {
        const r = Kp + n * (gi + wi),
          l = Math.max(1, Math.round(this.level[n] * xo));
        for (let o = 0; o < l; o++) {
          const i = o >= xo * 0.75 ? "#ff6a13" : o >= xo * 0.45 ? "#ff9a55" : "#f2efe6";
          t.rect(r, Xp - o, gi, 1, i);
        }
      }
  }
}
function dbSportAct(s) {
  s = String(s || "").toUpperCase();
  if (/NCAAM|NCAAW|NBA|WNBA|BASKETBALL/.test(s)) return "s_bb";
  if (/NHL|NCAAH|HOCKEY/.test(s)) return "s_hk";
  if (/CFB|NFL|FOOTBALL/.test(s)) return "s_fb";
  if (/MLB|BASEBALL|SOFTBALL/.test(s)) return "s_base";
  return null;
}
(function () {
  const L = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  const tri = (x) => {
    x = x % 1;
    return x < 0.5 ? x * 2 : 2 - x * 2;
  };
  const ORANGE = "#e0661a",
    DARK = "#141414";
  function ball(P, x, y) {
    P.ellipse(x, y, 2, 2, ORANGE);
    P.px(x, y, "#7a3410");
    P.px(x - 1, y - 1, "#ff9a55");
  }
  function hoop(P, shake) {
    const x = 146;
    P.rect(x + 2, R - 42, 2, 42, "#5d5a53");
    P.rect(x - 1, R - 46, 2, 13, "#f2efe6");
    P.rect(x - 1, R - 41, 2, 1, "#ff6a13");
    P.rect(x - 9, R - 37, 8, 1, "#ff6a13");
    for (let i = 0; i < 4; i++) {
      const o = shake ? (i % 2 ? 1 : -1) : 0;
      P.px(x - 8 + i * 2 + o, R - 36, "#d8d4ca");
      P.px(x - 7 + i * 2 - o, R - 35, "#d8d4ca");
      P.px(x - 7 + i * 1.5, R - 34, "#a8a49a");
    }
  }
  const bb = {
    plan(c) {
      return c < 11 ? { x: 100, speed: "run", face: 1 } : { x: It, speed: "walk", face: 1 };
    },
    draw({ P, pose: p, arrived: a }, c) {
      let bx,
        by,
        shake = !1,
        txt = null;
      const shot = (t0) => {
        // set + flight + swish
        if (c < t0 + 0.4) {
          p.front = { dx: 3, dy: -12 };
          p.back = { dx: 2, dy: -11 };
          p.legs = c > t0 + 0.15 ? "jump" : "crouch";
          p.bob = c > t0 + 0.15 ? -3 : 0;
          const h = Eo(p, 3, -12);
          return { x: h.x, y: h.y - 3 };
        }
        const k = (c - t0 - 0.4) / 1.1;
        if (k < 1) {
          const h = { x: p.x + 7, y: R - 30 },
            tx = 141,
            ty = R - 40;
          p.eyes = "focus";
          p.lookY = -1;
          return { x: L(h.x, tx, k), y: L(h.y, ty, k) - Math.sin(k * Math.PI) * 18 };
        }
        const d = (c - t0 - 1.5) / 0.5;
        if (d < 1) {
          shake = !0;
          txt = "SWISH";
          p.eyes = "happy";
          return { x: 141, y: L(R - 38, R - 30, d) };
        }
        const r = (c - t0 - 2) / 1.2;
        p.eyes = "happy";
        if (r < 1) {
          txt = r < 0.6 ? "SWISH" : null;
          return { x: L(141, p.x + 8, r), y: R - 3 - Math.abs(Math.sin(r * Math.PI * 3)) * (8 * (1 - r)) };
        }
        return null;
      };
      if (!a) {
        const h = Eo(p, 4, 4);
        bx = h.x;
        by = h.y + 2;
      } else {
        let s = null;
        if (c >= 5.6 && c < 9) s = shot(5.6);
        if (s) {
          bx = s.x;
          by = s.y;
        } else {
          const f = tri(c * 2.2);
          p.front = { dx: 5, dy: 2 + Math.round(f * 2) };
          const h = Eo(p, 5, 2);
          bx = h.x + 1;
          by = L(h.y + 3, R - 2, f);
          p.lookY = 1;
        }
      }
      hoop(P, shake);
      return {
        hideCar: !0,
        after: () => {
          ball(P, bx, by);
          txt && ll(P, txt, 118, R - 56, "#ff9a55");
        },
      };
    },
  };
  function net(P, bulge) {
    const x = 140;
    P.rect(x, R - 10, 1, 10, "#e0443a");
    P.rect(x, R - 10, 10, 1, "#e0443a");
    P.rect(x + 9 + bulge, R - 10, 1, 10, "#e0443a");
    for (let yy = R - 8; yy < R; yy += 2) for (let xx = x + 2; xx < x + 9 + bulge; xx += 2) P.px(xx, yy, "#6b6b75");
  }
  const hk = {
    plan(c) {
      return c < 11 ? { x: 98, speed: "run", face: 1 } : { x: It, speed: "walk", face: 1 };
    },
    draw({ P, pose: p, lt, arrived: a }, c) {
      let bladeX,
        puckX,
        txt = null,
        bulge = 0,
        lamp = !1;
      p.front = { dx: 5, dy: 3 };
      p.back = { dx: 3, dy: 3 };
      const h = () => Eo(p, p.front.dx, p.front.dy);
      const shoot = (t0) => {
        if (c < t0 + 0.3) {
          p.front = { dx: 0, dy: 0 };
          const hh = h();
          return { blade: hh.x - 2, puck: p.x + 12 };
        }
        const k = (c - t0 - 0.3) / 0.35;
        if (k < 1) {
          p.front = { dx: 7, dy: 2 };
          const hh = h();
          return { blade: hh.x + 5, puck: L(p.x + 12, 146, k) };
        }
        const g = c - t0 - 0.65;
        if (g < 2.4) {
          bulge = g < 0.4 ? 2 : g < 0.8 ? 1 : 0;
          lamp = Math.floor(g * 6) % 2 === 0;
          txt = "GOAL";
          p.eyes = "happy";
          if (g > 0.3 && g < 1.2) {
            p.legs = "jump";
            p.bob = -4;
            p.front = { dx: 4, dy: -12 };
          }
          const hh = h();
          return { blade: hh.x + 4, puck: 146 };
        }
        return null;
      };
      let s = a && c >= 5.2 && c < 8.3 ? shoot(5.2) : null;
      if (s) {
        bladeX = s.blade;
        puckX = s.puck;
      } else {
        const w = Math.sin(lt * 7) * 3;
        p.front = { dx: 5 + Math.round(w / 2), dy: 3 };
        const hh = h();
        bladeX = hh.x + 5 + w;
        puckX = bladeX + 3;
        p.lookY = 1;
      }
      P.rect(74, R - 1, 80, 2, "#bfe6ff");
      net(P, bulge);
      if (lamp) P.rect(143, R - 16, 4, 3, "#ff3b3b");
      return {
        hideCar: !0,
        after: () => {
          const hh = h();
          P.line(hh.x, hh.y, Math.round(bladeX), R - 2, "#c9a36b");
          P.rect(Math.round(bladeX), R - 2, 4, 2, DARK);
          P.rect(Math.round(puckX), R - 3, 4, 2, "#1b1b1f");
          P.rect(Math.round(puckX), R - 3, 4, 1, "#6b6b75");
          txt && ll(P, txt, 128, R - 28, "#ff3b3b");
        },
      };
    },
  };
  function fball(P, x, y) {
    P.ellipse(x, y, 3, 2, "#8a4a1f");
    P.px(x - 1, y - 1, "#f2efe6");
    P.px(x, y - 1, "#f2efe6");
    P.px(x + 1, y - 1, "#f2efe6");
  }
  const fb = {
    plan(c) {
      return c < 3.4
        ? { x: 56, speed: "walk", face: 1 }
        : c < 9
          ? { x: 122, speed: "run", face: 1 }
          : { x: It, speed: "walk", face: -1 };
    },
    draw({ P, pose: p, arrived: a }, c) {
      let bx,
        by,
        txt = null;
      if (c < 2.9) {
        p.front = a && c > 1.6 ? { dx: 1, dy: -10 + (Math.floor(c * 3) % 2) * 2 } : { dx: 4, dy: -2 };
        const h = Eo(p, p.front.dx, p.front.dy);
        bx = h.x;
        by = h.y - 1;
        a && c > 1.6 && (p.lookY = -1);
      } else if (c < 3.4) {
        p.front = { dx: 5, dy: -12 };
        const h = Eo(p, 5, -12);
        bx = h.x;
        by = h.y;
      } else if (c < 6.2) {
        const k = (c - 3.4) / 2.8;
        bx = L(64, 130, k);
        by = L(R - 26, R - 26, k) - Math.sin(k * Math.PI) * 30;
        p.lookY = -1;
        p.front = { dx: 3, dy: -12 };
      } else {
        const h = Eo(p, 4, -2);
        p.front = { dx: 4, dy: -2 };
        bx = h.x;
        by = h.y;
        if (c < 8) {
          txt = "TD!";
          p.eyes = "happy";
          if (c < 7) {
            p.legs = "jump";
            p.bob = -4;
            p.front = { dx: 4, dy: -12 };
            const hh = Eo(p, 4, -12);
            bx = hh.x;
            by = hh.y - 2;
          }
        }
      }
      for (let i = 0; i < 3; i++) P.rect(40 + i * 36, R, 1, 1, "#f2efe6");
      return {
        hideCar: !0,
        after: () => {
          fball(P, bx, by);
          txt && ll(P, txt, p.x - 6, R - 48, "#ff9a55");
        },
      };
    },
  };
  const base = {
    plan(c) {
      return c < 11 ? { x: 72, speed: "walk", face: 1 } : { x: It, speed: "walk", face: 1 };
    },
    draw({ P, pose: p, arrived: a }, c) {
      let bx = null,
        by = 0,
        txt = null,
        swing = 0;
      const pitch = (t0, hit) => {
        const k = (c - t0) / 1.1;
        if (k < 0) return;
        if (k < 1) {
          bx = L(146, p.x + 9, k);
          by = R - 13 - Math.sin(k * Math.PI) * 4;
          swing = k > 0.8 ? (k - 0.8) * 5 : 0;
          return;
        }
        swing = 1;
        const f = (c - t0 - 1.1) / 1.3;
        if (hit) {
          if (f < 1) {
            bx = L(p.x + 9, 200, f);
            by = L(R - 14, R - 90, f);
          }
          if (f < 2.2) {
            txt = "HOME RUN";
            p.eyes = "happy";
            if (f > 0.4 && f < 1.4) {
              p.legs = "jump";
              p.bob = -3;
            }
          }
        } else {
          if (f < 0.6) {
            bx = L(p.x + 9, 20, f / 0.6);
            by = R - 14;
          }
          if (f < 1.6) {
            txt = "STRIKE";
            p.eyes = "wide";
          }
        }
      };
      if (a) {
        pitch(1.2, !0);
        if (c >= 6.2) pitch(6.2, !1);
      }
      P.rect(146, R - 12, 8, 12, "#6b6b75");
      P.rect(146, R - 12, 8, 1, "#9a9aa2");
      P.rect(141, R - 14, 6, 3, "#8a8a94");
      P.rect(150, R - 3, 2, 3, "#26262c");
      const sw = Math.min(1, swing);
      p.front = sw > 0 ? { dx: L(0, 6, sw), dy: L(-8, -4, sw) } : { dx: 0, dy: -8 };
      p.back = { dx: -1, dy: -7 };
      return {
        hideCar: !0,
        after: () => {
          const h = Eo(p, p.front.dx, p.front.dy),
            ang = L(-2.2, 0.1, sw);
          P.thick(h.x, h.y, h.x + Math.cos(ang) * 11 * p.dir, h.y + Math.sin(ang) * 11, "#c9a36b");
          if (bx !== null) {
            P.rect(Math.round(bx) - 1, Math.round(by) - 1, 3, 3, "#f2efe6");
            P.px(Math.round(bx), Math.round(by), "#e0443a");
          }
          txt && ll(P, txt, p.x - 14, R - 50, txt === "STRIKE" ? "#ff3b3b" : "#ff9a55");
        },
      };
    },
  };
  Object.assign(js, { s_bb: bb, s_hk: hk, s_fb: fb, s_base: base });
})();

export { ah as Buddy, Ip as Painter, Ap as applyTheme, $p as themeCanvas, vi as THEMES, dbSportAct as sportAct };
