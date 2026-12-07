// Original pixel painter for the veiled final boss "مجهول". Pure: palette in, pixel grid out.
// The silhouette follows X Dream's proportions stretched to about 1.4x the player's height.
export interface DarkPalette { ink: string; cloak: string; cloakShade: string; trim: string; trimLight: string; void: string; eye: string }
export type VeiledPose = "idle" | "lazy" | "cast" | "slash" | "crouch" | "air" | "slam" | "hover" | "dash";
export interface PixelGrid { w: number; h: number; px: (string | null)[] }
export const VEILED_W = 30;
export const VEILED_H = 34;

/** Six-frame cloak sway, in pixels at the hem. */
const SWAY = [0, 1, 1, 0, -1, -1] as const;

/** `tatter` 0-3: how torn the veil is. 2 shows one glowing eye through the rips, 3 shows both. */
export function paintVeiled(pose: VeiledPose, frame: number, P: DarkPalette, tatter = 0): PixelGrid {
  const w = VEILED_W, h = VEILED_H;
  const px: (string | null)[] = Array<string | null>(w * h).fill(null);
  const set = (x: number, y: number, c: string) => { if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; };
  const get = (x: number, y: number) => (x >= 0 && x < w && y >= 0 && y < h ? px[y * w + x] : null);
  const f = frame % 6; const sway = SWAY[f] ?? 0;
  const cx = 15;
  const crouch = pose === "crouch" || pose === "slam" ? 4 : 0;
  const tilt = pose === "lazy" ? 1 : 0;
  const breath = pose === "lazy" || pose === "idle" ? (f < 3 ? 0 : 1) : 0;
  const top = 2 + crouch + breath;
  const feet = h - 2;
  const flare = pose === "cast" ? 5 : pose === "air" || pose === "dash" ? 3 : pose === "slam" ? 4 : pose === "hover" ? 2 : 0;
  // Cloak body: a trapezoid from the shoulders to a tattered hem.
  const shoulderY = top + 10;
  for (let y = shoulderY; y <= feet; y++) {
    const k = (y - shoulderY) / Math.max(1, feet - shoulderY);
    const half = Math.round(5 + k * (4 + flare));
    const wind = Math.sin(y * .55 - f * (Math.PI / 3)) * 1.6 * k * k;
    const shift = Math.round(sway * k * 1.5 + wind + (pose === "slash" ? -2 * k : pose === "dash" ? -4 * k : 0));
    for (let x = cx - half + shift; x <= cx + half + shift; x++) {
      const edge = x <= cx - half + shift + 1 || x >= cx + half + shift - 1;
      const fold = (x - cx + y) % 5 === 0;
      set(x, y, edge ? P.trim : fold ? P.cloakShade : P.cloak);
    }
  }
  // Tattered hem: alternate columns ragged by frame.
  for (let x = 0; x < w; x++) {
    const rag = (x * 7 + f) % 4;
    if (rag === 1 && get(x, feet - 1)) set(x, feet - 1, P.trimLight);
  }
  for (let x = 0; x < w; x++) if (rag(x, f)) px[feet * w + x] = null;
  // Arms: lazy keeps hands in pockets (folded into the cloak), cast and slash reach out.
  if (pose === "cast") {
    for (let i = 0; i < 7; i++) { set(cx - 6 - i, shoulderY + 2 - (i >> 1), P.cloak); set(cx + 6 + i, shoulderY + 2 - (i >> 1), P.cloak); set(cx - 6 - i, shoulderY + 3 - (i >> 1), P.trim); set(cx + 6 + i, shoulderY + 3 - (i >> 1), P.trim); }
  } else if (pose === "slash") {
    for (let i = 0; i < 9; i++) { set(cx + 5 + i, shoulderY + 3, P.cloak); set(cx + 5 + i, shoulderY + 4, P.cloakShade); }
    set(cx + 14, shoulderY + 3, P.trimLight);
  } else if (pose === "lazy") {
    for (let y = shoulderY + 5; y < shoulderY + 8; y++) { set(cx - 4, y, P.cloakShade); set(cx + 4, y, P.cloakShade); }
  }
  // Hood: rounded, deep void inside. Tilted in the lazy stance.
  const hx = cx + tilt, hy = top + 5;
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    if (x * x * 36 + y * y * 30 > 36 * 34) continue;
    const yy = hy + y + (tilt && x > 0 ? 1 : 0);
    set(hx + x, yy, Math.abs(x) >= 5 || y <= -5 ? P.trim : P.cloak);
  }
  set(hx, hy - 7, P.cloak); set(hx + 1, hy - 8, P.trim); // hood tip
  for (let y = -2; y <= 4; y++) for (let x = -3; x <= 3; x++) if (x * x + (y - 1) * (y - 1) <= 12) set(hx + x + 1, hy + y, P.void);
  // One eye flickers in the lazy stance; otherwise the face stays fully hidden.
  if (pose === "lazy" && f % 3 !== 0) { set(hx + 2, hy + 1, P.eye); }
  // Tatter stages: a ragged hem, then rips through the cloak, then a torn hood with both eyes glowing.
  if (tatter >= 1) for (let x = 0; x < w; x++) if ((x * 3 + f) % 5 === 0) { px[(feet - 1) * w + x] = null; if (tatter >= 2) px[(feet - 2) * w + x] = null; }
  if (tatter >= 2) {
    const every = tatter >= 3 ? 6 : 9;
    for (let y = shoulderY + 4; y < feet - 2; y++) for (let x = cx - 7; x <= cx + 7; x++) if ((x + 2 * y) % every === 0 && get(x, y) && get(x - 2, y) && get(x + 2, y)) px[y * w + x] = null;
    set(hx + 2, hy + 1, P.eye);
  }
  if (tatter >= 3) {
    set(hx - 1, hy + 1, P.eye); set(hx + 3, hy + 1, P.eye);
    for (let y = -6; y <= -4; y++) for (let x = 3; x <= 6; x++) px[(hy + y) * w + hx + x] = null;
  }
  // 1px dark outline.
  const filled = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (filled[y * w + x]) continue;
    const n = (dx: number, dy: number) => { const xx = x + dx, yy = y + dy; return xx >= 0 && xx < w && yy >= 0 && yy < h && filled[yy * w + xx]; };
    if (n(1, 0) || n(-1, 0) || n(0, 1) || n(0, -1)) px[y * w + x] = P.ink;
  }
  return { w, h, px };
}
function rag(x: number, f: number): boolean { return (x * 5 + f * 3) % 7 === 0; }

// ---------------------------------------------------------------- Revealed: "اكس دريم الأسود"
/** Palette for the unveiled boss: near-black body, purple rim light, burning slit eyes. */
export interface RevealedPalette { ink: string; body: string; bodyShade: string; trim: string; trimLight: string; eye: string; core: string }
export type RevealedPose = "idle" | "lazy" | "cast" | "dash" | "crouch" | "slam" | "air" | "stun" | "kneel";

/**
 * X Dream's silhouette, corrupted: spiked hair, a short cape, a torn scarf. Same 30x34 grid as the veiled
 * figure so poses, anchors and hit boxes line up after the reveal.
 */
export function paintRevealed(pose: RevealedPose, frame: number, P: RevealedPalette): PixelGrid {
  const w = VEILED_W, h = VEILED_H;
  const px: (string | null)[] = Array<string | null>(w * h).fill(null);
  const set = (x: number, y: number, c: string) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; };
  const f = frame % 6; const cx = 15; const ph = f * Math.PI / 3;
  const low = pose === "crouch" || pose === "slam" ? 3 : pose === "kneel" ? 7 : pose === "stun" ? 1 : 0;
  const bob = pose === "air" ? Math.round(Math.sin(ph)) : 0;
  const breath = pose === "idle" || pose === "lazy" ? (f < 3 ? 0 : 1) : 0;
  const lean = pose === "dash" ? 3 : pose === "stun" ? -1 : 0;
  const headY = 7 + low + breath + bob, feet = h - 2;
  // Cape: a wide wave that ripples back from the shoulders.
  const capeLen = pose === "dash" || pose === "air" ? 17 : pose === "kneel" ? 9 : 14;
  for (let i = 0; i < capeLen; i++) {
    const y = headY + 6 + i; const u = i / capeLen;
    const back = Math.round(u * 4 + (pose === "dash" ? 3 * u + 2 : 0) + Math.sin(ph - i * .7) * 1.5 * u);
    for (let x = cx - 5 - back; x <= cx - 1; x++) set(x + lean, y, x === cx - 5 - back ? P.trim : (x + y + f) % 5 === 0 ? P.bodyShade : P.ink);
  }
  // Legs.
  const torsoTop = headY + 6, torsoBot = Math.min(feet - 6, headY + 15);
  if (pose === "kneel") {
    for (let x = cx - 4; x <= cx + 5; x++) { set(x, feet - 1, P.body); set(x, feet, P.bodyShade); }
    for (let y = torsoBot; y < feet - 1; y++) { set(cx + 3, y, P.body); set(cx + 4, y, P.body); }
  } else if (pose === "air") {
    // Tucked: knees forward, boots trailing.
    for (let i = 0; i < 5; i++) { set(cx + 1 + i, torsoBot + 1 + (i >> 1), P.body); set(cx + 1 + i, torsoBot + 2 + (i >> 1), P.bodyShade); }
    for (let i = 0; i < 4; i++) { set(cx - 2 - (i >> 1), torsoBot + 1 + i, P.body); set(cx - 3 - (i >> 1), torsoBot + 1 + i, P.bodyShade); }
    set(cx + 6, torsoBot + 4, P.trimLight); set(cx - 5, torsoBot + 5, P.trim);
  } else {
    const stride = pose === "dash" ? 4 : pose === "idle" ? Math.round(Math.sin(ph) * .6) : 0;
    for (let y = torsoBot + 1; y <= feet; y++) {
      const u = (y - torsoBot) / (feet - torsoBot);
      const a = Math.round(-stride * u), b2 = Math.round(stride * u);
      set(cx - 2 + a, y, P.body); set(cx - 3 + a, y, P.bodyShade);
      set(cx + 2 + b2, y, P.body); set(cx + 3 + b2, y, P.trimLight);
    }
    // Boots with a glowing rim.
    for (const [bx, s] of [[cx - 3 - stride, -1], [cx + 2 + stride, 1]] as const) { set(bx, feet, P.trim); set(bx + 1, feet, P.trim); set(bx + 1 + s, feet, P.ink); }
  }
  // Torso with armour plates and the corrupted X emblem.
  for (let y = torsoTop; y <= torsoBot; y++) for (let x = cx - 4; x <= cx + 4; x++) {
    const sh = Math.round(lean * (y - torsoTop) / 10);
    set(x + sh, y, x === cx + 4 ? P.trimLight : x === cx - 4 ? P.bodyShade : y === torsoBot - 1 ? P.trim : P.body);
  }
  const ey = torsoTop + 3; const glow = f % 3 === 0 ? P.core : P.eye;
  for (let i = -2; i <= 2; i++) { set(cx + i + (lean >> 1), ey + i, glow); set(cx - i + (lean >> 1), ey + i, glow); }
  // Spiked pauldrons.
  for (const sx of [-1, 1]) {
    const px0 = cx + sx * 5 + lean * (sx > 0 ? 1 : 0);
    for (let x = 0; x < 3; x++) set(px0 + sx * x, torsoTop + 1, P.bodyShade);
    set(px0 + sx * 2, torsoTop, P.trim); set(px0 + sx * 3, torsoTop - 1, P.trimLight);
  }
  // Torn scarf on the neck, whipping in the wind.
  for (let x = cx - 4; x <= cx + 4; x++) set(x, torsoTop, P.trim);
  for (let i = 0; i < 7; i++) set(cx - 5 - i + lean, torsoTop + 1 + Math.round(Math.sin(ph + i * .9) * 1.2 + i * .3), i % 3 === 2 ? P.trimLight : P.trim);
  // Arms and the shadow blade.
  const blade = (x0: number, y0: number, dx: number, dy: number, n: number) => {
    for (let i = 0; i < n; i++) { set(x0 + dx * i, y0 + dy * i, i === n - 1 ? P.core : P.trimLight); set(x0 + dx * i, y0 + dy * i + 1, P.trim); }
  };
  if (pose === "cast") {
    const lift = Math.round(Math.sin(ph));
    for (let i = 0; i < 7; i++) { set(cx + 5 + i, torsoTop + 2 - (i >> 1) - lift, P.body); set(cx - 5 - i, torsoTop + 2 - (i >> 1) - lift, P.body); }
    for (const sx of [12, -12]) { set(cx + sx, torsoTop - 2 - lift, P.core); set(cx + sx, torsoTop - 3 - lift, P.eye); set(cx + sx + Math.sign(sx), torsoTop - 2 - lift, P.eye); }
  } else if (pose === "slam") {
    for (let i = 0; i < 8; i++) { set(cx + 3, torsoTop - i, P.body); set(cx - 3, torsoTop - i, P.body); }
    blade(cx, torsoTop - 9, 0, -1, 5);
  } else if (pose === "dash") {
    for (let i = 0; i < 7; i++) set(cx + 5 + i + lean, torsoTop + 3, P.body);
    blade(cx + 12 + lean, torsoTop + 3, 1, 0, 6);
    for (let y = torsoTop + 2; y < torsoTop + 6; y++) set(cx - 5, y + 2, P.bodyShade);
  } else if (pose === "crouch") {
    for (let i = 0; i < 4; i++) set(cx + 5 + i, torsoTop + 4 + (i >> 1), P.body);
    blade(cx + 8, torsoTop + 5, -1, 1, 5);
    for (let y = torsoTop + 2; y < torsoTop + 7; y++) set(cx - 5, y, P.bodyShade);
  } else if (pose === "air") {
    for (let i = 0; i < 6; i++) { set(cx + 5 + i, torsoTop + 1 - (i >> 2), P.body); set(cx - 5 - i, torsoTop + 2 + (i >> 1), P.bodyShade); }
    blade(cx + 11, torsoTop, 1, -1, 4);
  } else if (pose === "lazy" || pose === "kneel") {
    for (let y = torsoTop + 2; y < torsoTop + 7; y++) { set(cx - 5, y, P.bodyShade); set(cx + 5, y, P.body); }
    if (pose === "lazy") blade(cx + 6, torsoTop + 7, 0, 1, Math.min(6, feet - torsoTop - 7));
  } else if (pose === "stun") {
    for (let y = torsoTop + 3; y < torsoTop + 10; y++) { set(cx - 5, y, P.bodyShade); set(cx + 5, y, P.bodyShade); }
  } else {
    const sw = f < 3 ? 0 : 1;
    for (let y = torsoTop + 1; y < torsoTop + 8; y++) { set(cx - 5, y + sw, P.bodyShade); set(cx + 5 + lean, y + 1 - sw, P.body); }
    blade(cx + 6, torsoTop + 8 - sw, 1, 1, 4);
  }
  // Head with spiked hair that sways.
  const hx = cx + lean + (pose === "kneel" ? 1 : 0);
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y <= 28) set(hx + x, headY + y, x >= 4 ? P.trimLight : P.body);
  const sway = pose === "dash" || pose === "air" ? -1 : Math.round(Math.sin(ph) * .7);
  for (const [sx, sy] of [[-5, -4], [-3, -7], [0, -8], [3, -7], [5, -5], [6, -2], [-6, -1]] as const) {
    for (let k = 0; k < 3; k++) set(hx + sx - Math.sign(sx || 1) * k + (k === 0 ? sway : 0), headY + sy + k, k === 0 ? P.trim : P.body);
  }
  // Burning slit eyes; they flicker in the stun and gutter in the kneel.
  const eyes = pose === "stun" ? f % 2 === 0 : pose === "kneel" ? f % 3 !== 0 : true;
  if (eyes) for (const ex of [hx - 2, hx + 2]) { set(ex, headY, P.eye); set(ex + 1, headY, P.eye); set(ex + (ex > hx ? 1 : 0), headY - 1, P.core); }
  // 1px dark outline.
  const filled = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (filled[y * w + x]) continue;
    const n = (dx: number, dy: number) => { const xx = x + dx, yy = y + dy; return xx >= 0 && xx < w && yy >= 0 && yy < h && filled[yy * w + xx]; };
    if (n(1, 0) || n(-1, 0) || n(0, 1) || n(0, -1)) px[y * w + x] = P.ink;
  }
  return { w, h, px };
}
