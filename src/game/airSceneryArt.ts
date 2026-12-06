// Procedural pixel-art scenery helpers for Solatri's 3-phase coastal skyline.
// Purely cosmetic renderer-only helpers; no simulation state is touched.

export type SceneryStage = 1 | 2 | 3;

export interface SkylineTower {
  x: number;
  w: number;
  h: number;
  roof: "flat" | "dome" | "spire" | "step" | "slant";
  shade: number; // 0 = light steel, 1 = mid steel, 2 = dark silhouette
  fireSlot?: number; // deterministic explosion/fire seed for phases 2 & 3
}

export const SKYLINE_SPAN = 520;

export const FAR_TOWERS: readonly SkylineTower[] = [
  { x: 6, w: 34, h: 68, roof: "flat", shade: 2 },
  { x: 46, w: 28, h: 92, roof: "step", shade: 2 },
  { x: 90, w: 42, h: 74, roof: "slant", shade: 2 },
  { x: 144, w: 30, h: 108, roof: "spire", shade: 2 },
  { x: 190, w: 48, h: 66, roof: "flat", shade: 2 },
  { x: 252, w: 36, h: 118, roof: "step", shade: 2 },
  { x: 302, w: 34, h: 82, roof: "dome", shade: 2 },
  { x: 350, w: 44, h: 96, roof: "slant", shade: 2 },
  { x: 408, w: 32, h: 78, roof: "flat", shade: 2 },
  { x: 454, w: 46, h: 88, roof: "step", shade: 2 },
];

export const MAIN_TOWERS: readonly SkylineTower[] = [
  { x: 18, w: 38, h: 84, roof: "step", shade: 1, fireSlot: 1 },
  { x: 62, w: 32, h: 62, roof: "slant", shade: 0 },
  { x: 102, w: 42, h: 104, roof: "dome", shade: 0, fireSlot: 2 },
  { x: 152, w: 34, h: 132, roof: "spire", shade: 0, fireSlot: 3 },
  { x: 194, w: 44, h: 76, roof: "flat", shade: 1 },
  { x: 244, w: 46, h: 154, roof: "spire", shade: 0, fireSlot: 4 },
  { x: 302, w: 38, h: 94, roof: "slant", shade: 1, fireSlot: 5 },
  { x: 348, w: 46, h: 112, roof: "dome", shade: 0, fireSlot: 6 },
  { x: 402, w: 36, h: 72, roof: "flat", shade: 1 },
  { x: 446, w: 44, h: 100, roof: "spire", shade: 0, fireSlot: 7 },
];

const RAINBOW_BANDS = ["#c75c82", "#d9c25b", "#59b86b", "#4588e6", "#5e50b8", "#7a44a8"];

export function drawRainbow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const bandW = 9;
  for (let i = 0; i < RAINBOW_BANDS.length; i++) {
    const r = outerR - i * bandW;
    if (r <= 4) break;
    ctx.strokeStyle = RAINBOW_BANDS[i] ?? "#4588e6";
    ctx.lineWidth = bandW;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  stage: SceneryStage,
): void {
  const hi = stage === 1 ? "#f4faff" : stage === 2 ? "#4a3242" : "#242230";
  const mid = stage === 1 ? "#cce6fb" : stage === 2 ? "#322030" : "#181722";
  const lo = stage === 1 ? "#94c4ee" : stage === 2 ? "#211520" : "#100f18";
  const s = Math.max(1, Math.round(scale));
  const rx = x;
  const ry = y;
  ctx.fillStyle = lo;
  ctx.fillRect(rx - 18 * s, ry + 2 * s, 38 * s, 8 * s);
  ctx.fillStyle = mid;
  ctx.fillRect(rx - 16 * s, ry - 2 * s, 34 * s, 9 * s);
  ctx.fillRect(rx - 10 * s, ry - 7 * s, 22 * s, 7 * s);
  ctx.fillStyle = hi;
  ctx.fillRect(rx - 12 * s, ry - 4 * s, 26 * s, 5 * s);
  ctx.fillRect(rx - 6 * s, ry - 9 * s, 14 * s, 6 * s);
}

export function drawTower(
  ctx: CanvasRenderingContext2D,
  bx: number,
  waterY: number,
  t: SkylineTower,
  stage: SceneryStage,
  frame: number,
  reducedMotion: boolean,
): void {
  // In stage 3, towers are sheared/collapsed into jagged ruins.
  const ruinCut = stage === 3 ? Math.floor(t.h * (0.28 + ((t.x % 5) * 0.08))) : 0;
  const h = Math.max(24, t.h - ruinCut);
  const top = waterY - h;
  const w = t.w;

  const body =
    stage === 1
      ? t.shade === 0 ? "#68707a" : t.shade === 1 ? "#4b525c" : "#2b323d"
      : stage === 2
        ? t.shade === 0 ? "#382a34" : t.shade === 1 ? "#291e28" : "#1b141e"
        : t.shade === 0 ? "#1f1d28" : "#15141d";
  const edge = stage === 1 ? "#8a94a0" : stage === 2 ? "#593438" : "#2e242c";
  const dark = stage === 1 ? "#202630" : "#0e0c14";

  // Roof silhouette (intact in stage 1/2, jagged ruin top in stage 3)
  ctx.fillStyle = body;
  if (stage < 3) {
    if (t.roof === "dome") {
      ctx.fillRect(bx + 5, top - 6, w - 10, 6);
      ctx.fillRect(bx + 10, top - 10, w - 20, 4);
    } else if (t.roof === "step") {
      ctx.fillRect(bx + 4, top - 8, w - 8, 8);
      ctx.fillRect(bx + 10, top - 14, w - 20, 6);
    } else if (t.roof === "spire") {
      ctx.fillRect(bx + 6, top - 6, w - 12, 6);
      ctx.fillRect(bx + 11, top - 13, w - 22, 7);
      ctx.fillStyle = edge;
      ctx.fillRect(bx + Math.floor(w / 2) - 1, top - 30, 2, 18);
    } else if (t.roof === "slant") {
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(bx + i * 2, top - (6 - i), Math.max(4, w - i * 3), 2);
      }
    }
  } else {
    // Jagged broken crown + exposed steel rebar
    ctx.fillRect(bx, top - 5, Math.floor(w * 0.35), 5);
    ctx.fillRect(bx + Math.floor(w * 0.62), top - 8, Math.floor(w * 0.32), 8);
    ctx.fillStyle = edge;
    ctx.fillRect(bx + Math.floor(w * 0.42), top - 10, 2, 10);
    ctx.fillRect(bx + Math.floor(w * 0.54), top - 6, 2, 6);
  }

  // Main tower body + border
  ctx.fillStyle = body;
  ctx.fillRect(bx, top, w, h);
  ctx.fillStyle = edge;
  ctx.fillRect(bx + 1, top, 2, h);
  ctx.fillStyle = dark;
  ctx.fillRect(bx, top, 1, h);
  ctx.fillRect(bx + w - 1, top, 1, h);

  // Vertical mullions / pixel windows
  if (t.shade < 2) {
    const winColor = stage === 1 ? "#37414d" : stage === 2 ? "#ff7b3b" : "#3a2328";
    const litChance = stage === 1 ? 0 : stage === 2 ? 3 : 7;
    for (let wy = top + 6; wy < waterY - 8; wy += 7) {
      // Window patterns stay attached to the building, not screen coordinates.
      for (let localX = 5; localX < w - 6; localX += 6) {
        const wx = bx + localX;
        const seedX = t.x + localX;
        if (stage === 1) {
          ctx.fillStyle = ((seedX + wy) % 5 === 0) ? "#99b3c9" : winColor;
          ctx.fillRect(wx, wy, 3, 4);
        } else if (((seedX * 3 + wy) % (litChance + 2)) === 0) {
          ctx.fillStyle = winColor;
          ctx.fillRect(wx, wy, 3, 4);
        }
      }
    }
  }

  // Fires, smoke & explosions on designated towers in phases 2 and 3
  if (stage >= 2 && t.fireSlot !== undefined) {
    const f = reducedMotion ? 0 : frame;
    const fx = bx + Math.floor(w * (0.3 + ((t.fireSlot * 17) % 40) / 100));
    const fy = top + (stage === 2 ? Math.min(22, (t.fireSlot * 5) % 18) : 2);

    // Charred breach / glowing crack in the tower wall
    ctx.fillStyle = "#120c14";
    ctx.fillRect(fx - 7, fy - 2, 15, 7);
    ctx.fillStyle = stage === 2 ? "#7a1f24" : "#42151b";
    ctx.fillRect(fx - 5, fy, 11, 4);

    // Billowing multi-block pixel smoke plume
    const puffs = stage === 3 ? 7 : 5;
    for (let i = 0; i < puffs; i++) {
      const age = ((f * 0.55 + i * 13 + t.fireSlot * 9) % 72);
      const sx = Math.round(fx - age * 0.42 + Math.sin(age * 0.1 + t.fireSlot) * 3);
      const sy = Math.round(fy - 5 - age * 0.95);
      const sz = 5 + Math.floor(age * 0.17);
      ctx.fillStyle = stage === 3 ? "rgba(16, 14, 22, 0.78)" : "rgba(34, 24, 30, 0.66)";
      ctx.fillRect(sx - sz, sy - Math.floor(sz * 0.5), sz * 2, sz);
      ctx.fillRect(sx - Math.floor(sz * 0.6), sy - sz, Math.floor(sz * 1.3), Math.floor(sz * 1.4));
    }

    // Jagged multi-tongue pixel flames
    const tongues = stage === 2 ? 5 : 3;
    for (let k = 0; k < tongues; k++) {
      const ox = (k - Math.floor(tongues / 2)) * 3;
      const wave = reducedMotion ? 2 : Math.abs(((f + t.fireSlot * 7 + k * 5) % 10) - 5);
      const baseH = stage === 2 ? 9 : 5;
      const th = baseH + (k % 2 === 0 ? 4 : 1) + wave;
      ctx.fillStyle = "#c92434";
      ctx.fillRect(fx + ox - 2, fy - th, 4, th + 2);
      ctx.fillStyle = "#ff7a24";
      ctx.fillRect(fx + ox - 1, fy - Math.floor(th * 0.72), 3, Math.floor(th * 0.72) + 1);
      if (th > 7) {
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(fx + ox, fy - Math.floor(th * 0.4), 2, Math.floor(th * 0.4));
      }
    }

    // Periodic wartime pixel explosions + sparks in stage 2
    if (stage === 2 && !reducedMotion) {
      const cycle = (frame + t.fireSlot * 37) % 130;
      if (cycle < 22) {
        const r = 4 + cycle * 1.05;
        ctx.fillStyle = cycle < 7 ? "#fff6c2" : cycle < 14 ? "#ff8c2e" : "rgba(209, 36, 52, 0.65)";
        ctx.beginPath();
        ctx.arc(fx, fy - 5, r, 0, Math.PI * 2);
        ctx.fill();
        if (cycle < 14) {
          ctx.fillStyle = "#ffe680";
          ctx.beginPath();
          ctx.arc(fx, fy - 5, Math.max(2, r * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
        // Flying explosion sparks
        for (let sp = 0; sp < 6; sp++) {
          const ang = (sp * Math.PI * 2) / 6 + t.fireSlot;
          const dist = r + 3 + (sp % 2) * 4;
          ctx.fillStyle = sp % 2 === 0 ? "#ffd166" : "#ff5c38";
          ctx.fillRect(Math.round(fx + Math.cos(ang) * dist), Math.round(fy - 5 + Math.sin(ang) * dist), 2, 2);
        }
      }
    }
  }
}

export function drawWater(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  waterY: number,
  stage: SceneryStage,
  frame: number,
  reducedMotion: boolean,
): void {
  const seaH = h - waterY;
  ctx.fillStyle = stage === 1 ? "#1e6be6" : stage === 2 ? "#1c1830" : "#0e101c";
  ctx.fillRect(0, waterY, w, seaH);
  ctx.fillStyle = stage === 1 ? "#3a8bff" : stage === 2 ? "#3b2030" : "#1c1624";
  ctx.fillRect(0, waterY, w, 4);

  const shift = frame * (reducedMotion ? 0.35 : 0.7);
  for (let row = 0; row < 4; row++) {
    const ry = waterY + 4 + row * 5;
    if (ry >= h) break;
    ctx.fillStyle =
      stage === 1
        ? row % 2 === 0 ? "#6eb5ff" : "#1652ba"
        : stage === 2
          ? row % 2 === 0 ? "#c9512e" : "#2c1928"
          : row % 2 === 0 ? "#4a1e24" : "#151624";
    for (let x = -((shift + row * 23) % 44); x < w; x += 44) {
      ctx.fillRect(x, ry, 18 + (row % 2) * 8, 2);
    }
  }
}

export function drawLibertyLandmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  waterY: number,
  stage: SceneryStage,
  frame: number,
  reducedMotion: boolean,
): void {
  const rx = x;
  const base = stage === 1 ? "#6e7b86" : stage === 2 ? "#352832" : "#1c1a24";
  const statue = stage === 1 ? "#5ab5a2" : stage === 2 ? "#3b5954" : "#223030";
  const hi = stage === 1 ? "#86d6c3" : stage === 2 ? "#59756e" : "#344545";

  // Pedestal
  ctx.fillStyle = base;
  ctx.fillRect(rx - 12, waterY - 22, 24, 22);
  ctx.fillRect(rx - 9, waterY - 32, 18, 10);
  ctx.fillStyle = stage === 1 ? "#94a3b0" : "#4a3740";
  ctx.fillRect(rx - 10, waterY - 22, 2, 22);

  // Robe & torso
  ctx.fillStyle = statue;
  ctx.fillRect(rx - 6, waterY - 62, 12, 30);
  ctx.fillRect(rx - 4, waterY - 70, 8, 8);
  ctx.fillStyle = hi;
  ctx.fillRect(rx - 4, waterY - 60, 2, 26);

  // Head & crown rays
  ctx.fillStyle = statue;
  ctx.fillRect(rx - 3, waterY - 76, 6, 6);
  ctx.fillStyle = hi;
  ctx.fillRect(rx - 5, waterY - 78, 2, 2);
  ctx.fillRect(rx - 1, waterY - 80, 2, 3);
  ctx.fillRect(rx + 3, waterY - 78, 2, 2);

  // Raised right arm & torch
  ctx.fillStyle = statue;
  ctx.fillRect(rx + 3, waterY - 84, 3, 18);
  ctx.fillRect(rx + 2, waterY - 87, 5, 3);
  const flick = reducedMotion ? 0 : (frame >> 2) % 2;
  ctx.fillStyle = stage === 3 ? "#ff5c38" : "#ffd166";
  ctx.fillRect(rx + 3, waterY - 92 - flick, 3, 5 + flick);
  ctx.fillStyle = "#fff5b8";
  ctx.fillRect(rx + 4, waterY - 90, 1, 2);
}

export function drawUsFlag(
  ctx: CanvasRenderingContext2D,
  h: number,
  stage: SceneryStage,
  frame: number,
  reducedMotion: boolean,
  poleX = 34,
): void {
  const poleTop = stage === 3 ? h - 60 : h - 88;
  // Pole + finial
  ctx.fillStyle = stage === 1 ? "#5a6370" : "#2b2833";
  ctx.fillRect(poleX, poleTop, 4, h - poleTop);
  ctx.fillStyle = stage === 1 ? "#a2aebd" : "#494354";
  ctx.fillRect(poleX + 1, poleTop, 1, h - poleTop);
  if (stage < 3) {
    ctx.fillStyle = stage === 1 ? "#cfd8e3" : "#6b5d68";
    ctx.fillRect(poleX - 1, poleTop - 4, 6, 4);
  }

  // Animated waving American flag (13 stripes + blue canton with stars; weathered in p2/p3)
  const segs = stage === 3 ? 9 : 13;
  const speed = stage === 1 ? 0.1 : 0.16;
  const t = frame * speed * (reducedMotion ? 0.5 : 1);
  const red = stage === 1 ? "#c81d25" : stage === 2 ? "#8f2428" : "#5c1f24";
  const white = stage === 1 ? "#f4f7fb" : stage === 2 ? "#b8a9ad" : "#6e6873";
  const blue = stage === 1 ? "#1b3a8a" : stage === 2 ? "#1e2752" : "#181d33";

  for (let i = 0; i < segs; i++) {
    // Keep the hoist anchored; wind waves grow toward the free end of the cloth.
    const reach = i / (segs - 1);
    const wave = reach * (Math.sin(t - i * 0.45) * (stage === 1 ? 3.5 : 4.5)
      + Math.sin(t * 1.7 - i * 0.7) * 0.65);
    const sx = poleX + 4 + i * 3;
    const sy = poleTop + 4 + wave;
    const stripes = stage === 3 ? Math.max(5, 11 - Math.floor(i / 2)) : 11;
    for (let st = 0; st < stripes; st++) {
      ctx.fillStyle = st % 2 === 0 ? red : white;
      ctx.fillRect(sx, sy + st * 2, 3, 2);
    }
    // Blue canton with pixel stars on first 5 columns
    if (i < 5) {
      ctx.fillStyle = blue;
      ctx.fillRect(sx, sy, 3, 12);
      ctx.fillStyle = white;
      if (i % 2 === 0) {
        ctx.fillRect(sx + 1, sy + 2, 1, 1);
        ctx.fillRect(sx + 1, sy + 6, 1, 1);
        ctx.fillRect(sx + 1, sy + 10, 1, 1);
      } else {
        ctx.fillRect(sx + 1, sy + 4, 1, 1);
        ctx.fillRect(sx + 1, sy + 8, 1, 1);
      }
    }
  }
}