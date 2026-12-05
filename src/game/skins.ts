// Cosmetic-only character skins. Pure pixel painters: no DOM, no sim imports, no Math.random,
// so they can be unit-tested and previewed anywhere. The renderer turns a Grid into a canvas.
// Skins never touch the deterministic sim (hitbox and physics are identical for every skin).

export type SkinId = "dream" | "batoot" | "dreambot" | "shawarma" | "mohammed" | "mizix";
export type PoseState = "idle" | "run" | "air" | "dash" | "attack";

export interface Pose {
  st: PoseState;
  /** animation phase: idle/run/attack 0-3, air 0 (rising) / 1 (falling), dash 0 */
  ph: number;
}

export const SKIN_PX = 24;
export const SKIN_STORAGE_KEY = "xdm-skin";

export class Grid {
  readonly d: (string | null)[];

  constructor(
    readonly w = SKIN_PX,
    readonly h = SKIN_PX,
  ) {
    this.d = new Array<string | null>(w * h).fill(null);
  }

  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.d[y * this.w + x] ?? null;
  }

  set(x: number, y: number, c: string | null) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.d[iy * this.w + ix] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: string | null) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  /** Filled ellipse with optional top-left highlight and bottom-right shade colors. */
  ellipse(cx: number, cy: number, rx: number, ry: number, base: string, hi?: string, lo?: string) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        let c = base;
        if (hi && -nx * 0.55 - ny * 0.8 > 0.5) c = hi;
        else if (lo && nx * 0.5 + ny * 0.8 > 0.55) c = lo;
        this.set(x, y, c);
      }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    let ax = Math.round(x0);
    let ay = Math.round(y0);
    const bx = Math.round(x1);
    const by = Math.round(y1);
    const dx = Math.abs(bx - ax);
    const dy = -Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1;
    const sy = ay < by ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 200; guard++) {
      this.set(ax, ay, c);
      if (ax === bx && ay === by) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ax += sx;
      }
      if (e2 <= dx) {
        err += dx;
        ay += sy;
      }
    }
  }

  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: string) {
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(ay, by, cy)));
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area === 0) return;
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
        const w1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) this.set(x, y, c);
      }
  }

  /** 1px outline around every opaque pixel (4-neighbourhood). */
  outline(c: string) {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== null) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
      }
    for (const i of add) this.d[i] = c;
  }

  opaqueCount(): number {
    let n = 0;
    for (const c of this.d) if (c !== null) n++;
    return n;
  }
}

function noise(x: number, y: number, ph: number): number {
  let h = (x * 374761393 + y * 668265263 + ph * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ───────────────────────── بطوط ─────────────────────────
function paintBatoot(g: Grid, { st, ph }: Pose) {
  const Y = "#ffd60a";
  const Yh = "#fff27a";
  const Yl = "#e39a00";
  const O = "#ff7a1a";
  const Oh = "#ffb15e";
  const Ol = "#c8480a";
  const K = "#2a1208";
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const bob = st === "idle" && (ph === 1 || ph === 2) ? 1 : 0;
  const lift = (n: number) => (run && ph === n ? 1 : 0) + (air ? 1 : 0);
  // waddling webbed feet
  g.ellipse(8.5, 21.4 - lift(1), 3.3, 1.5, O, Oh, Ol);
  g.ellipse(15.5, 21.4 - lift(3), 3.3, 1.5, O, Oh, Ol);
  // body + head
  g.ellipse(12, 15.6, 8, 5.4, Y, Yh, Yl);
  // waving hand (the big orange glove)
  const wave = (st === "idle" && ph >= 2) || air;
  const hy = wave ? 10.5 + (ph % 2) : run ? 16 - (ph % 2) : 16.5;
  g.ellipse(wave ? 3.6 : 5.4, hy, 2.4, 3.1, O, Oh, Ol);
  g.ellipse(12, 8.8 + bob, 8.2, 6.6, Y, Yh, Yl);
  // blush
  g.rect(7, 11 + bob, 2, 1, "#ff9a4a");
  // brows: thick near brow, winking far eye
  g.rect(13, 4 + bob, 5, 1, K);
  g.rect(14, 3 + bob, 4, 1, K);
  g.rect(6, 4 + bob, 3, 1, K);
  g.rect(5, 5 + bob, 2, 1, K);
  // near eye (blinks in idle frame 1)
  if (st === "idle" && ph === 1) {
    g.rect(13, 8 + bob, 4, 1, K);
  } else {
    g.ellipse(15, 7.5 + bob, 2.7, 2.9, "#ffffff");
    g.rect(15, 6 + bob, 2, 3, K);
    g.set(16, 6 + bob, "#ffffff");
  }
  // far eye: wink
  g.set(6, 8 + bob, K);
  g.set(7, 7 + bob, K);
  g.set(8, 7 + bob, K);
  g.set(9, 8 + bob, K);
  // big grinning beak
  g.ellipse(18, 11.2 + bob, 4.6, 2.3, O, Oh, Ol);
  g.ellipse(17.6, 13.6 + bob, 4.1, 1.8, O, undefined, Ol);
  g.rect(16, 11 + bob, 5, 1, "#ffffff");
  g.rect(15, 12 + bob, 7, 1, "#6a1006");
}

// ───────────────────────── دريم بوت ─────────────────────────
function paintDreamBot(g: Grid, { st, ph }: Pose) {
  const B = "#3b6bff";
  const Bh = "#8aa9ff";
  const Bl = "#1c3fb8";
  const Bd = "#142c8a";
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const bob = st === "idle" && (ph === 1 || ph === 3) ? 1 : 0;
  // flames licking up behind the bomb
  for (let x = 5; x <= 21; x++) {
    const t = (x - 5) / 16;
    const top = Math.round(15 - 12 * Math.pow(Math.sin(Math.PI * t), 0.75) + 1.6 * Math.sin(x * 1.1 + ph * 1.7) - (air ? 1 : 0));
    for (let y = Math.max(1, top); y <= 19; y++) {
      const d = y - top;
      g.set(x, y, d < 2 ? "#ff3d1a" : d < 5 ? "#ff8a1a" : "#ffd84a");
    }
  }
  g.ellipse(12, 15.2 + bob, 8.6, 6.4, B, Bh, Bl);
  // bomb cap + fuse
  g.rect(9, 7 + bob, 6, 3, Bd);
  g.rect(10, 6 + bob, 4, 1, B);
  const fuse: [number, number][] = [
    [9, 6],
    [8, 5],
    [7, 4],
    [6, 4],
    [5, 3],
  ];
  for (const [fx, fy] of fuse) g.set(fx, fy + bob, "#f6e9d2");
  g.rect(2, 2 + bob, 3, 2, "#ff5a2a");
  g.set(2, 2 + bob, "#ffd84a");
  // angry eyes
  g.rect(7, 13 + bob, 4, 1, "#ff9a3a");
  g.rect(8, 14 + bob, 3, 1, "#ff5a1a");
  g.line(7, 12 + bob, 10, 13 + bob, "#10205f");
  g.rect(14, 13 + bob, 4, 1, "#ff9a3a");
  g.rect(14, 14 + bob, 3, 1, "#ff5a1a");
  g.line(17, 12 + bob, 14, 13 + bob, "#10205f");
  // scar over the right eye
  g.line(15, 11 + bob, 18, 15 + bob, "#ffe7c2");
  g.line(18, 11 + bob, 15, 15 + bob, "#ffe7c2");
  // fiery beard
  for (let x = 8; x <= 16; x++) {
    const h = 2 + Math.round(1.4 * Math.sin(x * 1.3 + ph * 1.6));
    for (let y = 17; y < 17 + h; y++) g.set(x, y + bob, y === 17 ? "#ffd84a" : "#ff8a1a");
  }
  // stub feet
  const s1 = run ? [0, 1, 0, -1][ph] ?? 0 : 0;
  g.rect(8 + s1, 22, 4, 1, Bd);
  g.rect(13 - s1, 22, 4, 1, Bd);
}

// ───────────────────────── شاورما جيمر (المطوّر) ─────────────────────────
function paintShawarma(g: Grid, { st, ph }: Pose) {
  const S = "#ffd9c2";
  const Sh = "#fff0e6";
  const Sl = "#e8b79c";
  const H = "#fdfdff";
  const Hh = "#ffffff";
  const Hl = "#c4c9ee";
  const N = "#1c2340";
  const Nh = "#34407a";
  const Nl = "#10152a";
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const bob = st === "idle" && (ph === 1 || ph === 3) ? 1 : 0;
  const sway = Math.round(Math.sin(ph * 1.6));
  // legs
  const a = run ? [-1, 0, 1, 0][ph] ?? 0 : 0;
  const ly = air ? 18 : 19;
  g.rect(8 + a, ly, 3, 22 - ly, N);
  g.rect(13 - a, ly, 3, 22 - ly, N);
  g.rect(8 + a, 22, 3, 1, "#e8eaff");
  g.rect(13 - a, 22, 3, 1, "#e8eaff");
  // body
  g.ellipse(12, 16.4 + bob, 6.3, 4.4, N, Nh, Nl);
  g.rect(10, 12 + bob, 5, 2, "#46528f");
  // back arm swings while running
  g.ellipse(7.3, 16.6 + bob + (run ? [0, -1, 0, 1][ph] ?? 0 : 0), 1.6, 2.6, N, Nh, Nl);
  // head
  g.ellipse(13, 9.6 + bob, 5.6, 5.4, S, Sh, Sl);
  // spiky white hair (hairline keeps the face visible)
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const nx = (x + 0.5 - 11.5) / 8;
      const ny = (y + 0.5 - (6 + bob)) / 5.2;
      if (nx * nx + ny * ny > 1) continue;
      const cut = (x < 9 ? 10 : x < 12 ? 8 : 7) + bob;
      if (y > cut) continue;
      g.set(x, y, y <= 2 + bob ? Hh : y >= cut - 1 ? Hl : H);
    }
  const spikes: [number, number, number, number, number, number][] = [
    [3, 8, 6, 4, 1, 6],
    [5, 4, 9, 2, 4, 1],
    [9, 3, 13, 2, 9, 1],
    [13, 2, 17, 3, 16, 1],
    [16, 4, 19, 6, 21, 4],
  ];
  for (const [x0, y0, x1, y1, tx, ty] of spikes) g.tri(x0, y0 + bob, x1, y1 + bob, tx + sway, Math.max(1, ty), H);
  // round blue lens over the eye
  g.ellipse(15.6, 10 + bob, 1.9, 2.8, "#2036b0", "#6c7bff");
  g.set(15, 9 + bob, "#b9c4ff");
  // nose + wide grin
  g.set(18, 11 + bob, Sl);
  g.set(13, 12 + bob, "#7a3b2a");
  g.set(19, 12 + bob, "#7a3b2a");
  g.rect(14, 13 + bob, 5, 1, "#ffffff");
  g.rect(14, 14 + bob, 5, 1, "#b8704f");
  // whisper hand in idle frames 2-3
  if (st === "idle" && ph >= 2) g.ellipse(18.8, 13.4 + bob, 2, 2.3, S, Sh, Sl);
}

// ───────────────────────── محمد ص ─────────────────────────
function paintMohammed(g: Grid, { st, ph }: Pose) {
  const P = "#2a1650";
  const Pf = "#3d2275";
  const Pe = "#b04dff";
  const G = "#ff4fd8";
  const hv = st === "idle" ? [0, -1, 0, 1][ph] ?? 0 : st === "run" ? (ph % 2 ? -1 : 0) : 0;
  // thruster flame (anchored to the bottom so the hover bob stretches it)
  const flameTop = 18 + hv;
  g.rect(9, 17 + hv, 6, 1, "#140a2a");
  for (let y = flameTop; y <= 22; y++) {
    const half = Math.max(1 + (ph % 2), 3 - Math.floor((y - flameTop) * 0.5));
    for (let x = 12 - half; x < 12 + half; x++) {
      const core = Math.abs(x + 0.5 - 12) < 1;
      g.set(x, y, y - flameTop > 2 ? Pe : core ? "#ffffff" : G);
    }
  }
  // shoulder cannons
  g.rect(1, 11 + hv, 4, 3, Pf);
  g.rect(19, 11 + hv, 4, 3, Pf);
  g.set(1, 12 + hv, G);
  g.set(22, 12 + hv, G);
  // body + glowing core
  g.rect(7, 10 + hv, 10, 7, P);
  g.rect(8, 11 + hv, 8, 5, Pf);
  g.ellipse(12, 13.5 + hv, 2.2, 2.2, G);
  g.rect(12, 13 + hv, ph % 2 ? 2 : 1, ph % 2 ? 2 : 1, "#ffffff");
  g.rect(8, 16 + hv, 8, 1, Pe);
  // head: glitchy neon screen
  g.rect(5, 2 + hv, 14, 8, P);
  g.rect(5, 2 + hv, 14, 1, Pe);
  const shades = ["#ffeaff", "#f4c9ff", "#e07cff", "#b04dff"];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 10; x++) {
      const n = noise(x, y, ph);
      g.set(7 + x, 4 + hv + y, shades[Math.floor(n * n * 4)] ?? "#f4c9ff");
    }
  g.rect(7, 4 + hv + (ph % 5), 10, 1, "#ffffff");
  // antenna horns
  g.rect(4, 1 + hv, 2, 2, Pf);
  g.rect(18, 1 + hv, 2, 2, Pf);
}

// ───────────────────────── ميزيكس ─────────────────────────
function paintMizix(g: Grid, { st, ph }: Pose) {
  const M = "#ecebf2";
  const Mh = "#ffffff";
  const Ml = "#b4b3c4";
  const K = "#0b0a12";
  const C = "#b8434f";
  const Ch = "#dc6470";
  const Cl = "#8a2a38";
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const bob = st === "idle" && (ph === 1 || ph === 2) ? 1 : 0;
  const flut = [0, 1, 2, 1][ph] ?? 0;
  // cloak tail streaming behind while moving
  if (run || air) g.tri(7, 13, 7, 19, 1, 16 + ([-1, 0, 1, 0][ph] ?? 0), C);
  // legs
  const a = run ? [-1, 0, 1, 0][ph] ?? 0 : 0;
  g.rect(9 + a, 21, 2, 2, K);
  g.rect(14 - a, 21, 2, 2, K);
  // cloak with a fluttering scalloped hem
  g.ellipse(12, 16.4 + bob, 7.6, 5.3, C, Ch, Cl);
  for (let x = 4; x <= 20; x++) {
    const hem = 20 + ((x + flut) % 3 === 0 ? 0 : 1) + bob;
    for (let y = hem + 1; y < 23; y++) if (y !== 22 || x < 9 || x > 15) g.set(x, y, null);
  }
  // little hands and the white flower
  g.ellipse(9.4, 17.6 + bob, 1.4, 1.6, M, Mh, Ml);
  g.ellipse(14.6, 17.6 + bob, 1.4, 1.6, M, Mh, Ml);
  g.set(12, 16 + bob, "#ffffff");
  g.set(11, 17 + bob, "#ffffff");
  g.set(13, 17 + bob, "#ffffff");
  g.set(12, 18 + bob, "#ffffff");
  g.set(11, 16 + bob, "#dfe8ff");
  g.set(13, 16 + bob, "#dfe8ff");
  g.set(12, 17 + bob, "#ffe28a");
  // pale horned mask
  g.tri(8, 5 + bob, 11, 5 + bob, 7, 1, M);
  g.tri(14, 5 + bob, 17, 5 + bob, 18, 1, M);
  g.ellipse(12.5, 9.2 + bob, 4.5, 5.6, M, Mh, Ml);
  g.ellipse(11.2, 10.6 + bob, 1.3, 2.1, K);
  g.ellipse(15, 10.6 + bob, 1.3, 2.1, K);
  // drifting dark specks
  for (let i = 0; i < 3; i++) {
    const ang = ph * 0.5 + i * 2.1;
    const x = Math.min(21, Math.max(2, 12 + Math.cos(ang) * 10));
    const y = Math.min(20, Math.max(2, 11 + Math.sin(ang) * 8));
    g.rect(x, y, i === 0 ? 2 : 1, i === 0 ? 2 : 1, K);
  }
}

export interface SkinFx {
  dust: string[];
  dash: string[];
  boom: string[];
  die: string[];
  /** tint for the dash afterimage */
  ghost: string;
  /** colour of the double-jump-ready spark and menu highlights */
  accent: string;
  /** optional ambient particles that trail the character */
  ambient?: { colors: string[]; every: number };
}

export interface SkinDef {
  id: SkinId;
  /** Arabic display name = the follower's account name */
  name: string;
  tag: string;
  outline: string;
  fx: SkinFx;
  /** undefined for the original character (the renderer keeps its hand-built sprite) */
  paint?: (g: Grid, pose: Pose) => void;
}

export const DEFAULT_SKIN: SkinId = "dream";

export const SKINS: readonly SkinDef[] = [
  {
    id: "dream",
    name: "اكس دريم",
    tag: "الأساسية",
    outline: "#07060d",
    fx: {
      dust: ["#f6d79c", "#e3b878", "#c79a66"],
      dash: ["#ffb347", "#ff6b1a", "#ffe066"],
      boom: ["#ff6b1a", "#ffe066", "#ff3d3d", "#fff3c4"],
      die: ["#15141e", "#ff6b1a", "#ffe066", "#2f6bff"],
      ghost: "#ff8a3d",
      accent: "#ffb347",
    },
  },
  {
    id: "batoot",
    name: "بطوط",
    tag: "متابع",
    outline: "#3a1805",
    paint: paintBatoot,
    fx: {
      dust: ["#fff27a", "#ffd60a", "#ffffff"],
      dash: ["#7be0ff", "#ffd60a", "#ffffff"],
      boom: ["#ffd60a", "#ff7a1a", "#7be0ff", "#ffffff"],
      die: ["#2a1208", "#ffd60a", "#ff7a1a"],
      ghost: "#5ad8ff",
      accent: "#ffd60a",
    },
  },
  {
    id: "dreambot",
    name: "دريم بوت",
    tag: "بوت الشات",
    outline: "#10173f",
    paint: paintDreamBot,
    fx: {
      dust: ["#ff8a1a", "#ffd84a", "#ff3d1a"],
      dash: ["#ff3d1a", "#ffd84a", "#ff8a1a"],
      boom: ["#ff3d1a", "#ffd84a", "#3b6bff", "#ffffff"],
      die: ["#3b6bff", "#ff8a1a", "#ffd84a"],
      ghost: "#ff5a1a",
      accent: "#ff8a1a",
      ambient: { colors: ["#ff8a1a", "#ffd84a", "#ff3d1a"], every: 4 },
    },
  },
  {
    id: "shawarma",
    name: "شاورما جيمر",
    tag: "المطوّر",
    outline: "#0b1030",
    paint: paintShawarma,
    fx: {
      dust: ["#ffffff", "#c4c9ee", "#6c7bff"],
      dash: ["#6c7bff", "#ffffff", "#1f2a8a"],
      boom: ["#6c7bff", "#ffffff", "#ff4fd8", "#7cf2ff"],
      die: ["#1c2340", "#ffffff", "#6c7bff"],
      ghost: "#7a8cff",
      accent: "#6c7bff",
    },
  },
  {
    id: "mohammed",
    name: "محمد ص",
    tag: "متابع",
    outline: "#120826",
    paint: paintMohammed,
    fx: {
      dust: ["#b04dff", "#ff4fd8", "#ffeaff"],
      dash: ["#ff4fd8", "#b04dff", "#ffffff"],
      boom: ["#ff4fd8", "#b04dff", "#ff8a1a", "#ffffff"],
      die: ["#2a1650", "#ff4fd8", "#b04dff"],
      ghost: "#c46bff",
      accent: "#ff4fd8",
      ambient: { colors: ["#ff4fd8", "#b04dff", "#ffeaff"], every: 5 },
    },
  },
  {
    id: "mizix",
    name: "ميزيكس",
    tag: "متابع",
    outline: "#14101c",
    paint: paintMizix,
    fx: {
      dust: ["#ecebf2", "#b4b3c4", "#dc6470"],
      dash: ["#dc6470", "#ffffff", "#14101c"],
      boom: ["#dc6470", "#ffffff", "#14101c", "#ffe28a"],
      die: ["#14101c", "#dc6470", "#ffffff"],
      ghost: "#ff6b7a",
      accent: "#dc6470",
      ambient: { colors: ["#14101c", "#ecebf2"], every: 6 },
    },
  },
];

export function isSkinId(v: unknown): v is SkinId {
  return typeof v === "string" && SKINS.some((s) => s.id === v);
}

export function skinById(id: string | null | undefined): SkinDef {
  return SKINS.find((s) => s.id === id) ?? (SKINS[0] as SkinDef);
}

/** Paint one animation frame of a skin (null for the original character). */
export function paintSkin(def: SkinDef, pose: Pose): Grid | null {
  if (!def.paint) return null;
  const g = new Grid();
  def.paint(g, pose);
  g.outline(def.outline);
  return g;
}

export function poseKey(id: SkinId, pose: Pose): string {
  return `${id}:${pose.st}:${pose.ph}`;
}

/** Animation phase for a pose given the renderer's frame counter. */
export function phaseFor(st: PoseState, t: number, vy = 0): number {
  switch (st) {
    case "attack":
      return Math.floor(t / 3) % 4;
    case "idle":
      return Math.floor(t / 14) % 4;
    case "run":
      return Math.floor(t / 5) % 4;
    case "air":
      return vy < 0 ? 0 : 1;
    default:
      return 0;
  }
}
