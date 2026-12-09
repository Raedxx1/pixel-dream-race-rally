// Cosmetic-only renderer. Math.random is fine here: it never touches the sim.
import { drawPlayerCombat, drawFinisherMeter } from "./combatRender";
import { TILE, tileAt, type Level, type ThemeId } from "./level";
import {
  EV_ATTACK,
  EV_FINISHER,
  EV_BOMB,
  EV_CHECKPOINT,
  EV_DASH,
  EV_DIE,
  EV_ENEMY_HIT,
  EV_SHOT_BREAK,
  EV_SWITCH,
  ENEMY_COMBAT,
  enemyMuzzle,
  enemyPunchBox,
  EV_FINISH,
  EV_JUMP,
  EV_KILL,
  EV_LAND,
  EV_SLIDE,
  EV_SPRING,
  EV_WALLJUMP,
  EV_SHIELD_ABSORB,
  EV_CARD_PICK,
  EV_FALL_SAVE,
  EV_EARTHQUAKE,
  PH,
  PW,
  SUB,
  type SimState,
  type Enemy,
  type EnemyShot,
} from "./sim";
import { DEFAULT_SKIN, skinById, type Pose, type SkinDef, type SkinId } from "./skins";
import { PlayerAnimation } from "./playerAnimation";
import { getSkinCanvas, getSkinGhost } from "./skinSprites";
import { getEnemyCanvas } from "./enemySprites";
import { ENEMY_PALETTE } from "./enemyArt";
import { drawStage } from "./stageRender";
import { StageAnimation } from "./stageAnimation";
import { drawBossArena, drawBossCinematic, drawBossHud } from "./bossRender";
import { darkPrisonerMood, drawDarkArena, drawDarkCinematic, drawDarkHud } from "./darkRender";
import { drawAirBattle, drawSolatriCinematic } from "./airRender";
import type { BossCinematic } from "./bossCinematic";
import { EV_BOSS_HIT, EV_BOSS_HURT, EV_BOSS_DEFEAT } from "./boss";
import { EV_DARK_FLOOR } from "./dark";
import { CARD_DEFS, cardStats } from "./cards";
import { cameraEase, cameraLookahead, decayCameraShake } from "./camera";

const rarityColors = new Map<string, string>();
function rarityColor(rarity: string): string {
  const prior = rarityColors.get(rarity);
  if (prior) return prior;
  const color = getComputedStyle(document.documentElement).getPropertyValue(`--rarity-${rarity}`).trim() || "#ffe066";
  rarityColors.set(rarity, color);
  return color;
}
function loadoutColor(s: SimState): string {
  let rarity = "common";
  for (const [index, card] of CARD_DEFS.entries()) if ((s.loadout[index] ?? 0) > 0) {
    if (card.rarity === "legendary") return rarityColor("legendary");
    if (card.rarity === "epic") rarity = "epic";
    else if (card.rarity === "rare" && rarity === "common") rarity = "rare";
  }
  return rarityColor(rarity);
}

export const VIEW_W = 480;
export const VIEW_H = 270;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
  glow: boolean;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  color: string;
}

// cosmetic hash for stable per-tile variation
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

const S = 22; // sprite size

export function buildDream(tint: string | null): HTMLCanvasElement {
  const [c, g] = makeCanvas(S, S);
  const px = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  };
  const cx = 10.5;
  const cy = 11;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > 10.4) continue;
      let col: string;
      if (d > 9.4) col = "#07060d";
      else if (y >= 14) {
        col = d > 8 ? "#1d48c4" : "#2f6bff";
        if (y === 14) col = "#6f9bff";
        if (y === 15 && d < 8) col = "#3f7aff";
      } else {
        col = "#15141e";
        if (Math.hypot(x - 6, y - 5) < 2.6) col = "#2c2b3b";
        if (Math.hypot(x - 5.5, y - 4.5) < 1.2) col = "#5e5d78";
        if (d > 8.4 && x > 12) col = "#0d0c14";
      }
      px(x, y, col);
    }
  // eyes
  for (const ex of [12, 16]) {
    px(ex, 7, "#ffd36b");
    px(ex + 1, 7, "#ffb347");
    px(ex, 8, "#ff8a1a");
    px(ex + 1, 8, "#ff8a1a");
    px(ex, 9, "#e5560a");
    px(ex + 1, 9, "#e5560a");
  }
  // grin
  px(11, 10, "#fff");
  px(18, 10, "#fff");
  for (let x = 12; x <= 17; x++) px(x, 11, "#ffffff");
  for (let x = 13; x <= 16; x++) px(x, 12, "#d9d9e6");
  px(14, 11, "#b8b8c8");
  px(16, 11, "#b8b8c8");
  // "X" on hoodie
  const X = [
    [8, 16],
    [10, 16],
    [9, 17],
    [8, 18],
    [10, 18],
  ];
  for (const [x, y] of X) px(x ?? 0, y ?? 0, "#ffffff");
  // tiny Arabic-ish stroke "دريم"
  for (let x = 12; x <= 15; x++) px(x, 17, "#dfe8ff");
  px(12, 16, "#dfe8ff");
  px(15, 18, "#dfe8ff");
  if (tint) {
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = tint;
    g.fillRect(0, 0, S, S);
  }
  return c;
}

interface Theme {
  sky: [string, string, string, string];
  sun: [string, string];
  sunHalo: string;
  far: string;
  farHi: string;
  mid: string;
  midHi: string;
  near: string;
  accent: string;
  base: string;
  bricks: [string, string, string];
  brickHi: string;
  crack: string;
  top: string;
  topHi: string;
  topShade: string;
  haze: string;
  ember: string;
  plant: string;
  stars: boolean;
}

const THEMES = new Map<ThemeId, Theme>();

function worldTheme(id: ThemeId): Theme {
  const prior = THEMES.get(id);
  if (prior) return prior;
  const css = getComputedStyle(document.documentElement);
  const color = (role: string) => css.getPropertyValue(`--world-${id}-${role}`).trim() || "transparent";
  const theme: Theme = {
    sky: [color("void"), color("sky"), color("horizon"), color("sky")],
    sun: [color("light"), color("glow")], sunHalo: color("glow"),
    far: color("far"), farHi: color("stone"), mid: color("stone"), midHi: color("edge"),
    near: color("void"), accent: color("glow"), base: color("deep"),
    bricks: [color("stone"), color("deep"), color("far")], brickHi: color("edge"),
    crack: color("void"), top: color("edge"), topHi: color("light"), topShade: color("deep"),
    haze: color("horizon"), ember: color("glow"), plant: color("growth"), stars: id === "desert" || id === "sky",
  };
  THEMES.set(id, theme);
  return theme;
}

function buildTiles(T: Theme, id: ThemeId) {
  const top: HTMLCanvasElement[] = [];
  const inner: HTMLCanvasElement[] = [];
  for (let v = 0; v < 4; v++) {
    for (const isTop of [true, false]) {
      const [c, g] = makeCanvas(TILE, TILE);
      g.fillStyle = T.base;
      g.fillRect(0, 0, TILE, TILE);
      if (id === "desert") {
        for (let row = 0; row < 3; row++) {
          g.fillStyle = T.bricks[row] ?? T.base; g.fillRect(1, row * 6 + 1, 14, 4);
          g.fillStyle = T.brickHi; g.fillRect(2, row * 6 + 1, 12, 1);
        }
      } else if (id === "arcade") {
        g.fillStyle = T.bricks[0]; g.fillRect(1, 1, 14, 14);
        g.strokeStyle = T.brickHi; g.strokeRect(2.5, 2.5, 11, 11);
        g.fillStyle = T.accent; g.fillRect(3, 4 + v, 5, 1); g.fillRect(7, 4 + v, 1, 6);
        g.fillStyle = T.topHi; g.fillRect(10, 10, 2, 2);
      } else if (id === "forest") {
        for (let x = 1; x < 16; x += 4) {
          g.fillStyle = T.bricks[(x + v) % 3] ?? T.base; g.fillRect(x, 1, 3, 15);
          g.fillStyle = T.brickHi; g.fillRect(x, (x + v) % 7, 1, 8);
        }
        g.fillStyle = T.plant; g.fillRect(3 + v, 1, 2, 5);
      } else if (id === "factory") {
        g.fillStyle = T.bricks[0]; g.fillRect(1, 1, 14, 14);
        g.fillStyle = T.brickHi; g.fillRect(2, 2, 12, 1);
        g.fillStyle = T.crack; for (let y = 5; y < 14; y += 3) g.fillRect(4, y, 8, 1);
        g.fillStyle = T.topHi; for (const x of [2, 13]) for (const y of [2, 13]) g.fillRect(x, y, 1, 1);
      } else {
        g.fillStyle = T.bricks[0]; g.beginPath(); g.moveTo(1, 1); g.lineTo(15, 1); g.lineTo(15, 15); g.lineTo(8, 12); g.lineTo(1, 15); g.fill();
        g.strokeStyle = T.brickHi; g.beginPath(); g.moveTo(8, 3); g.lineTo(3, 9); g.lineTo(8, 12); g.lineTo(13, 9); g.closePath(); g.stroke();
      }
      if (hash(v, 99) > 0.5) {
        g.fillStyle = T.crack;
        g.fillRect(4 + v, 9, 1, 3);
        g.fillRect(5 + v, 11, 2, 1);
      }
      if (isTop) {
        g.fillStyle = T.top;
        g.fillRect(0, 0, TILE, 4);
        g.fillStyle = T.topHi;
        g.fillRect(0, 0, TILE, 1);
        g.fillStyle = T.topShade;
        for (let x = 0; x < TILE; x++) if (hash(x, v + 40) > 0.45) g.fillRect(x, 4, 1, 1 + Math.floor(hash(x, v) * 2));
        if (T === worldTheme("factory")) {
          g.fillStyle = T.crack;
          for (let x = -4; x < TILE; x += 6) g.fillRect(x + v, 1, 3, 3);
        }
        g.fillStyle = T.accent;
        g.fillRect(0, 0, TILE, 1);
      }
      (isTop ? top : inner).push(c);
    }
  }
  return { top, inner };
}

function buildBackdrop(id: ThemeId, T: Theme): HTMLCanvasElement[] {
  const layers: HTMLCanvasElement[] = [];
  const W = 960;
  const H = VIEW_H;
  {
    const [c, g] = makeCanvas(W, H);
    const yAt = (x: number) =>
      Math.round(150 + Math.sin(x / 70) * 22 + Math.sin(x / 23) * (id === "factory" ? 2 : 8) + Math.sin(x / 160) * 18);
    if (id === "sky") {
      // distant cloud banks
      g.fillStyle = T.far;
      for (let x = 0; x < W; x += 30) {
        g.beginPath();
        g.arc(x + 15, 200 + Math.sin(x / 50) * 12, 34, 0, Math.PI * 2);
        g.fill();
      }
      g.fillRect(0, 200, W, 80);
    } else {
      g.fillStyle = T.far;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, yAt(x));
      g.lineTo(W, H);
      g.fill();
      g.fillStyle = T.farHi;
      for (let x = 0; x <= W; x += 8) g.fillRect(x, yAt(x), 8, 1);
    }
    layers.push(c);
  }
  {
    const [c, g] = makeCanvas(W, H);
    if (id === "desert") {
      const pyr = (bx: number, base: number, h: number) => {
        g.fillStyle = T.mid;
        g.beginPath();
        g.moveTo(bx - h, base);
        g.lineTo(bx, base - h);
        g.lineTo(bx + h, base);
        g.fill();
        g.fillStyle = T.midHi;
        g.beginPath();
        g.moveTo(bx, base - h);
        g.lineTo(bx + h, base);
        g.lineTo(bx + h * 0.35, base);
        g.fill();
        g.fillStyle = T.accent;
        g.fillRect(bx - 1, base - h, 2, 2);
      };
      pyr(120, 230, 70);
      pyr(210, 230, 40);
      pyr(520, 230, 90);
      pyr(640, 230, 45);
      pyr(840, 230, 60);
      g.fillStyle = T.mid;
      g.fillRect(0, 228, W, 60);
    } else if (id === "arcade") {
      for (let x = 0; x < W; x += 34) {
        const h = 50 + Math.floor(hash(x, 3) * 90);
        const w = 26 + Math.floor(hash(x, 5) * 8);
        g.fillStyle = T.mid;
        g.fillRect(x, H - h, w, h);
        g.fillStyle = T.midHi;
        g.fillRect(x, H - h, 2, h);
        for (let wy = H - h + 6; wy < H - 6; wy += 7)
          for (let wx = x + 5; wx < x + w - 4; wx += 6)
            if (hash(wx, wy) > 0.55) {
              g.fillStyle = hash(wy, wx) > 0.5 ? T.accent : T.plant;
              g.fillRect(wx, wy, 3, 3);
            }
        if (hash(x, 9) > 0.6) {
          g.fillStyle = T.accent;
          g.fillRect(x + 4, H - h - 8, w - 8, 4);
        }
      }
    } else if (id === "forest") {
      for (let x = 0; x < W; x += 22) {
        const h = 70 + Math.floor(hash(x, 1) * 70);
        const bx = x + 11;
        g.fillStyle = T.mid;
        for (let k = 0; k < 4; k++) {
          const ty = H - h + k * (h / 5);
          const wdt = 10 + k * 6;
          g.beginPath();
          g.moveTo(bx, ty - 10);
          g.lineTo(bx - wdt, ty + 16);
          g.lineTo(bx + wdt, ty + 16);
          g.fill();
        }
        g.fillRect(bx - 2, H - 40, 4, 40);
      }
      g.fillStyle = T.midHi;
      for (let i = 0; i < 30; i++) g.fillRect(Math.floor(hash(i, 2) * W), 120 + Math.floor(hash(i, 4) * 120), 1, 1);
    } else if (id === "factory") {
      for (let x = 0; x < W; x += 80) {
        const h = 60 + Math.floor(hash(x, 7) * 60);
        g.fillStyle = T.mid;
        g.fillRect(x, H - h, 60, h);
        g.fillRect(x + 10, H - h - 50, 12, 50);
        g.fillRect(x + 36, H - h - 30, 10, 30);
        g.fillStyle = T.midHi;
        g.fillRect(x + 10, H - h - 50, 3, 50);
        g.fillStyle = T.accent;
        for (let k = 0; k < 4; k++) g.fillRect(x + 10, H - h - 46 + k * 4, 12, 1);
        g.fillStyle = T.topHi;
        g.fillRect(x + 14, H - h - 54, 4, 3);
        for (let wx = x + 6; wx < x + 56; wx += 10)
          if (hash(wx, x) > 0.4) {
            g.fillStyle = T.topHi;
            g.fillRect(wx, H - h + 14, 5, 6);
          }
      }
    } else {
      // floating islands
      for (const [ix, iy, iw] of [
        [80, 120, 70],
        [330, 90, 50],
        [560, 140, 90],
        [800, 100, 60],
      ] as const) {
        g.fillStyle = T.midHi;
        g.beginPath();
        g.moveTo(ix, iy);
        g.lineTo(ix + iw, iy);
        g.lineTo(ix + iw / 2, iy + iw * 0.6);
        g.fill();
        g.fillStyle = T.topHi;
        g.fillRect(ix, iy - 3, iw, 4);
      }
    }
    // Pointed arches, broken buttresses and hanging lamps; all cached with the scenery.
    if (id === "desert") for (let x = 18; x < W; x += 148) {
      const roof = 74 + Math.floor(hash(x, 87) * 38);
      g.fillStyle = T.far;
      g.fillRect(x, roof + 24, 9, H - roof);
      g.fillRect(x + 90, roof + 24, 9, H - roof);
      g.strokeStyle = T.midHi; g.lineWidth = 6;
      g.beginPath(); g.moveTo(x + 5, H); g.lineTo(x + 5, roof + 40);
      g.quadraticCurveTo(x + 5, roof + 13, x + 49, roof - 8);
      g.quadraticCurveTo(x + 95, roof + 13, x + 95, roof + 40); g.lineTo(x + 95, H); g.stroke();
      g.lineWidth = 1; g.strokeStyle = T.accent;
      g.beginPath(); g.moveTo(x + 49, roof); g.lineTo(x + 49, roof + 33); g.stroke();
      g.fillStyle = T.topHi; g.fillRect(x + 47, roof + 32, 5, 7);
      g.fillStyle = T.midHi; g.fillRect(x - 3, roof + 39, 16, 4); g.fillRect(x + 87, roof + 39, 16, 4);
    }
    layers.push(c);
  }
  {
    const [c, g] = makeCanvas(W, H);
    g.fillStyle = T.near;
    if (id === "desert") {
      const palm = (x: number, h: number) => {
        for (let i = 0; i < h; i++) g.fillRect(x + Math.round(Math.sin(i / 14) * 4), H - i, 4, 1);
        const tx = x + Math.round(Math.sin(h / 14) * 4) + 2;
        const ty = H - h;
        for (let a = 0; a < 7; a++) {
          const ang = Math.PI + (a / 6) * Math.PI;
          for (let r = 0; r < 22; r++) g.fillRect(Math.round(tx + Math.cos(ang) * r), Math.round(ty + Math.sin(ang) * r * 0.5 + (r * r) / 40), 2, 2);
        }
      };
      palm(60, 120);
      palm(380, 95);
      palm(430, 140);
      palm(800, 110);
    } else if (id === "arcade") {
      for (let x = 20; x < W; x += 160) {
        g.fillRect(x, H - 110, 3, 110);
        g.fillStyle = T.accent;
        g.fillRect(x - 10, H - 112, 24, 2);
        g.fillStyle = T.near;
      }
    } else if (id === "forest") {
      for (let x = 0; x < W; x += 120) {
        g.fillRect(x + 20, H - 160, 10, 160);
        g.beginPath();
        g.arc(x + 25, H - 160, 34, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(x + 50, H - 140, 22, 0, Math.PI * 2);
        g.fill();
      }
    } else if (id === "factory") {
      g.fillRect(0, H - 120, W, 6);
      g.fillRect(0, H - 60, W, 4);
      for (let x = 0; x < W; x += 90) g.fillRect(x, H - 120, 6, 120);
    } else {
      g.globalAlpha = 0.7;
      for (let x = 0; x < W; x += 140) {
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.arc(x + k * 18, H - 20 - (k % 2) * 8, 20, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.globalAlpha = 1;
    }
    if (id !== "sky") for (let x = 0; x < W; x += 4) g.fillRect(x, H - 14 - Math.round(Math.sin(x / 30) * 4 + Math.sin(x / 9) * 2), 4, 30);
    layers.push(c);
  }
  return layers;
}

interface ThemeAssets {
  tiles: { top: HTMLCanvasElement[]; inner: HTMLCanvasElement[] };
  back: HTMLCanvasElement[];
}

export class Renderer {
  viewWidth = VIEW_W;
  viewHeight = VIEW_H;
  particles: Particle[] = [];
  rings: Ring[] = [];
  camX = 0;
  camY = 0;
  lookX = 0;
  cameraReady = false;
  cameraComfort = true;
  shake = 0;
  flash = 0;
  t = 0;
  sx = 1;
  sy = 1;
  tilt = 0;
  springAnim = 0;
  wasGround = true;
  trail: { x: number; y: number; life: number; facing: number; pose: Pose }[] = [];
  animation = new PlayerAnimation();
  stageAnimation = new StageAnimation();
  reducedMotion = false;
  sceneryFrame = 0;
  stars: { x: number; y: number; s: number; p: number }[] = [];
  embers: { x: number; y: number; v: number; p: number }[] = [];
  assets: {
    dream: HTMLCanvasElement;
    ghost: HTMLCanvasElement;
    vignette: HTMLCanvasElement;
  } | null = null;
  themes = new Map<ThemeId, ThemeAssets>();
  skin: SkinDef;
  cinematic: BossCinematic | null = null;

  constructor(skinId: SkinId = DEFAULT_SKIN) {
    this.skin = skinById(skinId);
  }

  private init() {
    const [vig, vg] = makeCanvas(VIEW_W, VIEW_H);
    const grd = vg.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.65);
    grd.addColorStop(0, "rgba(0,0,0,0)");
    grd.addColorStop(1, "rgba(5,0,20,0.55)");
    vg.fillStyle = grd;
    vg.fillRect(0, 0, VIEW_W, VIEW_H);
    this.assets = {
      dream: buildDream(null),
      ghost: buildDream("#ff8a3d"),
      vignette: vig,
    };
    for (let i = 0; i < 70; i++) this.stars.push({ x: Math.random() * VIEW_W, y: Math.random() * 130, s: Math.random() < 0.15 ? 2 : 1, p: Math.random() * 6 });
    for (let i = 0; i < 26; i++) this.embers.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, v: 0.15 + Math.random() * 0.35, p: Math.random() * 6 });
  }

  burst(x: number, y: number, n: number, colors: string[], speed: number, size = 2, grav = 0.08, glow = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      const life = 18 + Math.random() * 24;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
        color: colors[i % colors.length] ?? "#fff",
        size,
        grav,
        glow,
      });
    }
  }

  onEvents(s: SimState, reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    this.animation.sample(s);
    const p = s.player;
    const cx = p.x / SUB + PW / 2;
    const fy = p.y / SUB + PH;
    const fx = this.skin.fx;
    const dust = fx.dust;
    const stats = cardStats(s.loadout);
    if (s.dark && s.events & EV_BOSS_HIT) {
      this.burst(s.dark.x / SUB, s.dark.y / SUB - 14, 8, ["#c58cff", "#ffffff"], 2.2, 2, .04, true);
    }
    if (s.dark && s.dark.phase >= 1) {
      // The prisoners watch the fight: they cheer a hit on him and worry when the hero is hurt.
      if (s.events & EV_BOSS_HURT) darkPrisonerMood("worried", 900);
      else if (s.events & EV_BOSS_HIT) darkPrisonerMood("cheer", 500);
      if (s.events & EV_BOSS_HURT) this.shake = Math.max(this.shake, this.reducedMotion ? 0 : 3);
    }
    if (s.pendingTransition >= 0) { darkPrisonerMood("shake", 1500); this.shake = Math.max(this.shake, this.reducedMotion ? 0 : 6); }
    if (s.dark && s.events & EV_DARK_FLOOR) { this.shake = Math.max(this.shake, this.reducedMotion ? 0 : 5); this.burst(s.dark.x / SUB, s.dark.y / SUB, 24, ["#6b6480", "#3a3550"], 2.5, 3, .12, false); }
    if (s.boss && s.events & EV_BOSS_HIT) {
      this.burst(s.boss.x / SUB, s.boss.y / SUB + 30, 12, [fx.accent, ENEMY_PALETTE.shine], 2.5, 2, .04, true);
      if (!reducedMotion) this.shake = 3;
    }
    if (s.events & EV_BOSS_HURT) this.burst(cx, fy - 9, 15, [ENEMY_PALETTE.redHi, ENEMY_PALETTE.shine], 2, 2, .06);
    if (s.boss && s.events & EV_BOSS_DEFEAT) {
      this.burst(s.boss.x / SUB, s.boss.y / SUB + 30, 70, [ENEMY_PALETTE.amber, ENEMY_PALETTE.teal, ENEMY_PALETTE.shine], 4, 2, .04, true);
    }
    if (s.events & EV_SHIELD_ABSORB) {
      this.burst(cx, fy - 9, reducedMotion ? 8 : 22, [rarityColor("rare"), "#9ee8ff", "#ffffff"], 2.4, 2, 0, true);
      this.rings.push({ x: cx, y: fy - 9, r: 5, max: 24, color: rarityColor("rare") });
    }
    if (s.events & EV_CARD_PICK) {
      this.burst(cx, fy - 9, reducedMotion ? 8 : 30, [loadoutColor(s), "#ffffff"], 3.2, 2, -0.02, true);
      this.rings.push({ x: cx, y: fy - 9, r: 3, max: 32, color: loadoutColor(s) });
    }
    if (s.events & EV_FALL_SAVE) {
      this.burst(cx, fy, reducedMotion ? 8 : 26, [rarityColor("rare"), "#ffffff"], 2.6, 2, -0.05, true);
      this.rings.push({ x: cx, y: fy, r: 3, max: 30, color: rarityColor("rare") });
    }
    if (s.events & EV_EARTHQUAKE) {
      this.burst(s.combatX, s.combatY, reducedMotion ? 12 : 42, [rarityColor("legendary"), fx.accent, "#ffffff"], 4, 3, 0.08, true);
      this.rings.push({ x: s.combatX, y: s.combatY, r: 4, max: 64, color: rarityColor("legendary") });
      if (!reducedMotion) { this.shake = 7; this.flash = 0.25; }
    }
    if (s.events & EV_SWITCH) {
      this.burst(cx, fy - 9, 16, [ENEMY_PALETTE.teal, ENEMY_PALETTE.shine, ENEMY_PALETTE.amber], 1.8, 1, 0.02, true);
      this.rings.push({ x: cx, y: fy - 9, r: 2, max: 20, color: ENEMY_PALETTE.teal });
    }
    if (s.events & EV_SHOT_BREAK) {
      this.burst(s.combatX, s.combatY, 10, [ENEMY_PALETTE.teal, ENEMY_PALETTE.shine, ENEMY_PALETTE.amber], 1.8, 1, 0.02, true);
      this.rings.push({ x: s.combatX, y: s.combatY, r: 2, max: 12, color: ENEMY_PALETTE.teal });
    }
    for (const enemy of s.enemies) {
      if (enemy.state === "punch" && enemy.timer === 1) {
        this.burst(enemy.x / SUB + enemy.w / 2, (enemy.y + enemy.h * SUB) / SUB, 5, [ENEMY_PALETTE.steel, ENEMY_PALETTE.amber], 1, 1, 0.04);
      }
      if (enemy.state === "throw" && enemy.timer === 0) {
        const muzzle = enemyMuzzle(enemy);
        this.burst(muzzle.x / SUB, muzzle.y / SUB, 8, [ENEMY_PALETTE.teal, ENEMY_PALETTE.white], 1.5, 1, 0, true);
      }
    }
    if (s.events & EV_FINISHER) {
      this.burst(cx, fy - 9, 28, [worldTheme("sky").topHi, worldTheme("factory").sun[0]], 3, 2, 0, true);
      this.rings.push({ x: cx, y: fy - 9, r: 3, max: 36, color: worldTheme("factory").sun[0] });
      if (!reducedMotion) { this.shake = 5; this.flash = 0.15; }
    }
    if (s.events & EV_ATTACK) {
      this.burst(cx + p.facing * 8, fy - 9, 8, [fx.accent, "#ffffff", ...fx.dash], 1.7, 2, 0, true);
    }
    if (s.events & EV_KILL) {
      this.burst(s.combatX, s.combatY, 30, fx.boom, 3.4, 3, 0.05, true);
      this.rings.push({ x: s.combatX, y: s.combatY, r: 3, max: 30, color: fx.boom[0] ?? fx.accent });
      if (!reducedMotion) this.shake = Math.max(this.shake, 5);
    }
    if (s.events & EV_ENEMY_HIT) {
      this.burst(cx, fy - 9, 18, ["#ff3d5a", "#ffffff", "#ffb347"], 2.6, 2, 0.08, true);
      if (!reducedMotion) this.flash = Math.max(this.flash, 0.18);
    }
    if (s.events & (EV_JUMP | EV_WALLJUMP)) {
      this.burst(cx, fy, 8, dust, 1.3, 2, 0.05);
      this.sx = 0.75;
      this.sy = 1.3;
    }
    if (s.events & EV_LAND) {
      this.burst(cx, fy, 6, dust, 1, 2, 0.05);
      this.sx = 1.3;
      this.sy = 0.72;
    }
    if (s.events & EV_SLIDE) this.burst(cx, fy, 8, dust, 1.4, 2, 0.04);
    if (s.events & EV_DASH) {
      const dashColors = stats.electricDash ? [rarityColor("epic"), rarityColor("rare"), "#ffffff"] : fx.dash;
      this.burst(cx, fy - 9, 14, dashColors, 2.2, 2, 0, true);
      this.rings.push({ x: cx, y: fy - 9, r: 4, max: 22, color: dashColors[0] ?? "#ffb347" });
      this.sx = 1.35;
      this.sy = 0.75;
    }
    if (s.events & EV_BOMB) {
      this.burst(cx, fy, 34, fx.boom, 4, 3, 0.06, true);
      this.burst(cx, fy, 14, ["#3a3346", "#5a5068"], 1.5, 4, -0.02);
      this.rings.push({ x: cx, y: fy, r: 4, max: 48, color: fx.boom[1] ?? "#ffe066" });
      this.sx = 0.7;
      this.sy = 1.35;
      if (!reducedMotion) this.flash = 0.5;
    }
    if (s.events & EV_SPRING) {
      this.springAnim = 12;
      this.burst(cx, fy, 14, ["#7cf2c5", "#ffffff"], 2.4, 2, 0.04, true);
      this.sx = 0.7;
      this.sy = 1.4;
    }
    if (s.events & EV_CHECKPOINT) {
      this.burst(cx, fy - 10, 24, ["#ffe066", "#ffb347", "#ffffff"], 2.5, 2, 0.03, true);
      this.rings.push({ x: cx, y: fy - 10, r: 2, max: 30, color: "#ffe066" });
    }
    if (s.events & EV_FINISH) {
      this.burst(cx, fy - 10, 60, ["#ffe066", "#7cf2c5", "#ff4fd8", "#ffffff"], 4, 3, 0.04, true);
      if (!reducedMotion) this.flash = 0.6;
    }
    if (s.events & EV_DIE) {
      this.burst(cx, fy - 9, 36, fx.die, 3.5, 3, 0.1, false);
      this.rings.push({ x: cx, y: fy - 9, r: 4, max: 40, color: fx.die[1] ?? "#ff6b1a" });
      if (!reducedMotion) {
        this.shake = 7;
        this.flash = 0.35;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, level: Level, s: SimState, elapsedMs = 1000 / 60) {
    const VIEW_W = this.viewWidth;
    const VIEW_H = this.viewHeight;
    if (level.aerial && s.air) {
      this.t += 1;
      this.sceneryFrame += Math.max(0, elapsedMs) * 60 / 1000;
      if (this.cinematic) {
        drawSolatriCinematic(ctx, this.cinematic, this.skin.id, this.reducedMotion, VIEW_W, VIEW_H, this.sceneryFrame);
      } else {
        drawAirBattle(ctx, s, s.air, this.skin.id, VIEW_W, VIEW_H, this.reducedMotion, this.sceneryFrame);
      }
      return;
    }
    if (!this.assets) this.init();
    const A0 = this.assets;
    if (!A0) return;
    const T = worldTheme(level.theme);
    let TA = this.themes.get(level.theme);
    if (!TA) {
      TA = { tiles: buildTiles(T, level.theme), back: buildBackdrop(level.theme, T) };
      this.themes.set(level.theme, TA);
    }
    const A = { ...A0, ...TA };
    const signs = level.signs;
    this.t += 1;
    const t = this.t;
    const p = s.player;
    const px = p.x / SUB;
    const py = p.y / SUB;
    const skin = this.skin;
    const isDream = !skin.paint;
    const pose = this.animation.sample(s);
    const stats = cardStats(s.loadout);
    const cardGlow = loadoutColor(s);
    if (!this.reducedMotion && s.loadout.some(count => count > 0) && s.deadTimer === 0 && t % 10 === 0 && this.particles.length < 180) {
      this.particles.push({ x: px + PW / 2, y: py + 8, vx: (Math.random() - .5) * .8, vy: -.35, life: 18, max: 18, color: cardGlow, size: 1, grav: -.01, glow: true });
    }
    if (p.dashTimer > 0 && t % 2 === 0) this.trail.push({ x: px, y: py, life: 12, facing: p.facing, pose });
    if (s.deadTimer === 0 && t % 4 === 0 && pose.st === "wallslide") {
      this.burst(px + PW / 2 + p.wallDir * 7, py + 9, 2, skin.fx.dust, 0.6, 1, 0.08);
    }
    if (s.deadTimer === 0 && t % 3 === 0 && (pose.st === "slide" || pose.st === "brake")) {
      this.burst(px + PW / 2 - p.facing * 6, py + PH, 2, skin.fx.dust, 0.9, 1, 0.04);
    }

    // spark from fuse while running
    if (isDream && s.deadTimer === 0 && t % 3 === 0) {
      const fx = px + PW / 2 - p.facing * 4;
      const fy = py + PH - 22;
      this.particles.push({ x: fx, y: fy, vx: (Math.random() - 0.5) * 0.6, vy: -Math.random() * 0.8, life: 12, max: 12, color: p.bombAvailable ? "#ffe066" : "#777", size: 1, grav: 0.02, glow: true });
    }
    // Per-skin ambient particles are cosmetic and do not affect simulation.
    const amb = skin.fx.ambient;
    if (amb && s.deadTimer === 0 && t % amb.every === 0) {
      this.particles.push({
        x: px + PW / 2 + (Math.random() - 0.5) * 12,
        y: py + 4 + Math.random() * 12,
        vx: (Math.random() - 0.5) * 0.4 - p.facing * 0.15,
        vy: -0.2 - Math.random() * 0.5,
        life: 22,
        max: 22,
        color: amb.colors[Math.floor(Math.random() * amb.colors.length)] ?? "#ffffff",
        size: 1,
        grav: -0.01,
        glow: false,
      });
    }
    // running dust
    if (p.onGround && Math.abs(p.vx) > 400 && t % 6 === 0) this.burst(px + PW / 2, py + PH, 1, ["#e3b878"], 0.6, 2, -0.01);

    // Camera: a small, separately eased look-ahead prevents sharp swings on direction changes.
    const calmCamera = this.reducedMotion || this.cameraComfort;
    const desiredLookX = cameraLookahead(p.facing, calmCamera);
    const lookEase = cameraEase(elapsedMs, calmCamera ? 0.055 : 0.075);
    if (!this.cameraReady) this.lookX = desiredLookX;
    else this.lookX += (desiredLookX - this.lookX) * lookEase;
    const fightArena = level.boss && s.boss && s.boss.phase !== "dormant" ? level.boss : level.finale && s.dark ? level.finale : null;
    const targetX = fightArena ? (fightArena.left + fightArena.right) / 2 - VIEW_W / 2 : px + PW / 2 - VIEW_W / 2 + this.lookX;
    const targetY = fightArena ? fightArena.floor - VIEW_H + (fightArena === level.finale ? 46 : 30) : py - VIEW_H / 2 + 10;
    if (!this.cameraReady) {
      this.camX = targetX;
      this.camY = targetY;
      this.cameraReady = true;
    } else {
      const followEase = cameraEase(elapsedMs, calmCamera ? 0.06 : 0.085);
      this.camX += (targetX - this.camX) * followEase;
      this.camY += (targetY - this.camY) * followEase;
    }
    this.camX = Math.max(Math.min(0, (level.width * TILE - VIEW_W) / 2), Math.min(level.width * TILE - VIEW_W, this.camX));
    // Tall screens keep the route above the overlaid touch controls, not at the bottom edge.
    this.camY = Math.max(Math.min(-40, level.height * TILE - VIEW_H * 0.7), Math.min(level.height * TILE - VIEW_H + 14, this.camY));
    let sx = 0;
    let sy = 0;
    if (calmCamera) this.shake = 0;
    if (this.shake > 0 && elapsedMs > 0 && !calmCamera) {
      const impactShake = this.shake * 0.35;
      sx = (Math.random() - 0.5) * impactShake;
      sy = (Math.random() - 0.5) * impactShake;
      this.shake = decayCameraShake(this.shake, elapsedMs);
    }
    const cx = Math.round(this.camX + sx);
    const cy = Math.round(this.camY + sy);

    // sky
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, T.sky[0]);
    grad.addColorStop(0.45, T.sky[1]);
    grad.addColorStop(0.75, T.sky[2]);
    grad.addColorStop(1, T.sky[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (T.stars) for (const st of this.stars) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(t / 40 + st.p));
      ctx.fillStyle = `rgba(255,240,220,${a})`;
      ctx.fillRect(Math.round((st.x - cx * 0.03 + VIEW_W * 4) % VIEW_W), st.y, st.s, st.s);
    }
    // Each skyline has its own landmark, not the same moon over recolored scenery.
    const sunX = 330 - cx * 0.04;
    const sunY = 140 - cy * 0.05;
    const sg = ctx.createLinearGradient(0, sunY - 50, 0, sunY + 50);
    sg.addColorStop(0, T.sun[0]);
    sg.addColorStop(1, T.sun[1]);
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = T.sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 39, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (level.theme === "desert") {
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 31, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = T.sky[1]; ctx.beginPath(); ctx.arc(sunX + 12, sunY - 7, 27, 0, Math.PI * 2); ctx.fill();
    } else if (level.theme === "arcade") {
      ctx.strokeStyle = T.accent; ctx.lineWidth = 2;
      ctx.strokeRect(sunX - 28, sunY - 35, 56, 56);
      ctx.strokeRect(sunX - 21, sunY - 28, 42, 42);
      ctx.fillStyle = T.plant; for (let i = 0; i < 5; i++) ctx.fillRect(sunX - 15 + i * 7, sunY - 17, 3, 20 - i * 3);
    } else if (level.theme === "forest") {
      ctx.strokeStyle = T.plant; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sunX - 55, 0); ctx.bezierCurveTo(sunX - 20, 60, sunX - 55, 100, sunX, 135); ctx.stroke();
      ctx.fillStyle = T.plant; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(sunX - 38 + i * 4, 45 + i * 18, 14, 5, -0.8, 0, Math.PI * 2); ctx.fill(); }
    } else if (level.theme === "factory") {
      ctx.strokeStyle = T.accent; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(sunX, sunY, 32, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = T.topHi; for (let i = 0; i < 6; i++) ctx.fillRect(sunX - 23, sunY - 20 + i * 8, 46, 2);
    } else {
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY - 35, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = T.topHi; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sunX - 65, sunY + 15); ctx.lineTo(sunX - 45, sunY - 18); ctx.lineTo(sunX - 25, sunY + 15); ctx.lineTo(sunX - 45, sunY + 36); ctx.closePath(); ctx.stroke();
    }
    ctx.restore();

    // parallax layers
    const factors = [0.12, 0.28, 0.5];
    A.back.forEach((layer, i) => {
      const f = factors[i] ?? 0.3;
      const off = -((cx * f) % layer.width);
      const oy = Math.round(-cy * f * 0.3);
      for (let x = off - layer.width; x < VIEW_W; x += layer.width) {
        ctx.drawImage(layer, Math.round(x), oy + VIEW_H - 270);
      }
    });
    // haze
    const haze = ctx.createLinearGradient(0, VIEW_H * 0.55, 0, VIEW_H);
    haze.addColorStop(0, "transparent");
    haze.addColorStop(1, T.haze);
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(-cx, -cy);

    // tiles
    const tx0 = Math.floor(cx / TILE) - 1;
    const tx1 = Math.floor((cx + VIEW_W) / TILE) + 1;
    const ty0 = Math.floor(cy / TILE) - 1;
    const ty1 = Math.floor((cy + VIEW_H) / TILE) + 1;
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        let c = tileAt(level, tx, ty);
        if (ty >= level.height && tileAt(level, tx, level.height - 1) === "#") c = "#";
        const x = tx * TILE;
        const y = ty * TILE;
        const v = Math.floor(hash(tx, ty) * 4);
        if (c === "#") {
          const isTop = tileAt(level, tx, ty - 1) !== "#" && ty < level.height;
          const img = (isTop ? A.tiles.top : A.tiles.inner)[v];
          if (img) ctx.drawImage(img, x, y);
          // side shading
          if (tileAt(level, tx - 1, ty) !== "#") {
            ctx.fillStyle = T.accent;
            ctx.globalAlpha = 0.35;
            ctx.fillRect(x, y, 1, TILE);
            ctx.globalAlpha = 1;
          }
          if (tileAt(level, tx + 1, ty) !== "#") {
            ctx.fillStyle = "rgba(0,0,0,0.35)";
            ctx.fillRect(x + TILE - 2, y, 2, TILE);
          }
          if (tileAt(level, tx, ty + 1) !== "#" && ty + 1 < level.height) {
            ctx.fillStyle = "#1a1230";
            ctx.fillRect(x, y + TILE - 2, TILE, 2);
          }
          if (isTop && hash(tx, ty + 5) > 0.8) {
            // little desert plant
            ctx.fillStyle = T.plant;
            ctx.fillRect(x + 6, y - 3, 1, 3);
            ctx.fillRect(x + 4, y - 2, 1, 2);
            ctx.fillRect(x + 8, y - 2, 1, 2);
          }
        } else if (c === "^") {
          for (let k = 0; k < 4; k++) {
            const bx = x + k * 4;
            ctx.fillStyle = "#7a1a35";
            ctx.beginPath();
            ctx.moveTo(bx, y + TILE);
            ctx.lineTo(bx + 2, y + 6);
            ctx.lineTo(bx + 4, y + TILE);
            ctx.fill();
            ctx.fillStyle = "#ff3d5a";
            ctx.beginPath();
            ctx.moveTo(bx, y + TILE);
            ctx.lineTo(bx + 2, y + 6);
            ctx.lineTo(bx + 2, y + TILE);
            ctx.fill();
            ctx.fillStyle = "#ffc2cc";
            ctx.fillRect(bx + 2, y + 6, 1, 2);
          }
          const pulse = 0.15 + 0.1 * Math.sin(t / 10 + tx);
          ctx.fillStyle = `rgba(255,61,90,${pulse})`;
          ctx.fillRect(x, y + 4, TILE, TILE - 4);
        } else if (c === "L") {
          const surface = y + TILE / 2;
          ctx.fillStyle = "#7a1a35";
          ctx.fillRect(x, surface, TILE, TILE / 2);
          ctx.fillStyle = "#ff5a26";
          ctx.fillRect(x, surface + 2, TILE, TILE / 2 - 2);
          ctx.fillStyle = "#ffb347";
          const wave = Math.round(Math.sin(t / 5 + tx) * 2);
          ctx.fillRect(x, surface + wave, TILE, 2);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(x + ((t + tx * 3) % 12), surface - 2 - ((t + tx) % 4), 2, 2);
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = "#ff5a26";
          ctx.fillRect(x - 1, surface - 4, TILE + 2, 4);
          ctx.globalAlpha = 1;
        } else if (c === "S") {
          const comp = this.springAnim > 0 && Math.abs(px + PW / 2 - (x + 8)) < 20 ? Math.max(0, this.springAnim - 6) : 0;
          const ext = this.springAnim > 0 ? Math.min(6, this.springAnim) : 0;
          ctx.fillStyle = "#3a3346";
          ctx.fillRect(x + 1, y + 13, 14, 3);
          ctx.fillStyle = "#9aa0b5";
          for (let k = 0; k < 3; k++) ctx.fillRect(x + 4, y + 12 - k * 2 - Math.floor(ext / 3) * k + comp, 8, 1);
          ctx.fillStyle = "#7cf2c5";
          ctx.fillRect(x + 1, y + 6 - ext + comp, 14, 3);
          ctx.fillStyle = "#d5fff1";
          ctx.fillRect(x + 1, y + 6 - ext + comp, 14, 1);
          const gl = 0.25 + 0.15 * Math.sin(t / 8);
          ctx.fillStyle = `rgba(124,242,197,${gl})`;
          ctx.fillRect(x - 2, y + 2 - ext, 20, 6);
        } else if (c === "C") {
          const active = s.checkpointTile === ty * level.width + tx;
          ctx.fillStyle = "#8a8296";
          ctx.fillRect(x + 6, y - 6, 2, TILE + 6);
          ctx.fillStyle = "#c9c2d6";
          ctx.fillRect(x + 6, y - 6, 1, TILE + 6);
          const col = active ? "#ffb347" : "#5a5068";
          ctx.fillStyle = col;
          for (let i = 0; i < 8; i++) {
            const wy = Math.round(Math.sin(t / 6 + i / 2) * (active ? 1.2 : 0.5));
            ctx.fillRect(x + 8 + i, y - 6 + wy, 1, 6 - Math.floor(i / 3));
          }
          if (active) {
            ctx.fillStyle = `rgba(255,224,102,${0.18 + 0.08 * Math.sin(t / 7)})`;
            ctx.beginPath();
            ctx.arc(x + 10, y - 3, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (c === "G") {
          // portal arch
          const gx = x + 8;
          const gy = y + 4;
          for (let r = 18; r > 4; r -= 3) {
            ctx.fillStyle = `rgba(255,${180 + r * 3},${80 + r * 5},${0.08 + (18 - r) * 0.02})`;
            ctx.beginPath();
            ctx.ellipse(gx, gy - 6, r * 0.6, r, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(gx, gy - 6, 8, 14, 0, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 6; i++) {
            const a = t / 15 + (i * Math.PI) / 3;
            ctx.fillStyle = i % 2 ? "#7cf2c5" : "#ff4fd8";
            ctx.fillRect(Math.round(gx + Math.cos(a) * 11), Math.round(gy - 6 + Math.sin(a) * 18), 2, 2);
          }
        }
      }

    this.stageAnimation.sample(level, s.frame, s.switchMask, s.combatMask);
    drawStage(ctx, level, s.frame, s.switchMask, px + PW / 2, py + PH / 2, cx, this.stageAnimation, this.reducedMotion, s.combatMask, (level.mechanics?.gates ?? []).filter(g => g.arenaId !== undefined).map(g => s.enemies.filter(e => e.arenaId === g.arenaId && e.state !== "dead").length), s.zipline, VIEW_W);
    if (level.finale && s.dark) drawDarkArena(ctx, level.finale, s.dark, this.reducedMotion ? s.frame : t, this.reducedMotion, A.dream);
    if (level.boss && s.boss) drawBossArena(ctx, level.boss, s.boss, this.reducedMotion ? s.frame : t, this.reducedMotion);

    // Enemies and their shots are part of the deterministic simulation.
    for (const enemy of s.enemies) drawEnemy(ctx, enemy, t);
    for (const shot of s.shots) drawEnemyShot(ctx, shot, t);

    // signs
    ctx.font = "bold 9px Cairo, sans-serif";
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const sign of signs) {
      const x = sign.tx * TILE + 8;
      const y = sign.ty * TILE + 8 + Math.round(Math.sin(t / 30 + sign.tx) * 1);
      const w = Math.ceil(ctx.measureText(sign.text).width) + 14;
      ctx.fillStyle = "rgba(255,79,216,0.25)";
      ctx.fillRect(x - w / 2 - 2, y - 10, w + 4, 20);
      ctx.fillStyle = "#170d2e";
      ctx.fillRect(x - w / 2, y - 8, w, 16);
      ctx.fillStyle = "#ff4fd8";
      ctx.fillRect(x - w / 2, y - 8, w, 1);
      ctx.fillRect(x - w / 2, y + 7, w, 1);
      ctx.fillStyle = "#ffe066";
      ctx.fillText(sign.text, x, y + 1);
    }

    // dash afterimages
    for (const tr of this.trail) {
      ctx.globalAlpha = (tr.life / 12) * 0.6;
      drawSprite(ctx, getSkinGhost(skin, tr.pose) ?? A.ghost, tr.x, tr.y, tr.facing, 1, 1, 0);
      tr.life -= 1;
    }
    ctx.globalAlpha = 1;
    this.trail = this.trail.filter((tr) => tr.life > 0);

    // squash & stretch easing
    ctx.save();
    if (s.invuln > 0 && t % 6 < 3) ctx.globalAlpha = .35;
    this.sx += (1 - this.sx) * 0.2;
    this.sy += (1 - this.sy) * 0.2;
    const targetTilt = pose.st === "slide" || pose.st === "wallslide" ? 0 : pose.st === "walljump" ? -p.facing * 0.16 : p.dashTimer > 0 ? p.facing * 0.25 : p.onGround ? 0 : Math.max(-0.2, Math.min(0.2, p.vx / 4000));
    this.tilt += (targetTilt - this.tilt) * 0.25;
    if (this.springAnim > 0) this.springAnim -= 1;

    if (s.deadTimer === 0 && !isDream) {
      const sprite = getSkinCanvas(skin, pose);
      const crouchK = 1;
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(px + PW / 2, py + PH + 0.5, 7, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (sprite) {
        drawSprite(ctx, sprite, px, py, pose.st === "wallslide" ? p.wallDir : p.facing, this.sx, this.sy * crouchK, this.tilt);
        // Double-jump indicator: bright while available, grey once spent.
        const sparkX = px + PW / 2;
        const top = pose.st === "slide" ? 11 : pose.st === "crouch" ? 17 : sprite.height - 2;
        const sparkY = py + PH - 1 - top * this.sy - 3;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const sr = p.bombAvailable ? 3 + Math.sin(t / 3) : 1.5;
        ctx.globalAlpha = p.bombAvailable ? 0.55 : 0.4;
        ctx.fillStyle = p.bombAvailable ? skin.fx.accent : "#777777";
        ctx.beginPath();
        ctx.arc(sparkX, sparkY, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.bombAvailable ? "#ffffff" : "#999999";
        ctx.fillRect(Math.round(sparkX) - 1, Math.round(sparkY) - 1, 2, 2);
        ctx.restore();
      }
    } else if (s.deadTimer === 0) {
      const running = p.onGround && Math.abs(p.vx) > 100;
      const bob = running ? Math.abs(Math.sin(t / 3)) * 1.5 : p.onGround ? Math.sin(t / 20) * 0.5 : 0;
      const crouchY = p.crouched ? 0.62 : 1;
      // shadow
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(px + PW / 2, py + PH + 0.5, 7, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // feet
      const footY = py + PH - 2;
      const step = running ? Math.sin(t / 3) * 3 : 0;
      ctx.fillStyle = "#1d48c4";
      ctx.fillRect(Math.round(px + PW / 2 - 6 + step), Math.round(footY), 5, 2);
      ctx.fillRect(Math.round(px + PW / 2 + 1 - step), Math.round(footY), 5, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(px + PW / 2 - 6 + step), Math.round(footY + 1), 5, 1);
      ctx.fillRect(Math.round(px + PW / 2 + 1 - step), Math.round(footY + 1), 5, 1);
      drawSprite(ctx, A.dream, px, py - bob, p.facing, this.sx, this.sy * crouchY, this.tilt);
      // fuse
      const fx = px + PW / 2 - p.facing * 4;
      const fyy = py + PH - 2 - (S - 2) * this.sy * crouchY - bob;
      ctx.strokeStyle = "#c9a36b";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx, fyy + 2);
      ctx.quadraticCurveTo(fx - p.facing * 4, fyy - 3, fx - p.facing * 2 + Math.sin(t / 8), fyy - 6);
      ctx.stroke();
      const sparkX = fx - p.facing * 2 + Math.sin(t / 8);
      const sparkY = fyy - 7;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const sr = p.bombAvailable ? 4 + Math.sin(t / 2) * 1.5 : 2;
      ctx.fillStyle = p.bombAvailable ? "rgba(255,170,60,0.55)" : "rgba(120,120,120,0.4)";
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.bombAvailable ? "#fff3c4" : "#888";
      ctx.fillRect(Math.round(sparkX) - 1, Math.round(sparkY) - 1, 2, 2);
      // eye glow
      const ex = px + PW / 2 + p.facing * 4;
      const ey = py + PH - 2 - 13 * this.sy * crouchY - bob;
      ctx.fillStyle = p.dashTimer > 0 ? "rgba(255,224,102,0.5)" : "rgba(255,138,26,0.28)";
      ctx.beginPath();
      ctx.ellipse(ex, ey, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    // Shield pips follow the character and blink independently of combat state.
    for (let i = 0; i < s.shields; i++) {
      const x = Math.round(px + PW / 2 + (i - (s.shields - 1) / 2) * 7);
      const y = Math.round(py - 8 - (p.crouched ? 5 : 0));
      ctx.fillStyle = rarityColor("rare");
      ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + 3, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 3, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d5fff1"; ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    if (stats.electricDash && p.dashTimer > 0) {
      ctx.strokeStyle = rarityColor("epic"); ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(px) - 3, Math.round(py) - 3, PW + 6, PH + 6);
    }
    if (s.quakeArmed) {
      ctx.fillStyle = rarityColor("legendary");
      ctx.fillRect(Math.round(px + PW / 2) - 2, Math.round(py + PH + 3), 4, 4);
    }
    if (stats.bossBarrier) {
      ctx.strokeStyle = rarityColor("legendary"); ctx.globalAlpha = .35 + Math.sin(t / 12) * .12;
      ctx.beginPath(); ctx.arc(px + PW / 2, py + 9, 13, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    drawPlayerCombat(ctx, s, this.reducedMotion, skin.id);

    // rings
    for (const r of this.rings) {
      r.r += (r.max - r.r) * 0.18 + 0.5;
      const a = Math.max(0, 1 - r.r / r.max);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.rings = this.rings.filter((r) => r.r < r.max - 1);

    // particles
    ctx.save();
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vx *= 0.96;
      pt.vy += pt.grav;
      pt.life -= 1;
      const a = Math.max(0, pt.life / pt.max);
      ctx.globalCompositeOperation = pt.glow ? "lighter" : "source-over";
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      const sz = pt.glow ? Math.max(1, Math.round(pt.size * (0.5 + a))) : pt.size;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), sz, sz);
    }
    ctx.restore();
    this.particles = this.particles.filter((pt) => pt.life > 0);
    ctx.restore();

    // floating embers (screen space)
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const e of this.embers) {
      e.y -= e.v;
      e.x += Math.sin(t / 40 + e.p) * 0.2;
      if (e.y < -4) {
        e.y = VIEW_H + 4;
        e.x = Math.random() * VIEW_W;
      }
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t / 15 + e.p);
      ctx.fillStyle = T.ember;
      ctx.fillRect(Math.round((e.x - cx * 0.6 + VIEW_W * 8) % VIEW_W), Math.round(e.y), 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.drawImage(A.vignette, 0, 0, VIEW_W, VIEW_H);
    if (!this.cinematic) drawFinisherMeter(ctx, s, VIEW_W);
    if (s.boss && !this.cinematic) {
      ctx.save(); ctx.translate((VIEW_W - 480) / 2, 0);
      drawBossHud(ctx, s.boss); ctx.restore();
    }
    if (s.dark && !this.cinematic) drawDarkHud(ctx, s.dark, t, VIEW_W);
    if (this.cinematic && s.dark) drawDarkCinematic(ctx, this.cinematic, s.dark, A.dream, this.reducedMotion, VIEW_W, VIEW_H);
    if (this.cinematic && s.boss) drawBossCinematic(ctx, this.cinematic, s.boss, this.skin.id, A.dream, this.reducedMotion, VIEW_W, VIEW_H);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,240,200,${this.flash})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.flash *= 0.8;
      if (this.flash < 0.02) this.flash = 0;
    }
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
  if (e.state === "dead" && e.timer <= 0) return;
  const x = Math.round(e.x / SUB + e.w / 2);
  const bottom = Math.round(e.y / SUB + e.h);
  const duration = e.state === "windup" ? ENEMY_COMBAT.guardWindup : e.state === "punch" ? ENEMY_COMBAT.guardActive : e.state === "recover" ? ENEMY_COMBAT.guardRecovery : e.state === "charge" ? ENEMY_COMBAT.droneCharge : e.state === "throw" ? ENEMY_COMBAT.droneRecovery : 0;
  const phase = duration ? Math.min(7, Math.floor(e.timer * 8 / duration)) : Math.floor((t + Math.round(e.minX / SUB)) / 5) % 8;
  const state = e.state === "dead" ? (e.kind === "brute" ? "recover" : "hover") : e.state;
  const sprite = getEnemyCanvas(e.kind, state, phase);
  ctx.save();
  if ((e.hurt ?? 0) > 0) ctx.globalAlpha = t % 4 < 2 ? .45 : 1;
  if (e.kind === "brute" && e.state !== "dead") {
    ctx.fillStyle = ENEMY_PALETTE.shade; ctx.fillRect(x - 8, bottom - 41, 16, 3);
    ctx.fillStyle = ENEMY_PALETTE.amber; ctx.fillRect(x - 8, bottom - 41, (e.hp ?? 2) * 8, 3);
  }
  if (e.state === "dead") ctx.globalAlpha = Math.max(0, e.timer / 24);
  if (e.state === "windup") {
    const box = enemyPunchBox(e, true);
    if (box) {
      const locked = e.timer >= ENEMY_COMBAT.guardWindup - ENEMY_COMBAT.guardLock;
      ctx.fillStyle = ENEMY_PALETTE.warning;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = locked ? ENEMY_PALETTE.redHi : ENEMY_PALETTE.amber;
      ctx.lineWidth = 1;
      ctx.setLineDash(locked ? [] : [2, 2]);
      ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
      ctx.setLineDash([]);
      ctx.fillStyle = ENEMY_PALETTE.amber;
      ctx.fillRect(x - 6, bottom - 39, Math.max(1, Math.floor(12 * e.timer / ENEMY_COMBAT.guardWindup)), 2);
    }
  }
  if (e.state === "punch") {
    const box = enemyPunchBox(e);
    if (box) {
      ctx.fillStyle = ENEMY_PALETTE.strike;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = ENEMY_PALETTE.white;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + 2); ctx.lineTo(box.x + box.w, box.y + 2);
      ctx.stroke();
    }
  }
  if (e.state === "charge") {
    const muzzle = enemyMuzzle(e);
    const locked = e.timer >= ENEMY_COMBAT.droneCharge - ENEMY_COMBAT.droneLock;
    const tx = e.aimX / SUB;
    const ty = e.aimY / SUB;
    ctx.strokeStyle = locked ? ENEMY_PALETTE.redHi : ENEMY_PALETTE.teal;
    ctx.lineWidth = 1;
    ctx.setLineDash(locked ? [] : [3, 5]);
    ctx.beginPath(); ctx.moveTo(muzzle.x / SUB, muzzle.y / SUB); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeRect(Math.round(tx) - 4.5, Math.round(ty) - 4.5, 9, 9);
    ctx.beginPath(); ctx.moveTo(tx - 7, ty); ctx.lineTo(tx + 7, ty); ctx.moveTo(tx, ty - 7); ctx.lineTo(tx, ty + 7); ctx.stroke();
    ctx.fillStyle = locked ? ENEMY_PALETTE.redHi : ENEMY_PALETTE.teal;
    ctx.fillRect(x - 8, bottom - 32, Math.max(1, Math.floor(16 * e.timer / ENEMY_COMBAT.droneCharge)), 2);
  }
  if (e.kind === "brute") {
    ctx.fillStyle = ENEMY_PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(x, bottom, 12, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(x, bottom);
  ctx.scale(e.facing < 0 ? -1 : 1, 1);
  // Local x=20 is the torso centre. The sprite's body follows the real hitbox.
  if (e.state === "dead") {
    ctx.translate(0, 4 * (1 - e.timer / 24));
    ctx.rotate((1 - e.timer / 24) * .8);
  }
  ctx.drawImage(sprite, -20, e.kind === "brute" ? -34 : -28);
  ctx.restore();
}

function drawEnemyShot(ctx: CanvasRenderingContext2D, shot: EnemyShot, t: number) {
  const x = shot.x / SUB;
  const y = shot.y / SUB;
  const pulse = t % 4 < 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = ENEMY_PALETTE.teal;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.4;
  ctx.beginPath(); ctx.moveTo(x - shot.vx / SUB * 7, y - shot.vy / SUB * 7); ctx.lineTo(x, y); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = ENEMY_PALETTE.glow;
  ctx.fillRect(Math.round(x - 5), Math.round(y - 5), 10, 10);
  ctx.fillStyle = ENEMY_PALETTE.teal;
  ctx.fillRect(Math.round(x - (pulse ? 3 : 2)), Math.round(y - (pulse ? 2 : 3)), pulse ? 6 : 4, pulse ? 4 : 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2, 2);
  ctx.restore();
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  px: number,
  py: number,
  facing: number,
  sx: number,
  sy: number,
  tilt: number,
) {
  const footX = px + PW / 2;
  const footY = py + PH - 1;
  ctx.save();
  ctx.translate(Math.round(footX), Math.round(footY));
  ctx.rotate(tilt);
  ctx.scale(facing * sx, sy);
  ctx.drawImage(img, -img.width / 2, -img.height);
  ctx.restore();
}
