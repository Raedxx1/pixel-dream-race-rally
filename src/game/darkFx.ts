// Cosmetic-only effects for the final boss: scaled body with procedural animation, a dark aura,
// and animated arena ambience. Reads frame counters only; never touches simulation state.
import { VEILED_H, VEILED_W } from "./darkArt";

/** Visual size of the boss sprite relative to its pixel grid; hit boxes are unchanged. */
export const BOSS_VISUAL_SCALE = 1.45;

export type BossMotion = "idle" | "lazy" | "cast" | "attack" | "crouch" | "air" | "dash" | "hover" | "stun" | "kneel" | "slam";

const hash = (n: number) => { const v = Math.sin(n * 91.345) * 47453.2; return v - Math.floor(v); };

/** Procedural squash/stretch, bob and lean per motion. Returns [scaleX, scaleY, offsetY, rotation]. */
function motionTransform(m: BossMotion, frame: number): [number, number, number, number] {
  const t = frame / 60;
  switch (m) {
    case "idle": { const b = Math.sin(t * 3.2); return [1 + b * .025, 1 - b * .03, b * .6, Math.sin(t * 1.3) * .02]; }
    case "lazy": { const b = Math.sin(t * 1.8); return [1 + b * .02, 1 - b * .025, b * .4, .06 + Math.sin(t * .9) * .03]; }
    case "hover": { const b = Math.sin(t * 2.6); return [1 - b * .03, 1 + b * .04, Math.sin(t * 2.6) * 2.5, Math.sin(t * 1.7) * .05]; }
    case "cast": { const p = Math.sin(t * 14); return [1.06 + p * .02, 1.06 - p * .02, -1, -.04]; }
    case "attack": return [1.12, .92, 0, -.12];
    case "crouch": { const q = Math.sin(t * 30) * .4; return [1.14, .84, q, 0]; }
    case "air": return [.9, 1.14, 0, 0];
    case "slam": return [1.22, .78, 0, 0];
    case "dash": return [1.2, .86, 0, -.18];
    case "stun": { const w = Math.sin(t * 9); return [1, 1, w * .8, w * .1]; }
    case "kneel": return [1, 1, 0, 0];
  }
}

/** Layered pulsing aura, rising shadow wisps and orbiting embers behind the boss. */
function drawAura(ctx: CanvasRenderingContext2D, bx: number, cy: number, frame: number, reduced: boolean, rage: number, alpha: number) {
  const t = frame / 60; const pulse = reduced ? .5 : .5 + Math.sin(t * 4) * .5;
  const r = 34 + pulse * 6 + rage * 8;
  ctx.save(); ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(bx, cy, 4, bx, cy, r);
  g.addColorStop(0, `rgba(120, 40, 200, ${.38 + rage * .15})`);
  g.addColorStop(.45, `rgba(50, 10, 90, ${.32 + pulse * .1})`);
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g; ctx.fillRect(bx - r, cy - r, r * 2, r * 2);
  if (!reduced) {
    // Shadow flames licking upward around the silhouette.
    for (let i = 0; i < 14; i++) {
      const seed = i * 13.7; const life = (t * (0.8 + hash(seed) * .6) + hash(seed + 1)) % 1;
      const x = bx + (hash(seed + 2) - .5) * 40 + Math.sin(t * 3 + i) * 3;
      const y = cy + 22 - life * 60; const s = (1 - life) * (3 + hash(seed + 3) * 4);
      ctx.globalAlpha = alpha * (1 - life) * .75;
      ctx.fillStyle = i % 3 === 0 ? "#b45cff" : "#0b0414";
      ctx.beginPath(); ctx.ellipse(x, y, s * .6, s * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Orbiting dark embers.
    for (let i = 0; i < 6; i++) {
      const a = t * (1.6 + rage) + i * Math.PI / 3; const ox = Math.cos(a) * (24 + rage * 4), oy = Math.sin(a) * 9;
      ctx.globalAlpha = alpha * (oy < 0 ? .45 : .9); ctx.fillStyle = i % 2 ? "#d78bff" : "#ff3b6b";
      ctx.fillRect(Math.round(bx + ox), Math.round(cy + oy - 6), 2, 2);
    }
  }
  ctx.restore();
}

export interface BossBodyOptions { motion: BossMotion; alpha?: number; reduced: boolean; rage?: number; eyeGlow?: boolean }

/** Draws the boss sprite anchored at its feet (bx, by), scaled up, animated and wrapped in its aura. */
export function drawBossBody(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, bx: number, by: number, facing: number, frame: number, o: BossBodyOptions) {
  const alpha = o.alpha ?? 1; const rage = o.rage ?? 0; const S = BOSS_VISUAL_SCALE;
  const [sx, sy, oy, rot] = o.reduced ? [1, 1, 0, 0] : motionTransform(o.motion, frame);
  const h = (VEILED_H - 2) * S;
  drawAura(ctx, bx, by - h * .5, frame, o.reduced, rage, alpha);
  // Contact shadow.
  ctx.save(); ctx.globalAlpha = .35 * alpha; ctx.fillStyle = "#000";
  ctx.beginPath(); ctx.ellipse(bx, by + 1, 14 * S * sx, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  // Ghost echo trailing behind (a breathing afterimage) for weight.
  if (!o.reduced) {
    ctx.save(); ctx.globalAlpha = .18 * alpha; ctx.translate(bx - facing * (2 + Math.sin(frame / 20) * 2), by + oy); ctx.rotate(rot * facing);
    ctx.scale(facing * S * sx * 1.06, S * sy * 1.04); ctx.filter = "brightness(0.2) saturate(2)";
    ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore(); ctx.filter = "none";
  }
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(bx, by + oy); ctx.rotate(rot * facing); ctx.scale(facing * S * sx, S * sy);
  ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore();
  // Burning eye glow on top of the sprite.
  if (o.eyeGlow !== false && !o.reduced) {
    const ey = by + oy - h * .72; const ex = bx + facing * 3 * S;
    ctx.save(); ctx.globalAlpha = alpha * (.5 + Math.sin(frame / 6) * .25);
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 10); g.addColorStop(0, "rgba(255, 60, 110, .9)"); g.addColorStop(1, "rgba(255, 0, 60, 0)");
    ctx.fillStyle = g; ctx.fillRect(ex - 10, ey - 10, 20, 20); ctx.restore();
  }
}

/** Animated ambience over each arena's backdrop: light shafts, drifting fog, embers and flashes. */
export function drawArenaAmbience(ctx: CanvasRenderingContext2D, phase: number, frame: number, reduced: boolean, floor: number) {
  const t = frame / 60; const L = -240, W = 960, top = -40;
  ctx.save();
  // God rays from above, slowly sweeping.
  const rayColor = phase === 2 ? "255, 90, 40" : phase === 1 ? "120, 160, 255" : "190, 120, 255";
  for (let i = 0; i < 5; i++) {
    const x = 40 + i * 100 + (reduced ? 0 : Math.sin(t * .3 + i * 1.7) * 30);
    const a = .05 + (reduced ? 0 : Math.max(0, Math.sin(t * .7 + i * 2)) * .06);
    const g = ctx.createLinearGradient(x, top, x + 40, floor);
    g.addColorStop(0, `rgba(${rayColor}, ${a * 1.6})`); g.addColorStop(1, `rgba(${rayColor}, 0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 10, top); ctx.lineTo(x + 18, top); ctx.lineTo(x + 70, floor); ctx.lineTo(x + 10, floor); ctx.closePath(); ctx.fill();
  }
  if (!reduced) {
    // Drifting fog bands.
    for (let i = 0; i < 4; i++) {
      const y = floor - 20 - i * 34; const x = ((t * (8 + i * 5) + i * 140) % (W + 300)) + L - 150;
      const g = ctx.createRadialGradient(x, y, 4, x, y, 120);
      const fog = phase === 2 ? "70, 10, 20" : "40, 25, 70";
      g.addColorStop(0, `rgba(${fog}, .28)`); g.addColorStop(1, `rgba(${fog}, 0)`);
      ctx.fillStyle = g; ctx.fillRect(x - 120, y - 40, 240, 80);
    }
    // Rising embers / dust motes.
    for (let i = 0; i < 40; i++) {
      const s = i * 7.31; const life = (t * (.08 + hash(s) * .1) + hash(s + 1)) % 1;
      const x = L + hash(s + 2) * W + Math.sin(t * 1.5 + i) * 6; const y = floor + 10 - life * (floor + 60);
      ctx.globalAlpha = Math.sin(life * Math.PI) * (.4 + hash(s + 3) * .5);
      ctx.fillStyle = phase === 2 ? (i % 3 ? "#ff7a2a" : "#ffd36b") : phase === 1 ? (i % 3 ? "#8fb2ff" : "#c9a0ff") : (i % 3 ? "#b98cff" : "#ffe0a0");
      ctx.fillRect(Math.round(x), Math.round(y), i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // Distant lightning flash in the palace and the abyss.
    if (phase !== 1) {
      const cycle = frame % 420;
      if (cycle < 10 && cycle % 4 < 2) { ctx.fillStyle = phase === 2 ? "rgba(255, 120, 80, .10)" : "rgba(200, 170, 255, .12)"; ctx.fillRect(L, top, W, floor - top); }
    }
  }
  // Vignette for depth.
  const v = ctx.createRadialGradient(240, 135, 120, 240, 135, 340);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(5, 0, 12, .55)");
  ctx.fillStyle = v; ctx.fillRect(L, top, W, floor - top + 200);
  ctx.restore();
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, i: number, hot: string, core: string, size = 1) {
  const t = frame / 60; const f = Math.sin(t * 14 + i * 3) * .5 + Math.sin(t * 23 + i) * .3;
  const g = ctx.createRadialGradient(x, y - 3, 1, x, y - 3, 34 * size);
  g.addColorStop(0, hot.replace("A", ".45")); g.addColorStop(1, hot.replace("A", "0"));
  ctx.fillStyle = g; ctx.fillRect(x - 34 * size, y - 37 * size, 68 * size, 68 * size);
  ctx.fillStyle = hot.replace("A", ".95"); ctx.beginPath(); ctx.ellipse(x, y - 4 * size, 3 * size, (6 + f * 2) * size, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = core; ctx.beginPath(); ctx.ellipse(x, y - 2 * size, 1.4 * size, (3 + f) * size, 0, 0, Math.PI * 2); ctx.fill();
}

/** Extra animated scenery per phase, drawn behind the fight: fires, chains, drips, runes, eruptions. */
export function drawPhaseScenery(ctx: CanvasRenderingContext2D, phase: number, frame: number, reduced: boolean, floor: number) {
  const t = reduced ? 0 : frame / 60; const fr = reduced ? 0 : frame;
  ctx.save();
  if (phase === 0) {
    // Palace: drifting clouds across the moon window, braziers, swaying banners, falling petals.
    for (let i = 0; i < 3; i++) {
      const x = 180 + ((t * (6 + i * 3) + i * 50) % 140); const y = 70 + i * 14;
      ctx.fillStyle = "rgba(40, 20, 70, .55)"; ctx.beginPath(); ctx.ellipse(x, y, 26, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const [i, x] of [[0, 70], [1, 410]] as const) {
      ctx.fillStyle = "#2a1d3d"; ctx.fillRect(x - 5, floor - 26, 10, 26); ctx.fillRect(x - 8, floor - 30, 16, 5);
      flame(ctx, x, floor - 31, fr, i, "rgba(190, 90, 255, A)", "#f6e0ff", 1.4);
    }
    for (let i = 0; i < 4; i++) {
      const x = 30 + i * 140; const sway = Math.sin(t * 1.4 + i) * 4;
      ctx.fillStyle = i % 2 ? "#5b1838" : "#3a1458";
      ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x + 18, 20); ctx.lineTo(x + 18 + sway, 74); ctx.lineTo(x + 9 + sway, 66); ctx.lineTo(x + sway, 74); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d9a54a"; ctx.fillRect(x + 7 + sway * .5, 36, 4, 4);
    }
    for (let i = 0; i < 18; i++) {
      const s = i * 3.7; const life = (t * (.05 + hash(s) * .05) + hash(s + 1)) % 1;
      ctx.fillStyle = i % 2 ? "#b0366b" : "#7d3ac0"; ctx.globalAlpha = .8;
      ctx.fillRect(Math.round(hash(s + 2) * 480 + Math.sin(t * 2 + i) * 12), Math.round(life * floor), 2, 1);
    }
  } else if (phase === 1) {
    // Dungeon: wall torches, swinging chains, glowing runes, water drips with splashes, green mist.
    for (let i = 0; i < 6; i++) {
      const x = 30 + i * 84, y = 40 + (i % 2) * 6;
      const glow = .35 + Math.sin(t * 2 + i * 1.3) * .3;
      ctx.strokeStyle = `rgba(80, 255, 190, ${glow})`; ctx.lineWidth = 1;
      ctx.strokeRect(x - 4, y - 4, 8, 8); ctx.beginPath(); ctx.moveTo(x - 4, y + 4); ctx.lineTo(x + 4, y - 4); ctx.stroke();
    }
    for (const [i, x] of [[0, 18], [1, 462], [2, 240]] as const) {
      ctx.fillStyle = "#2b2f33"; ctx.fillRect(x - 2, 100, 4, 10);
      flame(ctx, x, 100, fr, i, "rgba(255, 140, 50, A)", "#fff1b0", 1.2);
    }
    for (let i = 0; i < 4; i++) {
      const ax = 60 + i * 120; const a = Math.sin(t * (1.1 + i * .2) + i) * .25;
      ctx.strokeStyle = "#4a4f57"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, 0);
      const ex = ax + Math.sin(a) * 60, ey = Math.cos(a) * 60; ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = "#6b717a"; ctx.fillRect(ex - 3, ey, 6, 5);
    }
    for (let i = 0; i < 6; i++) {
      const period = 110 + i * 17; const k = (fr + i * 37) % period; const x = 50 + i * 76;
      if (k < 40) { ctx.fillStyle = "#6fc7ff"; ctx.fillRect(x, 10 + (k * k) / 10, 1, 3); }
      else if (k < 52) { ctx.strokeStyle = "rgba(111, 199, 255, .6)"; ctx.beginPath(); ctx.ellipse(x, floor - 1, (k - 40) * .8, 1.5, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
    const mist = ctx.createLinearGradient(0, floor - 60, 0, floor);
    mist.addColorStop(0, "rgba(40, 140, 110, 0)"); mist.addColorStop(1, `rgba(40, 140, 110, ${.18 + Math.sin(t) * .06})`);
    ctx.fillStyle = mist; ctx.fillRect(-240, floor - 60, 960, 60);
  } else {
    // Abyss: erupting volcano, lava geysers, heat glow pulsing, floating rocks drifting.
    const pulse = .5 + Math.sin(t * 1.5) * .5;
    ctx.fillStyle = "#1a0606"; ctx.beginPath(); ctx.moveTo(150, floor); ctx.lineTo(225, 60); ctx.lineTo(255, 60); ctx.lineTo(330, floor); ctx.closePath(); ctx.fill();
    const crater = ctx.createRadialGradient(240, 60, 2, 240, 60, 60);
    crater.addColorStop(0, `rgba(255, 120, 30, ${.6 + pulse * .3})`); crater.addColorStop(1, "rgba(255, 60, 0, 0)");
    ctx.fillStyle = crater; ctx.fillRect(180, 0, 120, 120);
    const er = fr % 300;
    if (er < 90) for (let i = 0; i < 16; i++) {
      const vx = (hash(i * 5.1) - .5) * 2.4, vy = -2 - hash(i * 2.3) * 2; const k = er / 2;
      const x = 240 + vx * k, y = 60 + vy * k + .05 * k * k;
      ctx.fillStyle = i % 2 ? "#ffb347" : "#ff4b1f"; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = 40 + i * 130; const k = (fr + i * 70) % 240; if (k > 50) continue;
      const hgt = Math.sin(k / 50 * Math.PI) * 50;
      const g = ctx.createLinearGradient(x, floor - hgt, x, floor); g.addColorStop(0, "rgba(255, 210, 90, .9)"); g.addColorStop(1, "rgba(255, 60, 10, .9)");
      ctx.globalAlpha = .3; ctx.fillStyle = g; ctx.fillRect(x - 2, floor - 40 - hgt, 4, hgt); ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 5; i++) {
      const x = ((t * (4 + i) + i * 110) % 560) - 40, y = 30 + i * 18 + Math.sin(t + i) * 4;
      ctx.fillStyle = "#2a0d0a"; ctx.fillRect(Math.round(x), Math.round(y), 14 - i, 6); ctx.fillStyle = "#ff5a1f"; ctx.fillRect(Math.round(x) + 2, Math.round(y) + 5, 8 - i, 1);
    }
    ctx.fillStyle = `rgba(255, 70, 20, ${.06 + pulse * .06})`; ctx.fillRect(-240, -40, 960, floor + 40);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Flight wings and move flourishes
// Renderer-owned smoothing so wings unfold and fold instead of popping; never read by the simulation.
let wingOpen = 0; let lastWingFrame = -1;

/** Opens the shadow wings towards `target` (0-1) once per rendered frame and returns the eased spread. */
export function easeWings(target: number, frame: number, reduced: boolean): number {
  if (reduced) { wingOpen = target; return target; }
  if (frame !== lastWingFrame) { wingOpen += (target - wingOpen) * (target > wingOpen ? .14 : .08); lastWingFrame = frame; }
  return wingOpen < .02 ? 0 : wingOpen;
}

/**
 * Pixel-art wing in the style of classic sprite wings: chunky rounded feathers with a bright
 * rim, darker inner seams and a lighter covert band, recoloured to a shadowy violet-black.
 * Rasterised on a small grid (rotation happens per pixel, so it stays crisp) and cached per
 * quantised flap phase and spread. The shoulder sits at WING_OX/WING_OY; the wing extends to +x,
 * so the other side is an exact mirror and both always match in size.
 */
const WING_GRID = 72; const WING_OX = 4; const WING_OY = 40;
const WING_COLORS = {
  rim: "#6a3fb4",       // bright outer silhouette, keeps the wing readable on dark skies
  seam: "#07040d",      // inner lines between feathers
  covert: "#2a1d48", covertHi: "#45307a",
  secondary: "#1b1231",
  primaryA: "#170f2a", primaryB: "#110b20",
};
const wingCache = new Map<string, HTMLCanvasElement>();

type WingShape = { kind: "cap"; ax: number; ay: number; bx: number; by: number; r: number; tone: string } | { kind: "ell"; cx: number; cy: number; rx: number; ry: number; rot: number; tone: string };

function wingShapes(flap: number, spread: number): WingShape[] {
  const L = 30 * (.5 + spread * .5);
  const fold = 1 - spread;                                     // folded wings sit tall and narrow
  const a = -.62 + flap * .5 - fold * .55;                     // leading edge rises up and out; drops on the downstroke
  const ca = Math.cos(a), sa = Math.sin(a);
  const edge = (u: number): [number, number] => [u * ca, u * sa];
  const shapes: WingShape[] = [];
  // Primaries hang from the leading edge, outermost (longest) first so inner ones overlap them.
  const n = 6;
  for (let i = n - 1; i >= 0; i--) {
    const f = i / (n - 1);
    const [ax, ay] = edge(L * (.22 + f * .78));
    // Grid-space direction: inner feathers point straight down, outer ones flare outward,
    // and the whole fan trails upward during the downstroke.
    const th = Math.PI / 2 - f * .62 - flap * .18 + fold * .25 * f;
    const len = L * (.42 + f * .36) * (1 - fold * .25);
    shapes.push({ kind: "cap", ax, ay, bx: ax + Math.cos(th) * len, by: ay + Math.sin(th) * len, r: 2.4 + L * .045, tone: i % 2 ? WING_COLORS.primaryA : WING_COLORS.primaryB });
  }
  // Short secondaries tucked against the body.
  for (let j = 1; j >= 0; j--) {
    const [ax, ay] = edge(L * (.04 + j * .12));
    const th = Math.PI / 2 + .12;
    shapes.push({ kind: "cap", ax, ay, bx: ax + Math.cos(th) * L * .34, by: ay + Math.sin(th) * L * .34, r: 2.6 + L * .05, tone: WING_COLORS.secondary });
  }
  // Covert band along the leading edge, on top.
  const [cx, cy] = edge(L * .5);
  shapes.push({ kind: "ell", cx: cx - sa * 2, cy: cy + ca * 2, rx: L * .56, ry: 3.2 + L * .06, rot: a, tone: WING_COLORS.covert });
  const [tx, ty] = edge(L * .98);
  shapes.push({ kind: "ell", cx: tx, cy: ty + 1, rx: 3, ry: 3.4, rot: a, tone: WING_COLORS.covert });
  return shapes;
}

function inShape(s: WingShape, x: number, y: number): boolean {
  if (s.kind === "ell") {
    const c = Math.cos(-s.rot), sn = Math.sin(-s.rot); const dx = x - s.cx, dy = y - s.cy;
    const u = dx * c - dy * sn, v = dx * sn + dy * c;
    return (u * u) / (s.rx * s.rx) + (v * v) / (s.ry * s.ry) <= 1;
  }
  const vx = s.bx - s.ax, vy = s.by - s.ay; const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / l2));
  const px = s.ax + vx * t - x, py = s.ay + vy * t - y;
  const r = s.r * (1 - t * .18);                                // gentle taper, still a rounded tip
  return px * px + py * py <= r * r;
}

function wingSprite(flap: number, spread: number): HTMLCanvasElement {
  const key = `${flap}|${spread}`;
  const hit = wingCache.get(key); if (hit) return hit;
  const shapes = wingShapes(flap, spread);
  const N = WING_GRID; const id = new Int16Array(N * N).fill(-1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = x - WING_OX + .5, gy = y - WING_OY + .5;
    for (let k = shapes.length - 1; k >= 0; k--) { const s = shapes[k]; if (s && inShape(s, gx, gy)) { id[y * N + x] = k; break; } }
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : id[y * N + x] ?? -1);
  const c = document.createElement("canvas"); c.width = N; c.height = N;
  const g = c.getContext("2d");
  if (g) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = at(x, y); if (k < 0) continue;
      const s = shapes[k]; if (!s) continue;
      const n = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      let col = s.tone;
      if (n.some((m) => m < 0)) col = WING_COLORS.rim;
      else if (n.some((m) => m < k)) col = WING_COLORS.seam;     // edge of this feather over an earlier one
      else if (s.kind === "ell" && (at(x, y - 2) < 0 || at(x, y - 3) < 0)) col = WING_COLORS.covertHi;
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }
  }
  wingCache.set(key, c);
  return c;
}

/** Shadow sprite wings behind the boss: one cached wing mirrored, beating constantly in the air. */
export function drawShadowWings(ctx: CanvasRenderingContext2D, bx: number, shoulderY: number, facing: number, frame: number, spread: number, reduced: boolean, alpha = 1, fast = false) {
  if (spread <= 0) return;
  const t = frame / 60; const S = BOSS_VISUAL_SCALE;
  const airborne = spread > .8;
  const rate = reduced ? 0 : airborne ? (fast ? 10 : 6.6) : 2.4;
  // Strong downstroke, slower recovery: a skewed sine reads as weight.
  const raw = Math.sin(t * rate);
  const flapRaw = (raw > 0 ? Math.pow(raw, .6) : -Math.pow(-raw, 1.4)) * (airborne ? 1 : .35);
  const flap = Math.round(flapRaw * 5) / 5;                     // 11 cached poses
  const sp = Math.round(Math.min(1, spread) * 10) / 10;
  ctx.save();
  ctx.globalAlpha = alpha * Math.min(1, spread * 1.3);
  // Dark violet bloom behind the wings.
  const r = 40 * S * spread; const gl = ctx.createRadialGradient(bx, shoulderY, 4, bx, shoulderY, r);
  gl.addColorStop(0, "rgba(70, 30, 130, .26)"); gl.addColorStop(1, "rgba(30, 0, 60, 0)");
  ctx.fillStyle = gl; ctx.fillRect(bx - r, shoulderY - r, r * 2, r * 2);
  const img = wingSprite(flap, sp);
  const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  const lift = Math.round(-flap * 1.5) * S;                     // body rises a pixel on each downstroke
  const gap = 3 * S;                                             // wings root just either side of the spine
  const y0 = shoulderY + lift - WING_OY * S; const size = WING_GRID * S;
  ctx.drawImage(img, bx + gap - WING_OX * S, y0, size, size);
  ctx.save(); ctx.translate(bx, 0); ctx.scale(-1, 1);
  ctx.drawImage(img, gap - WING_OX * S, y0, size, size);
  ctx.restore();
  ctx.imageSmoothingEnabled = prev;
  ctx.restore();
  if (!reduced && airborne) {
    // Shed shadow feathers as little pixel flecks.
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const life = (t * (.7 + hash(i * 3.1) * .5) + hash(i)) % 1;
      const x = bx + (hash(i * 7.7) - .5) * 60 * S - facing * life * 30 + Math.sin(t * 3 + i) * 5;
      const y = shoulderY + life * 50;
      ctx.globalAlpha = alpha * (1 - life) * .85;
      ctx.fillStyle = WING_COLORS.rim; ctx.fillRect(Math.round(x), Math.round(y), S * 2, S);
      ctx.fillStyle = WING_COLORS.primaryA; ctx.fillRect(Math.round(x + S), Math.round(y + S), S * 2, S);
    }
    ctx.restore();
  }
}

/** Per-move flourishes on top of the body: wind-up sparks, swing arcs, impact rings and speed lines. */
export function drawMoveFx(ctx: CanvasRenderingContext2D, bx: number, by: number, facing: number, frame: number, motion: BossMotion, reduced: boolean, floor: number) {
  if (reduced) return;
  const t = frame / 60; const S = BOSS_VISUAL_SCALE; const cy = by - 16 * S;
  ctx.save();
  if (motion === "crouch") {
    // Charge: sparks sucked inward and a tightening ring.
    for (let i = 0; i < 10; i++) {
      const k = (t * 2.4 + hash(i)) % 1; const a = i * .63 + t;
      const r = (1 - k) * 34;
      ctx.globalAlpha = k * .9; ctx.fillStyle = i % 2 ? "#ff4d7e" : "#d9a3ff";
      ctx.fillRect(Math.round(bx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * .7), 2, 2);
    }
    ctx.globalAlpha = .5 + Math.sin(t * 30) * .3; ctx.strokeStyle = "#c27bff"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(bx, by, 18 - ((t * 40) % 8), 3, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (motion === "attack" || motion === "dash") {
    // Crescent swing arc in front plus speed lines behind.
    const sw = (t * 6) % 1;
    ctx.globalAlpha = 1 - sw; ctx.strokeStyle = "#e9c6ff"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(bx + facing * 8 * S, cy, 20 * S, facing > 0 ? -1.3 + sw : Math.PI + 1.3 - sw, facing > 0 ? .9 + sw : Math.PI - .9 - sw, facing < 0); ctx.stroke();
    ctx.strokeStyle = "#7a2cff"; ctx.lineWidth = 5; ctx.globalAlpha = (1 - sw) * .4; ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const y = by - 4 - i * 7 * S + Math.sin(t * 20 + i) * 2; const len = 18 + hash(i + Math.floor(t * 20)) * 22;
      ctx.globalAlpha = .55; ctx.fillStyle = i % 2 ? "#3c1468" : "#b77bff";
      ctx.fillRect(Math.round(bx - facing * (12 * S + len)), Math.round(y), Math.round(len), 1);
    }
  } else if (motion === "slam") {
    // Expanding shockwave rings and flung debris at floor level.
    for (let i = 0; i < 2; i++) {
      const k = (t * 3 + i * .5) % 1;
      ctx.globalAlpha = (1 - k) * .8; ctx.strokeStyle = i ? "#ff4d7e" : "#c27bff"; ctx.lineWidth = 2 * (1 - k) + .5;
      ctx.beginPath(); ctx.ellipse(bx, floor, 10 + k * 60, 3 + k * 8, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const k = (t * 2.5 + hash(i)) % 1; const dir = i % 2 ? 1 : -1;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = "#2b1840";
      ctx.fillRect(Math.round(bx + dir * (6 + k * 40 * (.5 + hash(i + 9)))), Math.round(floor - Math.sin(k * Math.PI) * 26 * hash(i + 3)), 3, 3);
    }
  } else if (motion === "cast") {
    // Hands burn with orbiting glyph sparks.
    for (const side of [-1, 1]) {
      const hx = bx + side * 15 * S, hy = cy - 6;
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 12); g.addColorStop(0, "rgba(255, 90, 160, .8)"); g.addColorStop(1, "rgba(120, 30, 220, 0)");
      ctx.globalAlpha = .7 + Math.sin(t * 16) * .3; ctx.fillStyle = g; ctx.fillRect(hx - 12, hy - 12, 24, 24);
      for (let i = 0; i < 4; i++) { const a = t * 8 * side + i * Math.PI / 2; ctx.fillStyle = "#f2d6ff"; ctx.fillRect(Math.round(hx + Math.cos(a) * 7), Math.round(hy + Math.sin(a) * 7), 2, 2); }
    }
  } else if (motion === "stun") {
    for (let i = 0; i < 4; i++) { const a = t * 5 + i * Math.PI / 2; ctx.globalAlpha = .9; ctx.fillStyle = "#ffe27a"; ctx.fillRect(Math.round(bx + Math.cos(a) * 12), Math.round(by - 36 * S + Math.sin(a) * 3), 2, 2); }
  }
  ctx.restore();
}

/** Wing spread for a motion and height above the floor: flight motions fully open, high hops half open. */
export function wingTarget(motion: BossMotion, aboveFloor: number): number {
  if (motion === "hover" || motion === "air") return 1;
  if (motion === "dash") return .85;
  if (motion === "cast" && aboveFloor > 6) return .9;
  if (aboveFloor > 10) return .7;
  if (motion === "stun" || motion === "kneel") return .35;
  return .5; // Always present on the ground, half-folded with a slow idle beat.
}
