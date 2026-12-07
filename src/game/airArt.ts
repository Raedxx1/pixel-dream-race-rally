// Original Canvas 2D pixel art for Solatri, the Thunder Rig, and seven character planes.
// Cosmetic only: animation is derived from simulation state and never feeds back into it.
import { getSkinCanvas, toCanvas } from "./skinSprites";
import { phaseFor, skinById, Grid, type Pose, type SkinId } from "./skins";
import type { AirPlayerBullet, AirRocket } from "./air";
import {
  AIR_SUB,
  type AirBomb,
  type AirEnemyBullet,
  type AirHazard,
  type AirMegaRocket,
  type AirMine,
} from "./airBoss";

export type SolatriExpr = "smug" | "angry" | "hurt" | "panicked" | "embarrassed";

const PAL = {
  ink: "#10131d",
  inkSoft: "#1b2030",
  wrap: "#8f202c",
  wrapDark: "#4d111b",
  wrapLight: "#c13b45",
  glasses: "#090b11",
  glint: "#ffad42",
  rageGlint: "#ff4048",
  crack: "#e8f2ff",
  jacket: "#202432",
  jacketHi: "#424b60",
  stud: "#d8dee9",
  glove: "#303746",
  rigDark: "#171c28",
  rigMid: "#303a4d",
  rigHi: "#59677f",
  red: "#bd2938",
  redHi: "#f0525d",
  yellow: "#f4c542",
  amber: "#ff8c32",
  cyan: "#46e6f2",
  white: "#f7f8ff",
  smoke: "#758095",
  smokeDark: "#424b5e",
} as const;

interface PlaneTheme {
  body: string;
  shade: string;
  accent: string;
  trim: string;
  glass: string;
  style: "rocket" | "biplane" | "cyber" | "chef" | "sleek" | "neon" | "delta";
}

export const PLANE_THEMES: Record<SkinId, PlaneTheme> = {
  dream: {
    body: "#2f6bff",
    shade: "#1d48c4",
    accent: "#ff8a1a",
    trim: "#ffe196",
    glass: "#7be7ff",
    style: "rocket",
  },
  batoot: {
    body: "#ffd60a",
    shade: "#e39a00",
    accent: "#ff7a1a",
    trim: "#fff27a",
    glass: "#7be0ff",
    style: "biplane",
  },
  dreambot: {
    body: "#3b6bff",
    shade: "#1c3fb8",
    accent: "#ff8a1a",
    trim: "#8aa9ff",
    glass: "#a5f3fc",
    style: "cyber",
  },
  shawarma: {
    body: "#fdfdff",
    shade: "#c4c9ee",
    accent: "#6c7bff",
    trim: "#ffffff",
    glass: "#7cf2ff",
    style: "chef",
  },
  mohammed: {
    body: "#3d2275",
    shade: "#2a1650",
    accent: "#ff4fd8",
    trim: "#e07cff",
    glass: "#f4c9ff",
    style: "sleek",
  },
  mizix: {
    body: "#b8434f",
    shade: "#8a2a38",
    accent: "#ecebf2",
    trim: "#ffffff",
    glass: "#b4f1ef",
    style: "neon",
  },
  kemo: {
    body: "#253963",
    shade: "#14234d",
    accent: "#08b5e3",
    trim: "#e4eaf1",
    glass: "#6be4ff",
    style: "delta",
  },
  gold: { body: "#f2b632", shade: "#b9781a", accent: "#ffffff", trim: "#ffe58a", glass: "#fff3c9", style: "rocket" },
  shadow: { body: "#1b1326", shade: "#0b0812", accent: "#ff3b1f", trim: "#7c3aed", glass: "#a855f7", style: "rocket" },
};

export interface CharacterPlaneOptions {
  frame: number;
  vy: number;
  vx: number;
  dodgeTimer: number;
  fireFlash: number;
  rocketFlash: number;
  charge: number;
  hitFlash: number;
  secondWindFlash: number;
  focus: boolean;
  hearts: number;
  spawnTimer: number;
}

export interface ThunderRigOptions {
  frame: number;
  phase: string;
  attack: string;
  attackTimer: number;
  hitFlash: number;
  overheat: boolean;
  taunting: boolean;
  ejected?: boolean;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function line(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size = 2,
) {
  const steps = Math.max(Math.abs(Math.round(x1 - x0)), Math.abs(Math.round(y1 - y0)), 1);
  for (let i = 0; i <= steps; i++) {
    px(
      ctx,
      x0 + ((x1 - x0) * i) / steps - size / 2,
      y0 + ((y1 - y0) * i) / steps - size / 2,
      size,
      size,
      color,
    );
  }
}

/** Five readable banking poses, shared by every aircraft without affecting physics. */
export function planeBankFrame(vy: number): -2 | -1 | 0 | 1 | 2 {
  if (vy <= -300) return -2;
  if (vy <= -100) return -1;
  if (vy >= 300) return 2;
  if (vy >= 100) return 1;
  return 0;
}

const planeBodies = new Map<SkinId, HTMLCanvasElement>();
const planeFlashBodies = new Map<SkinId, HTMLCanvasElement>();

function emblem(g: Grid, id: SkinId, color: string) {
  // Small geometric squadron marks; no real-world logos or insignia.
  if (id === "dream" || id === "gold" || id === "shadow") {
    g.rect(29, 16, 5, 2, color);
    g.rect(31, 14, 2, 6, color);
  } else if (id === "batoot") {
    g.rect(28, 15, 6, 2, color);
    g.rect(29, 18, 4, 1, color);
  } else if (id === "dreambot") {
    g.rect(28, 14, 2, 6, color);
    g.rect(32, 14, 2, 6, color);
    g.rect(30, 16, 2, 2, color);
  } else if (id === "shawarma") {
    g.rect(28, 15, 7, 2, color);
    g.rect(30, 18, 4, 1, color);
  } else if (id === "mohammed") {
    g.rect(29, 14, 2, 6, color);
    g.rect(32, 15, 2, 4, color);
  } else if (id === "mizix") {
    g.set(28, 15, color);
    g.set(30, 14, color);
    g.set(32, 15, color);
    g.set(30, 17, color);
  } else {
    g.rect(27, 15, 3, 4, color);
    g.rect(32, 15, 3, 4, color);
    g.rect(30, 16, 2, 2, color);
  }
}

function buildPlaneBody(id: SkinId): HTMLCanvasElement {
  const t = PLANE_THEMES[id];
  const g = new Grid(56, 34);

  if (t.style === "rocket") {
    g.tri(12, 15, 8, 3, 23, 12, t.accent);
    g.tri(18, 19, 9, 31, 36, 22, t.shade);
    g.tri(25, 17, 20, 28, 38, 20, t.body);
    g.ellipse(28, 16, 20, 7, t.body, t.trim, t.shade);
    g.tri(35, 10, 53, 16, 35, 22, t.body);
    g.tri(43, 13, 53, 16, 43, 19, t.accent);
    g.rect(12, 14, 7, 4, t.shade);
    emblem(g, id, t.accent);
  } else if (t.style === "biplane") {
    g.rect(18, 4, 20, 4, t.accent);
    g.rect(16, 5, 24, 2, t.trim);
    g.rect(18, 25, 22, 4, t.accent);
    g.rect(16, 26, 25, 2, t.trim);
    g.rect(21, 8, 2, 18, t.shade);
    g.rect(35, 8, 2, 18, t.shade);
    g.tri(12, 15, 9, 7, 19, 13, t.accent);
    g.ellipse(29, 17, 20, 7, t.body, t.trim, t.shade);
    g.ellipse(46, 17, 6, 6, t.accent, t.trim, t.shade);
    g.rect(9, 14, 8, 5, t.shade);
    emblem(g, id, t.accent);
  } else if (t.style === "cyber") {
    g.tri(10, 15, 7, 3, 17, 12, t.accent);
    g.tri(15, 19, 10, 31, 21, 23, t.accent);
    g.tri(20, 16, 10, 25, 37, 23, t.shade);
    g.tri(23, 15, 19, 5, 34, 12, t.body);
    g.rect(12, 12, 30, 11, t.body);
    g.tri(36, 11, 52, 16, 36, 23, t.body);
    g.rect(17, 13, 25, 3, t.trim);
    g.rect(43, 15, 9, 3, t.accent);
    g.rect(8, 14, 7, 6, t.shade);
    emblem(g, id, t.accent);
  } else if (t.style === "chef") {
    g.tri(12, 14, 10, 5, 20, 12, t.accent);
    g.rect(9, 5, 5, 3, t.trim);
    g.rect(13, 3, 5, 5, t.trim);
    g.tri(19, 18, 13, 29, 38, 22, t.accent);
    g.ellipse(29, 16, 20, 7, t.body, t.trim, t.shade);
    g.tri(37, 10, 51, 15, 39, 22, t.body);
    g.rect(43, 14, 9, 4, t.accent);
    g.rect(11, 14, 7, 5, t.shade);
    g.rect(20, 20, 18, 2, t.trim);
    emblem(g, id, t.accent);
  } else if (t.style === "sleek") {
    g.tri(12, 14, 11, 4, 20, 12, t.accent);
    g.tri(16, 18, 15, 29, 28, 21, t.accent);
    g.tri(21, 17, 12, 25, 39, 19, t.shade);
    g.ellipse(30, 16, 20, 5, t.body, t.trim, t.shade);
    g.tri(34, 11, 54, 16, 34, 20, t.body);
    g.tri(43, 14, 54, 16, 43, 17, t.accent);
    g.rect(10, 14, 9, 4, t.shade);
    g.rect(25, 20, 14, 2, t.accent);
    emblem(g, id, t.accent);
  } else if (t.style === "neon") {
    g.tri(13, 14, 5, 4, 12, 13, t.accent);
    g.tri(18, 13, 17, 3, 24, 12, t.accent);
    g.tri(16, 19, 7, 28, 20, 24, t.accent);
    g.tri(22, 19, 18, 31, 34, 22, t.shade);
    g.ellipse(28, 16, 18, 7, t.body, t.trim, t.shade);
    g.tri(34, 10, 50, 14, 38, 22, t.body);
    g.tri(43, 13, 53, 13, 47, 18, t.accent);
    g.rect(9, 14, 7, 5, t.shade);
    emblem(g, id, t.trim);
  } else {
    g.tri(12, 14, 9, 4, 21, 12, t.accent);
    g.tri(17, 18, 7, 30, 40, 21, t.body);
    g.tri(25, 17, 17, 26, 39, 20, t.shade);
    g.ellipse(29, 16, 20, 6, t.body, t.trim, t.shade);
    g.tri(36, 11, 53, 16, 36, 21, t.body);
    g.rect(43, 15, 10, 3, t.accent);
    g.rect(10, 14, 8, 5, t.shade);
    g.rect(21, 20, 17, 2, t.accent);
    emblem(g, id, t.accent);
  }

  g.outline(PAL.ink);
  return toCanvas(g);
}

function planeBody(id: SkinId): HTMLCanvasElement {
  let canvas = planeBodies.get(id);
  if (!canvas) {
    canvas = buildPlaneBody(id);
    planeBodies.set(id, canvas);
  }
  return canvas;
}

function planeFlashBody(id: SkinId): HTMLCanvasElement {
  let canvas = planeFlashBodies.get(id);
  if (!canvas) {
    const base = planeBody(id);
    canvas = document.createElement("canvas");
    canvas.width = base.width;
    canvas.height = base.height;
    const bodyCtx = canvas.getContext("2d");
    if (!bodyCtx) throw new Error("no 2d context");
    bodyCtx.imageSmoothingEnabled = false;
    bodyCtx.drawImage(base, 0, 0);
    bodyCtx.globalCompositeOperation = "source-atop";
    bodyCtx.fillStyle = PAL.white;
    bodyCtx.fillRect(0, 0, canvas.width, canvas.height);
    planeFlashBodies.set(id, canvas);
  }
  return canvas;
}

const HEAD_CROPS: Record<SkinId, readonly [number, number, number, number]> = {
  dream: [2, 0, 20, 17],
  batoot: [3, 0, 18, 17],
  dreambot: [2, 0, 20, 19],
  shawarma: [3, 0, 20, 17],
  mohammed: [3, 0, 18, 13],
  mizix: [4, 0, 16, 17],
  kemo: [5, 0, 15, 15],
  gold: [2, 0, 20, 17],
  shadow: [2, 0, 20, 17],
};

function drawCockpitPilot(ctx: CanvasRenderingContext2D, id: SkinId, opts: CharacterPlaneOptions) {
  const pose: Pose = {
    st: opts.fireFlash > 0 || opts.charge > 0 ? "attack" : opts.focus ? "crouch" : "idle",
    ph: phaseFor(opts.fireFlash > 0 || opts.charge > 0 ? "attack" : "idle", opts.frame, opts.vy),
  };
  const sprite = getSkinCanvas(skinById(id), pose);
  const crop = HEAD_CROPS[id];
  if (sprite) ctx.drawImage(sprite, crop[0], crop[1], crop[2], crop[3], -7, -15, 14, 12);

  // Cockpit rim leaves the original face completely visible.
  px(ctx, -9, -4, 18, 2, PAL.ink);
  px(ctx, -8, -5, 16, 1, PLANE_THEMES[id].glass);
  px(ctx, -9, -15, 2, 11, PAL.ink);
  px(ctx, 7, -15, 2, 11, PAL.ink);
  px(ctx, -6, -16, 12, 1, PAL.ink);
  px(ctx, 5, -14, 1, 5, PAL.white);
}

function drawSmokeTrail(ctx: CanvasRenderingContext2D, frame: number, heavy: boolean) {
  const count = heavy ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const age = (frame + i * 7) % 24;
    const x = -30 - age - i * 3;
    const y = 2 - Math.floor(age / 5) + (i % 2 ? 3 : -2);
    const size = 2 + Math.floor(age / 8);
    px(ctx, x, y, size, size, age % 3 === 0 ? PAL.smoke : PAL.smokeDark);
  }
}

/** A 52x30 plane with the selected character's actual sprite head in its cockpit. */
export function drawCharacterPlane(
  ctx: CanvasRenderingContext2D,
  skinId: SkinId,
  cx: number,
  cy: number,
  opts: CharacterPlaneOptions,
): void {
  const theme = PLANE_THEMES[skinId] ?? PLANE_THEMES.dream;
  const idleBob =
    opts.vy === 0 && opts.dodgeTimer === 0
      ? ([0, -1, 0, 1][Math.floor(opts.frame / 8) % 4] ?? 0)
      : 0;
  const bank = planeBankFrame(opts.vy);

  ctx.save();
  ctx.translate(Math.round(cx) - opts.spawnTimer * 2, Math.round(cy) + idleBob);
  if (opts.dodgeTimer > 0) {
    const scales = [1, 0.5, 0.16, -0.5, -1, -0.5] as const;
    ctx.scale(1, scales[(14 - opts.dodgeTimer + 600) % 6] ?? 1);
    px(ctx, -31, -12, 8, 2, theme.accent);
    px(ctx, -35, 10, 12, 2, theme.trim);
  } else {
    ctx.rotate(bank * 0.075);
  }

  if (opts.hitFlash > 0) ctx.translate(opts.hitFlash % 2 === 0 ? -1 : 1, 0);
  const recoil = opts.rocketFlash > 4 ? -4 : opts.fireFlash > 0 ? -2 : 0;
  ctx.translate(recoil, 0);

  if (opts.hearts === 1) drawSmokeTrail(ctx, opts.frame, false);

  // Engine flare reacts separately to acceleration, focus, and Second Wind.
  const boosting = opts.vx > 100;
  const flare = boosting ? 12 + (opts.frame % 4) * 2 : opts.focus ? 3 : 6 + (opts.frame % 3) * 2;
  const flameColor = opts.secondWindFlash > 0 ? PAL.yellow : theme.accent;
  px(ctx, -29 - flare, -3, flare, 6, PAL.ink);
  px(ctx, -29 - flare, -2, flare, 4, flameColor);
  px(ctx, -29 - Math.floor(flare / 2), -1, Math.floor(flare / 2), 2, PAL.white);

  const flashing = opts.hitFlash > 0 && opts.hitFlash % 4 < 2;
  ctx.drawImage(flashing ? planeFlashBody(skinId) : planeBody(skinId), -28, -17);

  // Four-phase propeller loop stays crisp at display density.
  const propPhase = opts.frame % 4;
  const propH = [16, 10, 4, 10][propPhase] ?? 10;
  px(ctx, 27, -Math.floor(propH / 2), 2, propH, propPhase === 2 ? theme.trim : PAL.white);
  if (propPhase === 2) px(ctx, 24, -1, 8, 2, PAL.white);

  drawCockpitPilot(ctx, skinId, opts);

  // Air brakes visibly open while moving left.
  if (opts.vx < -100 && opts.dodgeTimer === 0) {
    px(ctx, -2, 11, 10, 3, PAL.ink);
    px(ctx, -1, 11, 8, 2, theme.accent);
    px(ctx, 1, -13, 3, 5, PAL.ink);
    px(ctx, 2, -12, 1, 4, theme.trim);
  }

  // Alternating barrel flashes line up with the two simulated gun barrels.
  if (opts.fireFlash > 0) {
    const my = Math.floor(opts.frame / 3) % 2 === 0 ? -4 : 3;
    px(ctx, 26, my - 2, 7, 5, PAL.cyan);
    px(ctx, 29, my - 1, 6, 3, PAL.white);
  }
  if (opts.rocketFlash > 0) {
    const puff = 8 - opts.rocketFlash;
    px(ctx, 21 + puff, 5, 5, 5, PAL.smoke);
    px(ctx, 25 + puff, 8, 3, 3, PAL.smokeDark);
    px(ctx, 25, -4, 9, 8, PAL.amber);
    px(ctx, 28, -2, 7, 4, PAL.white);
  }

  // Three-stage charge ring, rather than an opaque circle hiding the nose.
  if (opts.charge > 0) {
    const stage = opts.charge >= 30 ? 3 : opts.charge >= 20 ? 2 : 1;
    const chargeColor = stage === 3 ? PAL.white : stage === 2 ? PAL.yellow : PAL.cyan;
    ctx.strokeStyle = chargeColor;
    ctx.lineWidth = stage;
    ctx.beginPath();
    ctx.arc(27, 0, 4 + stage * 2, -Math.PI * 0.75, Math.PI * 0.75);
    ctx.stroke();
    px(ctx, 26, -1, 3 + stage, 3, chargeColor);
  }

  if (opts.secondWindFlash > 0) {
    ctx.strokeStyle = PAL.yellow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + ((36 - opts.secondWindFlash) % 4), 0, Math.PI * 2);
    ctx.stroke();
  }

  if (opts.focus) {
    ctx.strokeStyle = PAL.cyan;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    px(ctx, -2, -2, 4, 4, PAL.white);
    px(ctx, -1, -1, 2, 2, PAL.cyan);
  }

  ctx.restore();
}

type BossPose = "crossed" | "taunt" | "point" | "throw" | "gatling" | "overheat";

function bossPose(opts: ThunderRigOptions): BossPose {
  if (opts.overheat) return "overheat";
  if (opts.attack === "a2_pods" || opts.attack === "c2_megarocket") return "point";
  if (opts.attack === "b1_carpet" || opts.attack === "b3_mines") return "throw";
  if (opts.attack === "b4_spiral" || opts.attack === "c3_curtain" || opts.attack === "c4_rage")
    return "gatling";
  if (opts.taunting) return "taunt";
  return "crossed";
}

function drawSolatriCockpit(ctx: CanvasRenderingContext2D, opts: ThunderRigOptions) {
  const pose = bossPose(opts);
  const bob = [0, 0, -1, 0][Math.floor(opts.frame / 8) % 4] ?? 0;
  const angry = opts.phase === "p3" || opts.phase === "t23";
  const hurt = opts.phase === "t12" || opts.phase === "t23" || opts.hitFlash > 1;
  const flutter = [0, 1, 2, 1][Math.floor(opts.frame / 5) % 4] ?? 0;

  // Wrap tail flutters behind the head, always plain dark red.
  px(ctx, 5, -39 + bob, 10 + flutter, 4, PAL.ink);
  px(ctx, 6, -38 + bob, 9 + flutter, 2, PAL.wrapDark);
  px(ctx, 13 + flutter, -35 + bob, 5, 3, PAL.wrap);

  // Jacket shoulders and torso.
  px(ctx, -16, -28 + bob, 29, 18, PAL.ink);
  px(ctx, -14, -27 + bob, 25, 15, PAL.jacket);
  px(ctx, -12, -26 + bob, 4, 12, PAL.jacketHi);
  px(ctx, 5, -26 + bob, 4, 12, PAL.jacketHi);
  px(ctx, -10, -24 + bob, 2, 2, PAL.stud);
  px(ctx, 6, -24 + bob, 2, 2, PAL.stud);
  px(ctx, -2, -24 + bob, 2, 12, PAL.wrapDark);

  const shoulderY = -24 + bob;
  if (pose === "crossed") {
    line(ctx, -13, shoulderY, 5, -15 + bob, PAL.jacketHi, 4);
    line(ctx, 9, shoulderY, -7, -15 + bob, PAL.jacket, 4);
    px(ctx, 4, -17 + bob, 5, 4, PAL.glove);
    px(ctx, -9, -17 + bob, 5, 4, PAL.glove);
  } else if (pose === "point") {
    line(ctx, -12, shoulderY, -23, -31 + bob, PAL.jacketHi, 4);
    line(ctx, -23, -31 + bob, -31, -31 + bob, PAL.glove, 3);
    px(ctx, -34, -32 + bob, 5, 2, PAL.stud);
    line(ctx, 8, shoulderY, 5, -13 + bob, PAL.jacket, 4);
  } else if (pose === "throw") {
    const lift = Math.min(6, Math.floor(opts.attackTimer / 5));
    line(ctx, -12, shoulderY, -18, -33 - lift + bob, PAL.jacketHi, 4);
    px(ctx, -21, -37 - lift + bob, 6, 5, PAL.glove);
    px(ctx, -20, -43 - lift + bob, 5, 5, PAL.ink);
    px(ctx, -19, -42 - lift + bob, 3, 3, PAL.red);
    line(ctx, 8, shoulderY, 4, -13 + bob, PAL.jacket, 4);
  } else if (pose === "gatling") {
    line(ctx, -12, shoulderY, -18, -11 + bob, PAL.jacketHi, 4);
    line(ctx, 8, shoulderY, -2, -10 + bob, PAL.jacket, 4);
    px(ctx, -20, -13 + bob, 5, 4, PAL.glove);
    px(ctx, -4, -12 + bob, 5, 4, PAL.glove);
  } else if (pose === "overheat") {
    line(ctx, -12, shoulderY, -20, -38 + bob, PAL.jacketHi, 4);
    line(ctx, 8, shoulderY, 16, -38 + bob, PAL.jacket, 4);
    px(ctx, -23, -41 + bob, 6, 5, PAL.glove);
    px(ctx, 14, -41 + bob, 6, 5, PAL.glove);
  } else {
    line(ctx, -12, shoulderY, -19, -18 + bob, PAL.jacketHi, 4);
    line(ctx, 8, shoulderY, 10, -37 + bob, PAL.jacket, 4);
    px(ctx, 8, -40 + bob, 5, 5, PAL.glove);
    px(ctx, 10, -39 + bob, 4, 2, PAL.stud);
  }

  // Covered head: no skin is drawn anywhere.
  px(ctx, -9, -45 + bob, 18, 19, PAL.ink);
  px(ctx, -11, -41 + bob, 22, 12, PAL.ink);
  px(ctx, -8, -44 + bob, 16, 17, PAL.wrap);
  px(ctx, -10, -40 + bob, 20, 10, PAL.wrap);
  px(ctx, -7, -43 + bob, 14, 4, PAL.wrapLight);
  px(ctx, -9, -32 + bob, 18, 5, PAL.wrapDark);
  px(ctx, 3, -42 + bob, 5, 3, PAL.wrapLight);

  // Two separate sunglasses lenses, bridge, animated glints, and damage cracks.
  px(ctx, -11, -40 + bob, 22, 8, PAL.ink);
  px(ctx, -10, -39 + bob, 9, 6, PAL.glasses);
  px(ctx, 2, -39 + bob, 9, 6, PAL.glasses);
  px(ctx, -1, -38 + bob, 3, 2, PAL.glasses);
  const glint = angry ? PAL.rageGlint : PAL.glint;
  const glintShift = Math.floor(opts.frame / 12) % 2;
  px(ctx, -8 + glintShift, -38 + bob, 4, 2, glint);
  px(ctx, 4 + glintShift, -38 + bob, 4, 2, glint);
  if (hurt) {
    px(ctx, 6, -40 + bob, 1, 7, PAL.crack);
    px(ctx, 4, -36 + bob, 5, 1, PAL.crack);
  }

  // Headset and mic.
  px(ctx, 9, -39 + bob, 3, 8, PAL.jacketHi);
  px(ctx, 10, -32 + bob, 7, 2, PAL.stud);
  px(ctx, 15, -31 + bob, 3, 3, PAL.ink);
}

function drawRocketPod(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  deploy: number,
  frame: number,
) {
  px(ctx, x - 2, y + 7, 24, 5, PAL.ink);
  px(ctx, x, y - deploy, 20, 10, PAL.ink);
  px(ctx, x + 1, y + 1 - deploy, 18, 7, PAL.rigDark);
  for (let i = 0; i < 3; i++) {
    px(ctx, x + 2 + i * 6, y + 2 - deploy, 4, 4, PAL.redHi);
    px(ctx, x + 3 + i * 6, y + 3 - deploy, 2, 2, frame % 12 < 6 ? PAL.yellow : PAL.red);
  }
  if (deploy > 0) {
    px(ctx, x - 3, y + 5, 4, 8, PAL.rigHi);
    px(ctx, x + 19, y + 5, 4, 8, PAL.rigHi);
  }
}

function drawSteam(ctx: CanvasRenderingContext2D, frame: number, heavy: boolean) {
  const count = heavy ? 5 : 3;
  for (let i = 0; i < count; i++) {
    const age = (frame + i * 7) % 28;
    const x = -20 + i * 10 + (i % 2 ? Math.floor(age / 7) : -Math.floor(age / 9));
    const y = -34 - age;
    const size = 3 + Math.floor(age / 7);
    px(ctx, x, y, size, size, age % 2 ? PAL.smoke : PAL.white);
  }
}

/** Solatri's armored hover-gunship with expressive pilot poses and attack-linked machinery. */
export function drawThunderRig(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  opts: ThunderRigOptions,
): void {
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  const white = opts.hitFlash > 1;
  const hull = white ? PAL.white : PAL.rigMid;
  const dark = white ? PAL.white : PAL.rigDark;
  const hi = white ? PAL.white : PAL.rigHi;
  const red = white ? PAL.white : PAL.red;
  const transition = opts.phase === "t12" || opts.phase === "t23";
  if (transition) ctx.translate(opts.frame % 4 < 2 ? -1 : 1, 0);

  // Hover shadow and twin animated exhausts.
  px(ctx, -30, 27, 60, 3, "rgba(10, 12, 22, 0.35)");
  const jetLen = 12 + (opts.frame % 5) * 2;
  for (const y of [-12, 9]) {
    px(ctx, 39, y - 2, jetLen + 4, 9, PAL.ink);
    px(ctx, 40, y - 1, jetLen, 7, PAL.amber);
    px(ctx, 40, y + 1, Math.floor(jetLen * 0.65), 3, PAL.yellow);
    px(ctx, 40, y + 1, Math.floor(jetLen * 0.35), 2, PAL.white);
  }

  // Swept tail fins make the silhouette read as an aircraft, not a rectangle.
  px(ctx, 25, -29, 20, 14, PAL.ink);
  px(ctx, 31, -34, 10, 7, PAL.ink);
  px(ctx, 27, -27, 16, 10, red);
  px(ctx, 32, -32, 7, 6, PAL.redHi);
  px(ctx, 25, 17, 20, 14, PAL.ink);
  px(ctx, 31, 29, 10, 7, PAL.ink);
  px(ctx, 27, 19, 16, 10, red);
  px(ctx, 32, 29, 7, 5, PAL.redHi);

  const podsDeployed = opts.attack === "a2_pods" || opts.attack === "c2_megarocket";
  const deploy = podsDeployed ? Math.min(5, Math.floor(opts.attackTimer / 5)) : 0;
  drawRocketPod(ctx, -29, -31, deploy, opts.frame);
  drawRocketPod(ctx, 10, -31, deploy, opts.frame + 4);

  // Stepped armored nose and broad hull.
  px(ctx, -48, -10, 91, 23, PAL.ink);
  px(ctx, -43, -17, 80, 36, PAL.ink);
  px(ctx, -52, -5, 10, 13, PAL.ink);
  px(ctx, -46, -9, 87, 21, hull);
  px(ctx, -41, -15, 76, 32, hull);
  px(ctx, -41, 5, 76, 12, dark);
  px(ctx, -38, -13, 68, 4, hi);
  px(ctx, -47, -7, 8, 15, dark);
  px(ctx, -51, -3, 6, 9, hi);

  // Layered red stripe and individual hazard chevrons.
  px(ctx, -39, -4, 73, 6, PAL.ink);
  px(ctx, -37, -3, 69, 4, red);
  px(ctx, -32, -2, 26, 1, PAL.redHi);
  for (let i = 0; i < 5; i++) {
    const x = -29 + i * 13;
    px(ctx, x, 10, 7, 3, PAL.yellow);
    px(ctx, x + 3, 13, 4, 2, PAL.yellow);
  }

  // Front cannon: visible 18-frame charge and volley-linked muzzle flash.
  px(ctx, -55, -7, 15, 12, PAL.ink);
  px(ctx, -54, -5, 13, 8, dark);
  px(ctx, -58, -3, 6, 4, hi);
  if (opts.attack === "a1_cannon") {
    const charging = opts.attackTimer < 18;
    const sinceVolley = (opts.attackTimer - 18 + 360) % 36;
    if (charging) {
      const r = 2 + Math.floor(opts.attackTimer / 6);
      px(ctx, -61 - r, -r, r * 2, r * 2, opts.attackTimer % 6 < 3 ? PAL.yellow : PAL.amber);
    } else if (opts.attackTimer >= 18 && sinceVolley < 4) {
      px(ctx, -65, -6, 9, 10, PAL.amber);
      px(ctx, -68, -3, 10, 4, PAL.white);
    }
  }

  // Rear bomb bay opens only for carpet bombing.
  if (opts.attack === "b1_carpet") {
    px(ctx, 4, 16, 23, 7, PAL.ink);
    px(ctx, 6, 17, 8, 7, PAL.rigHi);
    px(ctx, 18, 17, 8, 7, PAL.rigHi);
    px(ctx, 13, 20, 6, 7, PAL.red);
    px(ctx, 15, 26, 2, 3, PAL.yellow);
  }

  // Rotating gatling with three barrels and a separate laser emitter.
  px(ctx, -27, 17, 29, 11, PAL.ink);
  px(ctx, -24, 19, 24, 7, dark);
  const spinning = opts.attack === "b4_spiral" || opts.attack === "c4_rage";
  const barrelY = spinning ? 20 + (opts.frame % 3) : 22;
  for (let i = 0; i < 3; i++) px(ctx, -34, barrelY + i * 3, 12, 2, i === 1 ? PAL.stud : PAL.rigHi);
  px(ctx, -29, 21, 5, 6, red);
  if (opts.attack === "c1_laser" || opts.attack === "c4_rage") {
    px(ctx, -42, 18, 14, 7, PAL.ink);
    px(ctx, -44, 20, 8, 3, PAL.redHi);
    px(ctx, -47, 19, 4, 5, opts.frame % 8 < 4 ? PAL.white : PAL.rageGlint);
  }

  // Exposed power core becomes a strong phase-three focal point.
  if (opts.phase === "p3" || opts.phase === "t23") {
    px(ctx, 7, -1, 17, 15, PAL.ink);
    px(ctx, 10, 2, 11, 9, PAL.rageGlint);
    px(ctx, 12, 3, 7, 7, opts.frame % 8 < 4 ? PAL.white : PAL.amber);
    px(ctx, 8, -3, 4, 5, PAL.rigHi);
    px(ctx, 21, 10, 4, 5, PAL.rigHi);
  }

  if (!opts.ejected) drawSolatriCockpit(ctx, opts);

  // Cockpit foreground and armored rim occlude the lower torso naturally.
  px(ctx, -18, -14, 34, 6, PAL.ink);
  px(ctx, -15, -14, 28, 3, hi);
  px(ctx, 11, -24, 4, 12, PAL.ink);
  px(ctx, 12, -22, 2, 8, PAL.cyan);

  // Dents, sparks, and smoke increase by phase without changing collision.
  if (opts.phase !== "entrance" && opts.phase !== "p1") {
    px(ctx, -27, -12, 11, 3, PAL.ink);
    px(ctx, -24, -15, 3, 5, PAL.ink);
    px(ctx, 27, 4, 7, 3, PAL.ink);
    if (opts.frame % 14 < 4) {
      px(ctx, -23, -17, 3, 3, PAL.yellow);
      px(ctx, -20, -20, 2, 2, PAL.white);
    }
  }
  if (opts.phase === "p3" || opts.phase === "t23") drawSteam(ctx, opts.frame, false);
  if (opts.overheat) drawSteam(ctx, opts.frame, true);
  if (transition && opts.frame % 6 < 3) {
    line(ctx, -38, -20, -31, -27, PAL.cyan, 2);
    line(ctx, 28, 15, 35, 21, PAL.yellow, 2);
  }

  ctx.restore();
}

/** Full-body, bloodless cartoon ejection pose for the defeat scene. */
export function drawSolatriParachutist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  expr: "panicked" | "embarrassed",
  frame: number,
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const sway = Math.round(Math.sin(frame / 18) * 2);
  ctx.translate(sway, 0);
  const kick = frame % 16 < 8 ? 2 : -1;

  // Boots and kicking legs.
  line(ctx, -5, 19, -8 - kick, 29, PAL.jacket, 5);
  line(ctx, 5, 19, 8 + kick, 29, PAL.jacketHi, 5);
  px(ctx, -12 - kick, 28, 8, 4, PAL.ink);
  px(ctx, 5 + kick, 28, 8, 4, PAL.ink);

  // Jacket, studs, and one shaking fist.
  px(ctx, -11, 3, 22, 20, PAL.ink);
  px(ctx, -9, 4, 18, 17, PAL.jacket);
  px(ctx, -7, 5, 4, 14, PAL.jacketHi);
  px(ctx, 4, 6, 2, 2, PAL.stud);
  px(ctx, -5, 9, 2, 2, PAL.stud);
  line(ctx, -8, 7, -15, -7, PAL.jacketHi, 4);
  px(ctx, -17, -11, 5, 6, PAL.glove);
  const fistY = expr === "embarrassed" ? -2 + (frame % 6 < 3 ? -2 : 1) : 4;
  line(ctx, 8, 7, 17, fistY, PAL.jacket, 4);
  px(ctx, 15, fistY - 4, 7, 6, PAL.glove);
  px(ctx, 19, fistY - 5, 3, 2, PAL.stud);

  // Covered head and fluttering cloth tail.
  px(ctx, 7, -9, 10 + (frame % 8 < 4 ? 2 : 0), 3, PAL.wrapDark);
  px(ctx, -9, -16, 18, 20, PAL.ink);
  px(ctx, -11, -11, 22, 12, PAL.ink);
  px(ctx, -8, -15, 16, 17, PAL.wrap);
  px(ctx, -10, -10, 20, 9, PAL.wrap);
  px(ctx, -7, -14, 14, 4, PAL.wrapLight);
  px(ctx, -8, -3, 16, 5, PAL.wrapDark);
  px(ctx, -10, -11, 20, 7, PAL.glasses);
  px(ctx, -8, -10, 6, 3, PAL.glint);
  px(ctx, 3, -10, 6, 3, PAL.glint);
  if (expr === "embarrassed") {
    px(ctx, 5, -12, 1, 8, PAL.crack);
    px(ctx, 3, -8, 5, 1, PAL.crack);
  }
  px(ctx, 9, -8, 3, 7, PAL.jacketHi);
  px(ctx, 10, -2, 6, 2, PAL.stud);
  ctx.restore();
}

/** A 48x48 dialogue portrait with expressive lenses, wrap flutter, and jacket detail. */
export function drawSolatriPortrait(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  expr: SolatriExpr,
  frame: number,
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const s = size / 48;
  ctx.scale(s, s);

  px(ctx, 0, 0, 48, 48, "#171426");
  px(ctx, 2, 2, 44, 44, "#292039");
  for (let i = 0; i < 4; i++) px(ctx, 4 + i * 11, 4, 5, 1, "#47314f");

  const bob =
    expr === "panicked"
      ? frame % 4 < 2
        ? -1
        : 1
      : ([0, 0, -1, 0][Math.floor(frame / 8) % 4] ?? 0);
  const flutter = [0, 1, 2, 1][Math.floor(frame / 5) % 4] ?? 0;
  px(ctx, 32, 11 + bob, 10 + flutter, 5, PAL.wrapDark);
  px(ctx, 38 + flutter, 15 + bob, 6, 4, PAL.wrap);

  // Studded leather jacket and fingerless glove adjusting the glasses.
  px(ctx, 5, 34, 38, 14, PAL.ink);
  px(ctx, 8, 34, 32, 14, PAL.jacket);
  px(ctx, 10, 36, 7, 12, PAL.jacketHi);
  px(ctx, 31, 36, 7, 12, PAL.jacketHi);
  for (const sx of [11, 17, 31, 36]) px(ctx, sx, 37, 2, 2, PAL.stud);
  px(ctx, 21, 35, 6, 13, PAL.wrapDark);
  if (expr === "smug") {
    line(ctx, 36, 39, 39, 24 + bob, PAL.jacketHi, 5);
    px(ctx, 37, 21 + bob, 6, 6, PAL.glove);
    px(ctx, 39, 20 + bob, 4, 2, PAL.stud);
  } else if (expr === "angry" || expr === "panicked") {
    line(ctx, 9, 39, 3, 29, PAL.jacketHi, 5);
    px(ctx, 0, 25, 7, 6, PAL.glove);
  }

  // Fully covered head with stepped cloth folds.
  px(ctx, 10, 6 + bob, 28, 29, PAL.ink);
  px(ctx, 8, 13 + bob, 32, 16, PAL.ink);
  px(ctx, 12, 7 + bob, 24, 26, PAL.wrap);
  px(ctx, 10, 14 + bob, 28, 13, PAL.wrap);
  px(ctx, 13, 8 + bob, 22, 7, PAL.wrapLight);
  px(ctx, 11, 25 + bob, 26, 8, PAL.wrapDark);
  px(ctx, 15, 10 + bob, 15, 2, "#d55458");
  px(ctx, 29, 12 + bob, 6, 4, PAL.wrapLight);

  px(ctx, 8, 16 + bob, 32, 11, PAL.ink);
  px(ctx, 10, 18 + bob, 13, 7, PAL.glasses);
  px(ctx, 26, 18 + bob, 13, 7, PAL.glasses);
  px(ctx, 22, 19 + bob, 5, 3, PAL.glasses);
  const glint = expr === "angry" ? PAL.rageGlint : expr === "embarrassed" ? PAL.crack : PAL.glint;
  px(ctx, 13, 19 + bob, expr === "panicked" ? 7 : 6, 3, glint);
  px(ctx, 29, 19 + bob, expr === "panicked" ? 7 : 6, 3, glint);
  if (expr === "smug") px(ctx, 15 + (frame % 8 < 4 ? 0 : 2), 19 + bob, 3, 1, PAL.white);

  if (expr === "embarrassed" || expr === "hurt") {
    px(ctx, 32, 16 + bob, 2, 11, PAL.crack);
    px(ctx, 28, 22 + bob, 8, 2, PAL.crack);
    px(ctx, 35, 18 + bob, 4, 2, PAL.crack);
  }
  if (expr === "panicked") {
    px(ctx, 40, 8 + (frame % 8), 4, 6, PAL.cyan);
    px(ctx, 41, 8 + (frame % 8), 2, 2, PAL.white);
  }

  px(ctx, 38, 17 + bob, 4, 12, PAL.jacketHi);
  px(ctx, 38, 27 + bob, 8, 2, PAL.stud);
  px(ctx, 43, 28 + bob, 3, 3, PAL.ink);

  ctx.restore();
}

// Projectile painters only read simulation state. Their flames, smoke, spin, and
// recoil never feed back into positions, hitboxes, damage, or replay hashes.

function beginProjectile(ctx: CanvasRenderingContext2D, x: number, y: number, angle = 0): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
}

function velocityAngle(vx: number, vy: number): number {
  return Math.atan2(vy, vx);
}

function drawExhaust(
  ctx: CanvasRenderingContext2D,
  rearX: number,
  length: number,
  width: number,
  pulse: number,
): void {
  const reach = length + pulse * 2;
  ctx.fillStyle = PAL.red;
  ctx.beginPath();
  ctx.moveTo(rearX + 2, -width / 2);
  ctx.lineTo(rearX - reach, 0);
  ctx.lineTo(rearX + 2, width / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.amber;
  ctx.beginPath();
  ctx.moveTo(rearX + 1, -width / 2 + 2);
  ctx.lineTo(rearX - reach + 5, 0);
  ctx.lineTo(rearX + 1, width / 2 - 2);
  ctx.closePath();
  ctx.fill();
  px(ctx, rearX - Math.floor(reach / 2), -1, Math.max(3, Math.floor(reach / 2)), 3, PAL.yellow);
  px(ctx, rearX - 3, -1, 5, 2, PAL.white);
}

function drawShootableBrackets(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  visible: boolean,
): void {
  if (!visible) return;
  const x = Math.round(halfW);
  const y = Math.round(halfH);
  px(ctx, -x - 2, -y, 5, 2, PAL.yellow);
  px(ctx, -x - 2, -y, 2, 5, PAL.yellow);
  px(ctx, x - 2, -y, 5, 2, PAL.yellow);
  px(ctx, x + 1, -y, 2, 5, PAL.yellow);
  px(ctx, -x - 2, y - 1, 5, 2, PAL.yellow);
  px(ctx, -x - 2, y - 4, 2, 5, PAL.yellow);
  px(ctx, x - 2, y - 1, 5, 2, PAL.yellow);
  px(ctx, x + 1, y - 4, 2, 5, PAL.yellow);
}

function drawPlasmaJet(
  ctx: CanvasRenderingContext2D,
  rearX: number,
  centerY: number,
  length: number,
  pulse: number,
): void {
  const reach = length + pulse * 2;
  ctx.fillStyle = "#2448b8";
  ctx.beginPath();
  ctx.moveTo(rearX, centerY - 3);
  ctx.lineTo(rearX - reach, centerY);
  ctx.lineTo(rearX, centerY + 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.cyan;
  ctx.beginPath();
  ctx.moveTo(rearX, centerY - 2);
  ctx.lineTo(rearX - reach + 5, centerY);
  ctx.lineTo(rearX, centerY + 2);
  ctx.closePath();
  ctx.fill();
  px(
    ctx,
    rearX - Math.floor(reach / 2),
    centerY - 1,
    Math.max(3, Math.floor(reach / 2)),
    2,
    PAL.white,
  );
}

/** Player guns fire soft cyan energy orbs, never the boss's angular hot-metal slugs. */
export function drawPlayerBullet(
  ctx: CanvasRenderingContext2D,
  bullet: AirPlayerBullet,
  reducedMotion: boolean,
): void {
  const x = Math.floor(bullet.x / AIR_SUB);
  const y = Math.floor(bullet.y / AIR_SUB);
  const age = 90 - bullet.life;
  const pulse = reducedMotion ? 0 : age % 3;
  const r = bullet.r;
  beginProjectile(ctx, x, y);

  // Broken digital trails distinguish these from the boss's continuous fiery streaks.
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = 0.55 - i * 0.13;
    const size = Math.max(2, r + 1 - i);
    px(
      ctx,
      -r - 6 - i * 6 - pulse,
      -Math.floor(size / 2),
      size + 2,
      size,
      i === 2 ? "#2448b8" : PAL.cyan,
    );
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = PAL.cyan;
  ctx.beginPath();
  ctx.arc(0, 0, r + 3 + pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#2c7df0";
  ctx.beginPath();
  ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.cyan;
  ctx.beginPath();
  ctx.arc(1, 0, r, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, 0, -Math.max(1, r - 1), r + 1, Math.max(2, r), PAL.white);
  if (!reducedMotion) {
    px(ctx, -r - 8, -r - 3 + pulse, 2, 2, PAL.cyan);
    px(ctx, -r - 14, r + 2 - pulse, 2, 2, "#5f8dff");
  }
  ctx.restore();
}

/** The charged shot is a rounded blue energy rocket with twin animated plasma jets. */
export function drawPlayerRocket(
  ctx: CanvasRenderingContext2D,
  rocket: AirRocket,
  reducedMotion: boolean,
): void {
  const x = Math.floor(rocket.x / AIR_SUB);
  const y = Math.floor(rocket.y / AIR_SUB);
  const age = 120 - rocket.life;
  const pulse = reducedMotion ? 1 : age % 3;
  const speedPx = Math.floor(rocket.vx / AIR_SUB);
  beginProjectile(ctx, x, y);

  // Cool square afterimages replace the boss's grey smoke and orange exhaust.
  for (let i = 0; i < 4; i++) {
    const drift = reducedMotion ? 0 : (age + i * 2) % 4;
    const sx = -33 - i * 8 - drift;
    const sy = (i % 2 === 0 ? -1 : 1) * (3 + i);
    const size = 5 - Math.floor(i / 2);
    ctx.globalAlpha = 0.5 - i * 0.09;
    px(ctx, sx, sy, size, size, i % 2 ? "#2c7df0" : PAL.cyan);
  }
  ctx.globalAlpha = 1;
  drawPlasmaJet(ctx, -18, -4, 10 + Math.min(8, speedPx), pulse);
  drawPlasmaJet(ctx, -18, 4, 10 + Math.min(8, speedPx), 2 - pulse);

  // Broad blue fins and a stepped round nose avoid the boss's sharp military silhouette.
  ctx.fillStyle = "#172b6f";
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.lineTo(-17, -13);
  ctx.lineTo(-5, -11);
  ctx.lineTo(1, -5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-14, 5);
  ctx.lineTo(-17, 13);
  ctx.lineTo(-5, 11);
  ctx.lineTo(1, 5);
  ctx.closePath();
  ctx.fill();
  px(ctx, -18, -8, 29, 16, "#172b6f");
  px(ctx, -15, -6, 27, 12, "#2c63d8");
  px(ctx, -14, -5, 24, 4, "#5f9dff");
  px(ctx, -14, 3, 25, 3, "#2146a8");
  px(ctx, -15, -6, 5, 12, PAL.cyan);
  px(ctx, -5, -6, 4, 12, PAL.white);
  px(ctx, 2, -4, 6, 3, PAL.cyan);

  // Three stepped cyan blocks form a soft nose instead of the boss's pointed cone.
  px(ctx, 10, -6, 5, 12, PAL.cyan);
  px(ctx, 15, -4, 4, 8, PAL.cyan);
  px(ctx, 19, -2, 3, 4, PAL.white);
  px(ctx, 11, -4, 3, 3, PAL.white);
  px(ctx, -11, -11, 8, 3, PAL.cyan);
  px(ctx, -11, 8, 8, 3, PAL.cyan);

  // A breathing energy envelope and launch ring make the plasma charge visible.
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = PAL.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25 + pulse, 12 + pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (age < 7) {
    ctx.globalAlpha = (7 - age) / 8;
    ctx.strokeStyle = PAL.white;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 18 + age * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawEnemySlug(
  ctx: CanvasRenderingContext2D,
  bullet: AirEnemyBullet,
  reducedMotion: boolean,
): void {
  const pulse = reducedMotion ? 0 : bullet.life % 3;
  ctx.globalAlpha = 0.35;
  px(ctx, -bullet.r * 3 - 7 - pulse * 2, -1, bullet.r * 2 + 6, 2, PAL.redHi);
  ctx.globalAlpha = 1;
  px(ctx, -bullet.r - 5, -bullet.r + 1, bullet.r * 2 + 9, bullet.r * 2 - 2, PAL.ink);
  px(ctx, -bullet.r - 3, -bullet.r + 2, bullet.r * 2 + 5, bullet.r * 2 - 4, PAL.redHi);
  px(ctx, -2, -Math.max(1, bullet.r - 2), bullet.r + 4, Math.max(2, bullet.r - 1), PAL.amber);
  px(ctx, bullet.r, -1, 4, 3, PAL.white);
  drawShootableBrackets(ctx, bullet.r + 6, bullet.r + 3, bullet.shootable);
}

function drawEnemyShrapnel(
  ctx: CanvasRenderingContext2D,
  bullet: AirEnemyBullet,
  reducedMotion: boolean,
): void {
  const spin = reducedMotion ? Math.PI / 4 : bullet.life * 0.16;
  ctx.rotate(spin);
  const r = bullet.r + 2;
  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.moveTo(-r - 3, 0);
  ctx.lineTo(0, -r - 3);
  ctx.lineTo(r + 3, 0);
  ctx.lineTo(0, r + 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.redHi;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.closePath();
  ctx.fill();
  px(ctx, -2, -2, 4, 4, PAL.white);
  px(ctx, -r - 4, -1, 3, 2, PAL.amber);
  px(ctx, r + 1, -1, 3, 2, PAL.amber);
  drawShootableBrackets(ctx, r + 5, r + 5, bullet.shootable);
}

function drawEnemyMissile(
  ctx: CanvasRenderingContext2D,
  bullet: AirEnemyBullet,
  reducedMotion: boolean,
): void {
  const pulse = reducedMotion ? 1 : bullet.life % 3;
  const pod = bullet.kind === "pod";
  const rear = pod ? -16 : -13;
  const nose = pod ? 17 : 14;
  const halfH = pod ? 7 : 5;

  ctx.globalAlpha = 0.35;
  px(ctx, rear - 18 - pulse * 2, -2, 10, 4, PAL.smoke);
  ctx.globalAlpha = 0.55;
  px(ctx, rear - 10, 2, 5, 3, PAL.smokeDark);
  ctx.globalAlpha = 1;
  drawExhaust(ctx, rear, pod ? 13 : 9, pod ? 10 : 7, pulse);

  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.moveTo(rear + 3, -halfH + 1);
  ctx.lineTo(rear - 2, -halfH - 6);
  ctx.lineTo(rear + 9, -halfH);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(rear + 3, halfH - 1);
  ctx.lineTo(rear - 2, halfH + 6);
  ctx.lineTo(rear + 9, halfH);
  ctx.closePath();
  ctx.fill();

  px(ctx, rear, -halfH, nose - rear - 4, halfH * 2, bullet.shootable ? PAL.yellow : PAL.ink);
  px(ctx, rear + 2, -halfH + 2, nose - rear - 8, halfH * 2 - 4, pod ? PAL.rigMid : PAL.red);
  px(ctx, rear + 4, -halfH + 2, 5, halfH * 2 - 4, PAL.redHi);
  if (pod) {
    px(ctx, -5, -halfH + 1, 5, halfH * 2 - 2, PAL.yellow);
    px(ctx, 3, -halfH + 2, 4, 2, PAL.rigHi);
    px(ctx, 3, halfH - 4, 4, 2, PAL.rigHi);
  }
  ctx.fillStyle = bullet.shootable ? PAL.yellow : PAL.redHi;
  ctx.beginPath();
  ctx.moveTo(nose - 5, -halfH);
  ctx.lineTo(nose + 3, 0);
  ctx.lineTo(nose - 5, halfH);
  ctx.closePath();
  ctx.fill();
  px(ctx, nose - 4, -2, 4, 3, PAL.white);

  const seekerOn = reducedMotion || bullet.homing <= 0 || bullet.life % 12 < 8;
  if (seekerOn) px(ctx, rear + 7, -halfH - 2, 3, 3, bullet.homing > 0 ? PAL.yellow : PAL.amber);
  drawShootableBrackets(ctx, 21, halfH + 7, bullet.shootable);
}

/** Every boss round reads differently while retaining its existing collision radius. */
export function drawEnemyProjectile(
  ctx: CanvasRenderingContext2D,
  bullet: AirEnemyBullet,
  reducedMotion: boolean,
): void {
  const x = Math.floor(bullet.x / AIR_SUB);
  const y = Math.floor(bullet.y / AIR_SUB);
  beginProjectile(ctx, x, y, velocityAngle(bullet.vx, bullet.vy));
  if (bullet.kind === "shrapnel") drawEnemyShrapnel(ctx, bullet, reducedMotion);
  else if (bullet.kind === "missile" || bullet.kind === "pod")
    drawEnemyMissile(ctx, bullet, reducedMotion);
  else drawEnemySlug(ctx, bullet, reducedMotion);
  ctx.restore();
}

/** Phase-three Mega-Rocket: armored, striped, finned, and visibly steering. */
export function drawMegaRocket(
  ctx: CanvasRenderingContext2D,
  rocket: AirMegaRocket,
  reducedMotion: boolean,
): void {
  const x = Math.floor(rocket.x / AIR_SUB);
  const y = Math.floor(rocket.y / AIR_SUB);
  const pulse = reducedMotion ? 1 : rocket.life % 4;
  beginProjectile(ctx, x, y, (rocket.angle / 256) * Math.PI * 2);

  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = 0.38 - i * 0.07;
    px(ctx, -48 - i * 10 - pulse, -5 + i * 4, 8 - i, 7 - i, i === 2 ? PAL.smokeDark : PAL.smoke);
  }
  ctx.globalAlpha = 1;
  drawExhaust(ctx, -25, 20, 16, pulse);
  px(ctx, -30, -8, 7, 16, PAL.ink);
  px(ctx, -29, -5, 5, 10, PAL.amber);

  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.moveTo(-17, -9);
  ctx.lineTo(-24, -19);
  ctx.lineTo(-5, -15);
  ctx.lineTo(4, -9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-17, 9);
  ctx.lineTo(-24, 19);
  ctx.lineTo(-5, 15);
  ctx.lineTo(4, 9);
  ctx.closePath();
  ctx.fill();
  px(ctx, -25, -12, 39, 24, PAL.ink);
  px(ctx, -22, -9, 34, 18, PAL.red);
  px(ctx, -21, -8, 31, 5, PAL.redHi);
  px(ctx, -9, -10, 8, 20, PAL.yellow);
  px(ctx, -6, -8, 3, 16, PAL.amber);
  px(ctx, 5, -7, 5, 14, PAL.rigDark);
  px(ctx, 6, -5, 2, 3, PAL.rigHi);

  ctx.fillStyle = PAL.redHi;
  ctx.beginPath();
  ctx.moveTo(12, -10);
  ctx.lineTo(27, 0);
  ctx.lineTo(12, 10);
  ctx.closePath();
  ctx.fill();
  px(ctx, 15, -3, 8, 5, PAL.amber);
  px(ctx, 21, -1, 5, 2, PAL.white);
  px(ctx, -18, -15, 11, 4, PAL.red);
  px(ctx, -18, 11, 11, 4, PAL.red);

  if (!reducedMotion && rocket.life % 16 < 10) {
    px(ctx, -17, -6, 4, 3, PAL.white);
    px(ctx, -17, 4, 4, 3, PAL.white);
  }
  ctx.restore();
}

/** Carpet bombs tumble and spark before releasing their radial shrapnel. */
export function drawAirBomb(
  ctx: CanvasRenderingContext2D,
  bomb: AirBomb,
  reducedMotion: boolean,
): void {
  const x = Math.floor(bomb.x / AIR_SUB);
  const y = Math.floor(bomb.y / AIR_SUB);
  const tilt = reducedMotion ? 0 : Math.sin(bomb.fuse * 0.25) * 0.12;
  beginProjectile(ctx, x, y, tilt);
  px(ctx, -5, -10, 10, 5, PAL.ink);
  px(ctx, -8, -6, 16, 13, PAL.ink);
  px(ctx, -5, -8, 10, 17, PAL.ink);
  px(ctx, -5, -5, 10, 11, PAL.rigMid);
  px(ctx, -3, -4, 6, 3, PAL.rigHi);
  px(ctx, -5, 0, 10, 3, PAL.yellow);
  px(ctx, -8, -13, 4, 6, PAL.red);
  px(ctx, 4, -13, 4, 6, PAL.red);
  line(ctx, 0, -10, 3, -15, PAL.rigDark, 2);
  const spark = reducedMotion ? 0 : bomb.fuse % 3;
  px(ctx, 2 + spark, -17, 3, 3, PAL.amber);
  px(ctx, 5 + spark, -19, 2, 2, PAL.white);
  ctx.restore();
}

/** Mine spikes rotate cosmetically; the yellow corners always mean shootable. */
export function drawAirMine(
  ctx: CanvasRenderingContext2D,
  mine: AirMine,
  reducedMotion: boolean,
): void {
  const x = Math.floor(mine.x / AIR_SUB);
  const y = Math.floor(mine.y / AIR_SUB);
  beginProjectile(ctx, x, y, reducedMotion ? 0 : mine.life * 0.025);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    line(ctx, Math.cos(a) * 5, Math.sin(a) * 5, Math.cos(a) * 11, Math.sin(a) * 11, PAL.ink, 3);
    px(ctx, Math.cos(a) * 10 - 1, Math.sin(a) * 10 - 1, 3, 3, PAL.yellow);
  }
  ctx.fillStyle = PAL.ink;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.rigMid;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, -4, -4, 4, 2, PAL.rigHi);
  const lit = reducedMotion || mine.life % 16 < 10;
  px(ctx, -2, -2, 4, 4, lit ? PAL.redHi : PAL.amber);
  drawShootableBrackets(ctx, 13, 13, true);
  ctx.restore();
}

/** A short pixel explosion replaces the old flat translucent hazard circle. */
export function drawAirHazard(
  ctx: CanvasRenderingContext2D,
  hazard: AirHazard,
  reducedMotion: boolean,
): void {
  const x = Math.floor(hazard.x / AIR_SUB);
  const y = Math.floor(hazard.y / AIR_SUB);
  const age = 20 - hazard.life;
  const pulse = reducedMotion ? 0 : age % 3;
  const r = Math.max(5, hazard.r - Math.floor(age / 5));
  beginProjectile(ctx, x, y);
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = PAL.amber;
  ctx.beginPath();
  ctx.arc(0, 0, hazard.r + 4 - Math.floor(age / 4), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const inner = r - 3;
    const outer = r + 3 + ((i + pulse) % 3);
    line(
      ctx,
      Math.cos(a) * inner,
      Math.sin(a) * inner,
      Math.cos(a) * outer,
      Math.sin(a) * outer,
      i % 2 ? PAL.amber : PAL.yellow,
      3,
    );
  }
  ctx.fillStyle = PAL.redHi;
  ctx.beginPath();
  ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAL.amber;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(3, r - 6), 0, Math.PI * 2);
  ctx.fill();
  px(ctx, -3, -3, 6, 6, PAL.white);
  ctx.restore();
}
