// Cosmetic-only character skins. Pure pixel painters: no DOM, no sim imports, no Math.random,
// so they can be unit-tested and previewed anywhere. The renderer turns a Grid into a canvas.
// Skins never touch the deterministic sim (hitbox and physics are identical for every skin).

export type SkinId = "dream" | "batoot" | "dreambot" | "shawarma" | "mohammed" | "mizix" | "kemo" | "gold" | "shadow";
export const POSE_STATES = ["idle", "run", "air", "dash", "attack", "crouch", "slide", "wallslide", "walljump", "jump", "doublejump", "fall", "land", "brake", "spring", "zipline", "charge", "finisher", "ranged"] as const;
export type PoseState = typeof POSE_STATES[number];

export interface Pose {
  st: PoseState;
  /** Eight animation phases; air 0-3 rises and 4-7 falls. Cosmetic only. */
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

// The original masked character keeps its dark hood, amber eyes and blue hoodie.
interface DreamPalette { suit: string; suitHi: string; suitLo: string; hood: string; hoodHi: string; hoodLo: string; face: string; eye: string; eyeHi: string; eyeMid: string; boot: string; sole: string; trim: string }
const DREAM_BLUE: DreamPalette = { suit: "#2f6bff", suitHi: "#6f9bff", suitLo: "#1d48c4", hood: "#15141e", hoodHi: "#393849", hoodLo: "#0d0c14", face: "#0b0b13", eye: "#ff8a1a", eyeHi: "#ffe196", eyeMid: "#ffb347", boot: "#0c173a", sole: "#9dbaff", trim: "#696780" };
/** Good-ending reward: the same hero in warm gold with bright eyes. */
const DREAM_GOLD: DreamPalette = { suit: "#f2b632", suitHi: "#ffe58a", suitLo: "#b9781a", hood: "#fff3c9", hoodHi: "#ffffff", hoodLo: "#e0b866", face: "#6b4a12", eye: "#ffffff", eyeHi: "#ffffff", eyeMid: "#fff3a8", boot: "#7a4c0c", sole: "#ffe58a", trim: "#ffd45c" };
/** Bad-ending reward: near-black with a violet rim and burning eyes. */
const DREAM_SHADOW: DreamPalette = { suit: "#1b1326", suitHi: "#7c3aed", suitLo: "#0b0812", hood: "#0e0b16", hoodHi: "#5b2fa8", hoodLo: "#050409", face: "#020203", eye: "#ff3b1f", eyeHi: "#ffb347", eyeMid: "#ff6a1a", boot: "#050409", sole: "#7c3aed", trim: "#a855f7" };
const paintDream = (g: Grid, pose: Pose) => paintDreamWith(g, pose, DREAM_BLUE);
const paintDreamGold = (g: Grid, pose: Pose) => paintDreamWith(g, pose, DREAM_GOLD);
const paintDreamShadow = (g: Grid, pose: Pose) => paintDreamWith(g, pose, DREAM_SHADOW);
function paintDreamWith(g: Grid, { st, ph }: Pose, C: DreamPalette) {
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const bob = st === "idle" && ph % 2 === 1 ? 1 : 0;
  const stride = run ? [-2, 0, 2, 0][ph] ?? 0 : 0;
  const blue = C.suit;
  const dark = C.hood;
  g.rect(7 + stride, air ? 20 : 21, 4, 2, C.boot);
  g.rect(14 - stride, air ? 20 : 21, 4, 2, C.boot);
  g.rect(7 + stride, 22, 4, 1, C.sole);
  g.rect(14 - stride, 22, 4, 1, C.sole);
  g.ellipse(12, 17 + bob, 8.2, 4.8, blue, C.suitHi, C.suitLo);
  g.ellipse(12, 9.5 + bob, 9, 8.5, dark, C.hoodHi, C.hoodLo);
  g.ellipse(13, 10.5 + bob, 6.3, 5.8, C.face);
  g.line(5, 6 + bob, 7, 3 + bob, C.trim);
  g.set(8, 3 + bob, C.trim);
  for (const x of [10, 15]) {
    g.rect(x, 7 + bob, 3, 4, C.eye);
    g.rect(x, 7 + bob, 3, 1, C.eyeHi);
    g.rect(x + 1, 8 + bob, 2, 2, C.eyeMid);
    if (st === "idle" && ph === 3) g.rect(x, 7 + bob, 3, 3, C.face);
  }
  g.line(9, 12 + bob, 18, 12 + bob, "#ffffff");
  g.rect(11, 13 + bob, 6, 1, "#d9d9e6");
  g.set(12, 12 + bob, "#77738e");
  g.set(15, 12 + bob, "#77738e");
  g.line(9, 18, 12, 20, "#ffffff");
  g.line(12, 18, 9, 20, "#ffffff");
  g.line(14, 18, 16, 18, "#dfe8ff");
  const handY = air ? 13 : run ? 17 + stride : 18;
  g.ellipse(4, handY, 2, 2.5, blue, C.suitHi, C.suitLo);
  g.ellipse(st === "attack" ? 21 : 20, st === "attack" ? 15 + ph % 2 : 34 - handY, 2, 2.5, blue, C.suitHi, C.suitLo);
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
  // Broad front-facing bill and toothy smile from the original avatar.
  g.ellipse(12.8, 12.8 + bob, 6.1, 3.5, "#ba3a05", O, Ol);
  g.ellipse(12.4, 11 + bob, 6.8, 2.3, O, Oh, Ol);
  g.rect(10, 13 + bob, 7, 1, "#ffffff");
  g.rect(11, 14 + bob, 5, 1, "#fff2dc");
  g.line(8, 10 + bob, 10, 9 + bob, Yl);
  // Signature orange peace-sign glove, raised while idle or jumping.
  const gy = wave ? 14 + ph % 2 : st === "attack" ? 13 : 18;
  g.ellipse(20, gy, 2.1, 2.5, O, Oh, Ol);
  if (wave || st === "attack") {
    g.line(19, gy - 1, 18, gy - 5, Oh);
    g.line(21, gy - 1, 22, gy - 5, O);
  }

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
  g.line(15, 11 + bob, 17, 16 + bob, "#ff8a1a");
  g.set(16, 13 + bob, "#fff0bd");
  g.set(8, 13 + bob, "#fff0bd");
  g.line(6, 11 + bob, 8, 9 + bob, "#c6dcff");
  g.set(7, 10 + bob, "#ffffff");
  // fiery beard
  for (let x = 8; x <= 16; x++) {
    const h = 2 + Math.round(1.4 * Math.sin(x * 1.3 + ph * 1.6));
    for (let y = 17; y < 17 + h; y++) g.set(x, y + bob, y === 17 ? "#ffd84a" : "#ff8a1a");
  }
  // Flame tongues flare sideways during the strike.
  if (st === "attack") {
    g.tri(18, 13, 18, 18, 23, 13 + ph, "#ff8a1a");
    g.tri(18, 14, 18, 17, 22, 14 + ph, "#ffe36b");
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
  g.ellipse(15.6, 9.8 + bob, 2.4, 3.3, "#18234e", "#506aa6", "#0c1332");
  g.line(15, 8 + bob, 14, 11 + bob, "#637eb8");
  g.line(13, 9 + bob, 10, 8 + bob, "#11182e");
  // nose + wide grin
  g.set(18, 11 + bob, Sl);
  g.set(13, 12 + bob, "#7a3b2a");
  g.set(19, 12 + bob, "#7a3b2a");
  g.rect(14, 13 + bob, 5, 1, "#ffffff");
  g.rect(14, 14 + bob, 5, 1, "#b8704f");
  g.line(9, 16 + bob, 10, 19 + bob, Nh);
  // Whisper pose, counter-swinging running hand and an extended palm strike.
  const hx = st === "attack" ? 21 : 19;
  const hy = st === "attack" ? 12 + ph : st === "idle" && ph >= 2 ? 13 : air ? 12 : 17 - a;
  g.ellipse(hx - 1, hy + 2 + bob, 2, 2.4, N, Nh, Nl);
  g.ellipse(hx, hy + bob, 1.7, 2.2, S, Sh, Sl);
  if (st === "idle" && ph >= 2) g.line(19, 11 + bob, 20, 13 + bob, Sh);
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
  // Armoured forearms and the two smaller shoulder screens.
  const arm = st === "attack" ? -3 : st === "run" ? (ph % 2 ? -1 : 1) : 0;
  g.rect(2, 14 + hv - arm, 4, 4, P);
  g.rect(18, 14 + hv + arm, 4, 4, P);
  g.rect(2, 15 + hv - arm, 3, 1, Pe);
  g.rect(19, 15 + hv + arm, 3, 1, Pe);
  // shoulder cannons
  g.rect(1, 11 + hv, 4, 3, Pf);
  g.rect(19, 11 + hv, 4, 3, Pf);
  g.rect(2, 11 + hv, 2, 2, "#e07cff");
  g.rect(20, 11 + hv, 2, 2, "#f4c9ff");
  g.set(2, 11 + hv, "#ffffff");
  g.set(20, 12 + hv, Pe);
  // body + glowing core
  g.rect(7, 10 + hv, 10, 7, P);
  g.rect(8, 11 + hv, 8, 5, Pf);
  g.ellipse(12, 13.5 + hv, 2.2, 2.2, G);
  g.rect(12, 13 + hv, ph % 2 ? 2 : 1, ph % 2 ? 2 : 1, "#ffffff");
  g.rect(8, 16 + hv, 8, 1, Pe);
  g.set(10, 12 + hv, "#ffeaff");
  g.set(14, 15 + hv, "#7a2bc4");
  if (st === "attack") {
    g.line(18, 14 + hv + arm, 22, 10 + ph, "#ffeaff");
    g.line(19, 13 + hv + arm, 22, 12 + ph, Pe);
  }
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
  g.tri(7, 7 + bob, 11, 6 + bob, 6, 1, M);
  g.tri(14, 6 + bob, 18, 7 + bob, 19, 1, M);
  g.line(6, 1, 7, 5 + bob, Mh);
  g.line(18, 2, 17, 6 + bob, Ml);
  g.ellipse(12.5, 9.2 + bob, 5.3, 5.9, M, Mh, Ml);
  g.ellipse(10.2, 11 + bob, 1.5, 2.3, K);
  g.ellipse(15.3, 11 + bob, 1.5, 2.3, K);
  g.line(7, 15 + bob, 11, 19 + bob, Cl);
  g.line(17, 15 + bob, 19, 18 + bob, Ch);
  if (st === "attack") {
    // The nail comes out from under the cloak, rather than a static pose.
    g.line(16, 17 + bob, 21, 13 + ph, "#858294");
    g.line(17, 16 + bob, 22, 12 + ph, Mh);
  }
  // drifting dark specks
  for (let i = 0; i < 3; i++) {
    const ang = ph * 0.5 + i * 2.1;
    const x = Math.min(21, Math.max(2, 12 + Math.cos(ang) * 10));
    const y = Math.min(20, Math.max(2, 11 + Math.sin(ang) * 8));
    g.rect(x, y, i === 0 ? 2 : 1, i === 0 ? 2 : 1, K);
  }
}

// ───────────────────────── كيمو ─────────────────────────
// Reference: tousled black hair, short beard, navy K3MO streamer shirt.
function paintKemo(g: Grid, { st, ph }: Pose) {
  const skin = "#d8a16c";
  const skinHi = "#efbe88";
  const skinLo = "#ac734b";
  const hair = "#171713";
  const hairHi = "#39352b";
  const navy = "#14234d";
  const navyHi = "#253963";
  const navyLo = "#0c1534";
  const cyan = "#08b5e3";
  const run = st === "run";
  const air = st === "air" || st === "dash";
  const attack = st === "attack";
  const bob = st === "idle" && (ph === 1 || ph === 2) ? 1 : 0;
  const stride = run ? [-1, 0, 1, 0][ph] ?? 0 : 0;
  const swing = run ? [1, 0, -1, 0][ph] ?? 0 : 0;
  const legY = air ? 19 : 20;
  // Jeans and alternating steps, tucked up when airborne.
  g.rect(8 + stride, legY, 3, 23 - legY, navyLo);
  g.rect(14 - stride, legY, 3, 23 - legY, navyLo);
  g.rect(7 + stride, 22, 4, 1, "#e4eaf1");
  g.rect(14 - stride, 22, 4, 1, "#e4eaf1");
  g.ellipse(12, 17 + bob, 6.5, 4.5, navy, navyHi, navyLo);
  g.rect(10, 12 + bob, 4, 2, skin);
  // Short sleeves and hands swing independently of the body.
  g.ellipse(6, 16 + bob + swing, 2, 2.5, navy, navyHi, navyLo);
  g.ellipse(5.5, (air ? 13 : 19) + bob + swing, 1.5, 2, skin, skinHi, skinLo);
  const handX = attack ? 20 + (ph % 2) : air ? 19 : 18;
  const handY = attack ? 15 + (ph % 2) : air ? 12 : 19 - swing;
  g.line(17, 15 + bob, handX - 1, handY + bob, navyHi);
  g.ellipse(handX, handY + bob, 1.5, 2, skin, skinHi, skinLo);
  // White K / MO marks around the cyan 3 from the reference shirt.
  g.rect(8, 16 + bob, 1, 3, "#f5f7fb");
  g.set(9, 16 + bob, "#f5f7fb");
  g.set(9, 18 + bob, "#f5f7fb");
  g.rect(10, 16 + bob, 3, 1, cyan);
  g.rect(11, 17 + bob, 2, 1, cyan);
  g.rect(10, 18 + bob, 3, 1, cyan);
  g.rect(14, 16 + bob, 1, 3, "#f5f7fb");
  g.rect(16, 16 + bob, 1, 3, "#f5f7fb");
  g.set(15, 17 + bob, "#f5f7fb");
  // Warm face, ears, and the close-cropped beard.
  g.ellipse(12, 7.5 + bob, 5.7, 5.8, skin, skinHi, skinLo);
  g.ellipse(6.5, 8.5 + bob, 1.3, 1.9, skin, skinHi, skinLo);
  g.ellipse(17.5, 8.5 + bob, 1.3, 1.9, skin, skinHi, skinLo);
  g.ellipse(12, 10.5 + bob, 4.6, 3, hair, hairHi);
  g.ellipse(12, 10 + bob, 2.6, 1.6, skin, skinHi, skinLo);
  g.rect(10, 10 + bob, 4, 1, hairHi);
  g.rect(11, 11 + bob, 2, 1, skinLo);
  // Messy fringe leaves the eyes visible, with brown highlights.
  g.ellipse(12, 4 + bob, 6.4, 3.5, hair, hairHi);
  g.tri(6, 3 + bob, 10, 3 + bob, 7, 7 + bob, hair);
  g.tri(10, 2 + bob, 13, 3 + bob, 11, 6 + bob, hair);
  g.tri(14, 2 + bob, 17, 4 + bob, 17, 7 + bob, hair);
  g.line(8, 3 + bob, 10, 1 + bob, hairHi);
  g.line(14, 2 + bob, 16, 4 + bob, hairHi);
  g.line(8, 6 + bob, 10, 6 + bob, hair);
  g.line(14, 6 + bob, 16, 6 + bob, hair);
  if (st === "idle" && ph === 3) {
    g.rect(8, 8 + bob, 3, 1, hair);
    g.rect(14, 8 + bob, 3, 1, hair);
  } else {
    g.rect(8, 7 + bob, 3, 2, "#f5f7fb");
    g.rect(14, 7 + bob, 3, 2, "#f5f7fb");
    g.rect(10, 7 + bob, 1, 2, hair);
    g.rect(16, 7 + bob, 1, 2, hair);
  }
  g.set(12, 9 + bob, skinLo);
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
  /** Pure painter; legacy unpainted characters may use a renderer fallback. */
  paint?: (g: Grid, pose: Pose) => void;
  /** Reward skins: the final-boss ending that unlocks them. Cosmetic only. */
  requires?: "good" | "bad";
}

export const DEFAULT_SKIN: SkinId = "dream";

export const SKINS: readonly SkinDef[] = [
  {
    id: "dream",
    name: "اكس دريم",
    tag: "الأساسية",
    outline: "#07060d",
    paint: paintDream,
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
  {
    id: "kemo",
    name: "كيمو",
    tag: "أخو اكس دريم · استريمر",
    outline: "#070d1d",
    paint: paintKemo,
    fx: {
      dust: ["#08b5e3", "#e4eaf1", "#253963"],
      dash: ["#08b5e3", "#6be4ff", "#f5f7fb"],
      boom: ["#08b5e3", "#6be4ff", "#f5f7fb", "#d8a16c"],
      die: ["#14234d", "#08b5e3", "#d8a16c"],
      ghost: "#08b5e3",
      accent: "#08b5e3",
    },
  },
  {
    id: "gold",
    name: "اكس دريم الذهبي",
    tag: "النهاية الطيبة",
    outline: "#4a2c05",
    paint: paintDreamGold,
    requires: "good",
    fx: {
      dust: ["#fff3c9", "#ffd45c", "#f2b632"],
      dash: ["#ffffff", "#ffe58a", "#f2b632"],
      boom: ["#ffffff", "#ffe58a", "#f2b632", "#ff9d2e"],
      die: ["#fff3c9", "#f2b632", "#b9781a"],
      ghost: "#ffd45c",
      accent: "#ffd45c",
      ambient: { colors: ["#fff3c9", "#ffd45c"], every: 9 },
    },
  },
  {
    id: "shadow",
    name: "اكس دريم الأسود",
    tag: "نهاية الظل",
    outline: "#000000",
    paint: paintDreamShadow,
    requires: "bad",
    fx: {
      dust: ["#3b2a5c", "#1b1326", "#7c3aed"],
      dash: ["#a855f7", "#7c3aed", "#ff3b1f"],
      boom: ["#ff3b1f", "#a855f7", "#1b1326", "#ffb347"],
      die: ["#0e0b16", "#7c3aed", "#ff3b1f"],
      ghost: "#7c3aed",
      accent: "#a855f7",
      ambient: { colors: ["#7c3aed", "#1b1326"], every: 9 },
    },
  },
];
/** The cast without the two ending rewards: followers' characters shown as prisoners and in the credits. */
export const BASE_SKINS: readonly SkinDef[] = SKINS.filter(skin => !skin.requires);

export function isSkinId(v: unknown): v is SkinId {
  return typeof v === "string" && SKINS.some((s) => s.id === v);
}

export function skinById(id: string | null | undefined): SkinDef {
  return SKINS.find((s) => s.id === id) ?? (SKINS[0] as SkinDef);
}

type CombatBody = { lean: number; crouch: number; back: readonly [number, number]; front: readonly [number, number] };

/** Hand-authored body choreography: hands are rebuilt, not effects painted over the sprite. */
function combatBody(id: SkinId, st: PoseState, ph: number): CombatBody {
  const load = st === "charge";
  const release = st === "finisher";
  const effort = load ? Math.min(1, ph / 4) : release ? Math.max(0, 1 - ph / 7) : Math.max(0, 1 - ph / 6);
  const breath = load && ph >= 4 ? ph % 2 : 0;
  const n = (value: number) => Math.round(value);
  // Masked fighter: cupped hands at the hip -> two-handed palm thrust.
  if (id === "dream" || id === "gold" || id === "shadow") return { lean: n((load ? -2 : 3) * effort), crouch: n(effort * 2) + breath,
    back: load ? [n(10 - effort * 3), 18 + breath] : [n(9 + effort * 8), n(17 - effort * 2)],
    front: load ? [n(17 - effort * 4), 19 + breath] : [n(17 + effort * 5), n(17 - effort * 3)] };
  // Duck: deep squat, wings tucked -> sweeping wing flick.
  if (id === "batoot") return { lean: n((load ? -1 : 2) * effort), crouch: n(effort * 3) + breath,
    back: [n(6 - effort * 3), n(17 + (load ? 2 : -4) * effort)],
    front: load ? [12, 19 + breath] : [n(16 + effort * 6), n(18 - effort * 7)] };
  // Robot: elbows fold into chest -> mechanical forearm cannon extension.
  if (id === "dreambot") return { lean: n((load ? -1 : -2) * effort), crouch: breath,
    back: load ? [11, n(17 - effort * 2)] : [n(8 + effort * 7), 16],
    front: load ? [15, n(18 - effort * 3)] : [n(17 + effort * 5), 15] };
  // Shawarma: draws an arm above the shoulder -> overhand throw.
  if (id === "shawarma") return { lean: n((load ? -3 : 3) * effort), crouch: n(effort) + breath,
    back: [n(7 - effort * 3), n(18 - effort * 2)],
    front: load ? [n(17 - effort * 4), n(15 - effort * 6)] : [n(17 + effort * 5), n(17 - effort * 4)] };
  // Mohammed: crossed forearms -> wide open-handed cast.
  if (id === "mohammed") return { lean: n((load ? -1 : 2) * effort), crouch: n(effort * 2) + breath,
    back: load ? [16, n(18 - effort * 3)] : [n(7 - effort * 4), n(17 - effort * 3)],
    front: load ? [10, n(18 - effort * 3)] : [n(17 + effort * 5), n(17 - effort * 2)] };
  // Mizix: low side draw -> sharp sidearm snap.
  if (id === "mizix") return { lean: n((load ? -3 : 3) * effort), crouch: n(effort * 2) + breath,
    back: [n(7 - effort * 3), 18],
    front: load ? [n(17 - effort * 8), 20] : [n(17 + effort * 5), n(18 - effort)] };
  // Kemo: boxer guard -> shoulder-led straight release.
  return { lean: n((load ? -2 : 3) * effort), crouch: n(effort) + breath,
    back: [n(7 + effort * 3), n(18 - effort * 5)],
    front: load ? [n(17 - effort * 3), n(18 - effort * 6)] : [n(17 + effort * 5), n(18 - effort * 3)] };
}

/** Paint an action pose, then apply pixel-safe secondary motion. Never affects physics. */
export function paintSkin(def: SkinDef, pose: Pose): Grid | null {
  if (!def.paint) return null;
  const base = new Grid();
  const ph = ((pose.ph % 8) + 8) % 8;
  const st = pose.st;
  const airborne = ["wallslide", "walljump", "jump", "doublejump", "fall", "spring", "zipline"].includes(st);
  // The reward skins move exactly like the original hero.
  const style = def.requires ? 0 : SKINS.findIndex(skin => skin.id === def.id);
  const punch = [-2, -1, 2, 3, 2, 1, 0, 0][ph] ?? 0;
  const combat = st === "charge" || st === "finisher" || st === "ranged" ? combatBody(def.id, st, ph) : null;
  const low = st === "slide" || st === "crouch" || st === "land";
  def.paint(base, { st: combat ? "idle" : airborne ? "air" : low || st === "brake" ? "run" : st, ph: Math.floor(ph / 2) });
  const g = new Grid();
  for (let y = 0; y < base.h; y++) {
    for (let x = 0; x < base.w; x++) {
      const col = base.get(x, y);
      if (!col) continue;
      let dx = 0;
      let dy = 0;
      if (combat) {
        // Remove the original outer arms before repainting articulated limbs.
        if (y >= 14 && y <= 20 && (x < 6 || x > 18)) continue;
        dx = y < 20 ? combat.lean : x < 12 ? -Math.min(2, combat.crouch) : Math.min(2, combat.crouch);
        dy = y < 14 ? combat.crouch : y < 20 ? Math.round(combat.crouch * (20 - y) / 7) : 0;
      } else if (st === "slide") {
        // Low tackle: face stays upright, torso reclines and legs extend forward.
        if (y >= 20) continue;
        dx = y < 14 ? -4 : Math.round((y - 16) * 0.6) - 2;
        dy = y < 14 ? 9 + (ph === 0 ? -1 : 0) : Math.round((20 - y) * 0.45);
      } else if (st === "crouch" || st === "land") {
        const depth = st === "land" ? Math.max(0, 4 - Math.floor(ph / 2)) : 5;
        dy = y < 14 ? depth : y < 20 ? Math.round(depth * (20 - y) / 7) : 0;
        dx = y < 14 ? 1 : y >= 20 ? (x < 12 ? -2 : 2) : 0;
      } else if (st === "zipline") {
        // Body swings under both raised hands; legs trail behind the pulley.
        const sway = [-1, -1, 0, 1, 1, 1, 0, -1][ph] ?? 0;
        dx = y < 14 ? 1 : y >= 19 ? -3 + sway : sway;
        dy = y < 14 ? 2 : y >= 19 ? -2 : 1;
      } else if (st === "wallslide") {
        // Face toward the wall, lifted hands, bent trailing knee.
        dx = y < 14 ? 2 : y >= 20 ? -2 : 0;
        dy = y >= 20 ? -3 - ph % 2 : y < 14 ? ph % 2 : 0;
      } else if (st === "walljump") {
        dx = y < 14 ? 2 - Math.floor(ph / 3) : y >= 19 ? -3 + Math.floor(ph / 3) : 0;
        dy = y >= 19 ? -3 + Math.floor(ph / 3) : 0;
      } else if (st === "jump" || st === "doublejump" || st === "spring") {
        dy = y >= 19 ? -3 - (st === "doublejump" ? ph % 3 : 0) : y < 14 ? -(ph % 2) : 0;
        dx = y < 14 ? 1 : y >= 19 ? (x < 12 ? 1 : -1) : 0;
      } else if (st === "fall") {
        dy = y < 14 ? 1 : y >= 20 ? -(ph % 2) : 0;
        dx = y >= 19 ? (x < 12 ? -1 : 1) : 0;
      } else if (st === "brake") {
        dx = y < 15 ? -2 : y >= 20 ? (x < 12 ? -2 : 2) : -1;
        dy = y < 19 ? 1 + ph % 2 : 0;
      } else if (pose.st === "run") {
        // Contact, recoil, passing and airborne steps, with a forward lean.
        dx = y < 15 ? (ph === 1 || ph === 2 || ph === 5 || ph === 6 ? 1 : 0) : 0;
        dy = y < 20 && (ph === 2 || ph === 6) ? -1 : 0;
      } else if (pose.st === "air") {
        // Knees tuck on ascent and extend for landing; no frame changes the hitbox.
        dy = y > 19 && ph < 4 ? -2 : 0;
        dx = y < 14 ? (ph % 2) : 0;
      } else if (pose.st === "dash") {
        dx = Math.round((14 - y) / 6);
        dy = y < 20 ? 2 : 0;
      } else if (pose.st === "attack") {
        // Anticipation -> extension -> follow-through -> recovery.
        dx = y < 20 ? punch : 0;
        dy = y < 14 && style % 3 === 1 ? -Math.max(0, punch - 1) : 0;
      }
      g.set(Math.max(1, Math.min(22, x + dx)), Math.max(1, Math.min(22, y + dy)), col);
    }
  }
  const sleeve = base.get(7, 17) ?? base.get(12, 19) ?? def.outline;
  const hand = base.get(19, 18) ?? base.get(15, 17) ?? sleeve;
  const shoe = base.get(9, 22) ?? def.outline;
  if (st === "attack") {
    const hy = 15 + (style % 3 - 1) * Math.max(0, 3 - Math.abs(ph - 3));
    const hx = Math.min(22, 17 + punch);
    g.line(16, 17, hx, hy, sleeve);
    g.rect(hx - 1, hy - 1, 3, 3, hand);
    g.line(7, 16, 5 - Math.min(2, punch), 18, sleeve);
  } else if (combat) {
    const shoulderY = 16 + Math.floor(combat.crouch / 2);
    const arm = (shoulder: number, target: readonly [number, number], front: boolean) => {
      const hx = target[0], hy = target[1];
      const elbowX = Math.round((shoulder + hx) / 2) + (front ? 1 : -1);
      const elbowY = Math.min(21, Math.round((shoulderY + hy) / 2) + 2);
      // Thick bent sleeves, cuffs and hands remain in the character's own palette.
      for (const offset of [0, 1]) {
        g.line(shoulder, shoulderY + offset, elbowX, elbowY + offset, sleeve);
        g.line(elbowX, elbowY + offset, hx, hy + offset, sleeve);
      }
      g.rect(hx - 1, hy - 1, 3, 3, hand);
      g.line(hx - 1, hy + 2, hx + 1, hy + 2, def.outline);
    };
    arm(7 + combat.lean, combat.back, false);
    arm(16 + combat.lean, combat.front, true);
  } else if (st === "slide") {
    g.line(9, 20, 18, 21, sleeve);
    g.line(9, 21, 19, 22, sleeve);
    g.rect(19, 20 + ph % 2, 3, 3, shoe);
    g.line(8, 19, 5, 21, sleeve);
    g.rect(3, 20, 3, 2, hand);
    g.line(10, 21, 13, 18 + ph % 2, sleeve);
    g.rect(12, 17 + ph % 2, 3, 2, shoe);
  } else if (st === "zipline") {
    g.line(7, 17, 5, 7, sleeve);
    g.line(5, 7, 10, 2, sleeve);
    g.line(18, 17, 20, 7, sleeve);
    g.line(20, 7, 15, 2, sleeve);
    g.rect(9, 1, 3, 2, hand); g.rect(14, 1, 3, 2, hand);
    g.line(9, 20, 5, 21 - ph % 2, sleeve);
    g.rect(3, 20 - ph % 2, 3, 2, shoe);
  } else if (st === "wallslide") {
    g.line(17, 16, 21, 11 + ph % 2, sleeve);
    g.rect(21, 9 + ph % 2, 2, 3, hand);
    g.line(7, 16, 18, 7 + ph % 2, sleeve);
    g.rect(18, 6 + ph % 2, 3, 2, hand);
    g.line(13, 19, 19, 20, sleeve);
    g.rect(19, 19, 3, 2, shoe);
  } else if (st === "walljump") {
    g.line(7, 16, 3, 12 + ph % 3, sleeve);
    g.rect(2, 11 + ph % 3, 2, 2, hand);
    g.line(10, 19, 3 + Math.floor(ph / 2), 21, sleeve);
  } else if (st === "spring") {
    g.line(6, 16, 4, 6 + ph % 2, sleeve);
    g.line(18, 16, 21, 5 + ph % 2, sleeve);
    g.rect(3, 4 + ph % 2, 2, 3, hand);
    g.rect(20, 3 + ph % 2, 2, 3, hand);
  } else if (st === "doublejump") {
    g.line(7, 16, 3, 14 - ph % 2, sleeve);
    g.line(17, 16, 21, 13 + ph % 2, sleeve);
    g.line(9, 19, 6, 17 + ph % 3, sleeve);
    g.line(14, 19, 19, 17 - ph % 2, sleeve);
  } else if (st === "fall") {
    g.line(6, 16, 3, 12 + ph % 2, sleeve);
    g.line(17, 16, 21, 12 - ph % 2, sleeve);
    g.rect(2, 11 + ph % 2, 2, 2, hand);
    g.rect(20, 10 - ph % 2, 2, 2, hand);
  }
  g.outline(def.outline);
  return g;
}

export function poseKey(id: SkinId, pose: Pose): string {
  return `${id}:${pose.st}:${((pose.ph % 8) + 8) % 8}`;
}

/** Animation phase for a pose given the renderer's frame counter. */
export function phaseFor(st: PoseState, t: number, vy = 0): number {
  switch (st) {
    case "attack":
      return Math.floor(t / 2) % 8;
    case "idle":
    case "crouch":
      return Math.floor(t / 10) % 8;
    case "run":
      return Math.floor(t / 4) % 8;
    case "air":
      return (vy < 0 ? 0 : 4) + Math.floor(t / 6) % 4;
    case "wallslide":
    case "zipline":
    case "fall":
      return Math.floor(t / 5) % 8;
    default:
      return Math.floor(t / 3) % 8;
  }
}
