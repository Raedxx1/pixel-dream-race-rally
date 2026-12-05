// Cosmetic-only renderer. Math.random is fine here: it never touches the sim.
import { TILE, tileAt, type Level, type ThemeId } from "./level";
import {
  EV_ATTACK,
  EV_BOMB,
  EV_CHECKPOINT,
  EV_DASH,
  EV_DIE,
  EV_ENEMY_HIT,
  EV_FINISH,
  EV_JUMP,
  EV_KILL,
  EV_LAND,
  EV_SLIDE,
  EV_SPRING,
  EV_WALLJUMP,
  PH,
  PW,
  SUB,
  type SimState,
  type Enemy,
} from "./sim";
import { DEFAULT_SKIN, phaseFor, skinById, type PoseState, type SkinDef, type SkinId } from "./skins";
import { getSkinCanvas, getSkinGhost } from "./skinSprites";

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

const THEMES: Record<ThemeId, Theme> = {
  desert: {
    sky: ["#0d0826", "#3a1752", "#a33a6e", "#ff8a5c"],
    sun: ["#ffe066", "#ff3d8a"],
    sunHalo: "#ff6bb0",
    far: "#3b1d5e",
    farHi: "#5a2b72",
    mid: "#2a1546",
    midHi: "#3d1f5c",
    near: "#12081f",
    accent: "#ff4fd8",
    base: "#2a2140",
    bricks: ["#3a2d55", "#33284c", "#2e2446"],
    brickHi: "#43355f",
    crack: "#1c1630",
    top: "#e3b878",
    topHi: "#f6d79c",
    topShade: "#b8865a",
    haze: "255,120,140",
    ember: "255,180,90",
    plant: "#4fd18b",
    stars: true,
  },
  arcade: {
    sky: ["#05031a", "#1a0b3d", "#4b1670", "#ff3d9a"],
    sun: ["#7cf2ff", "#ff4fd8"],
    sunHalo: "#5ad8ff",
    far: "#1c0f3f",
    farHi: "#3a2080",
    mid: "#130a2e",
    midHi: "#22134d",
    near: "#07041a",
    accent: "#39ffb0",
    base: "#17173a",
    bricks: ["#26265a", "#212150", "#1c1c47"],
    brickHi: "#34347a",
    crack: "#0e0e2a",
    top: "#39ffb0",
    topHi: "#c4ffe9",
    topShade: "#1f9e74",
    haze: "255,60,160",
    ember: "120,240,255",
    plant: "#ff4fd8",
    stars: true,
  },
  forest: {
    sky: ["#04120d", "#0f3a2a", "#3d7a3a", "#f2c45a"],
    sun: ["#fff2a8", "#f2a93a"],
    sunHalo: "#ffe28a",
    far: "#14402e",
    farHi: "#1f5a3e",
    mid: "#0c2c20",
    midHi: "#154030",
    near: "#05170f",
    accent: "#ffd84a",
    base: "#2b2016",
    bricks: ["#3d2d1d", "#36281a", "#302317"],
    brickHi: "#4d3a27",
    crack: "#1a120a",
    top: "#5fcf4a",
    topHi: "#b2f585",
    topShade: "#2f7a2a",
    haze: "240,220,120",
    ember: "220,255,120",
    plant: "#ff7ab0",
    stars: false,
  },
  factory: {
    sky: ["#09090d", "#1e181d", "#4a1f1f", "#ff5a2a"],
    sun: ["#ffb347", "#ff3d3d"],
    sunHalo: "#ff6a3d",
    far: "#241c20",
    farHi: "#3a2a2a",
    mid: "#18131a",
    midHi: "#2a2228",
    near: "#0b090d",
    accent: "#ff3d3d",
    base: "#23252b",
    bricks: ["#34373e", "#2f3239", "#2a2c33"],
    brickHi: "#474b55",
    crack: "#15161a",
    top: "#ffb020",
    topHi: "#ffe08a",
    topShade: "#2a2c33",
    haze: "255,90,40",
    ember: "255,140,60",
    plant: "#ff3d3d",
    stars: false,
  },
  sky: {
    sky: ["#2f7fd9", "#5eaaf5", "#a9d8ff", "#fff3c4"],
    sun: ["#ffffff", "#fff07a"],
    sunHalo: "#ffffff",
    far: "#8cc4f5",
    farHi: "#b5dcff",
    mid: "#d6ecff",
    midHi: "#ffffff",
    near: "#ffffff",
    accent: "#ffe066",
    base: "#4a5878",
    bricks: ["#5d6e92", "#57688b", "#516184"],
    brickHi: "#7a8db5",
    crack: "#3a4662",
    top: "#7be36b",
    topHi: "#d0ffa8",
    topShade: "#3e9a3a",
    haze: "255,255,255",
    ember: "255,255,255",
    plant: "#ffffff",
    stars: false,
  },
};

function buildTiles(T: Theme) {
  const top: HTMLCanvasElement[] = [];
  const inner: HTMLCanvasElement[] = [];
  for (let v = 0; v < 4; v++) {
    for (const isTop of [true, false]) {
      const [c, g] = makeCanvas(TILE, TILE);
      g.fillStyle = T.base;
      g.fillRect(0, 0, TILE, TILE);
      for (let row = 0; row < 4; row++) {
        const off = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const bx = col * 8 + off;
          const by = row * 4;
          const shade = hash(v * 7 + col, row + (isTop ? 11 : 3));
          g.fillStyle = T.bricks[shade > 0.66 ? 0 : shade > 0.33 ? 1 : 2];
          g.fillRect(bx + 1, by + 1, 7, 3);
          g.fillStyle = T.brickHi;
          g.fillRect(bx + 1, by + 1, 7, 1);
        }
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
        if (T === THEMES.factory) {
          g.fillStyle = "#1a1a1a";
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
              g.fillStyle = hash(wy, wx) > 0.5 ? "#ff4fd8" : "#39ffb0";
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
        g.fillStyle = "#ffb020";
        for (let k = 0; k < 4; k++) g.fillRect(x + 10, H - h - 46 + k * 4, 12, 1);
        g.fillStyle = "#ff3d3d";
        g.fillRect(x + 14, H - h - 54, 4, 3);
        for (let wx = x + 6; wx < x + 56; wx += 10)
          if (hash(wx, x) > 0.4) {
            g.fillStyle = "#ffb347";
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
        g.fillStyle = "#7a8db5";
        g.beginPath();
        g.moveTo(ix, iy);
        g.lineTo(ix + iw, iy);
        g.lineTo(ix + iw / 2, iy + iw * 0.6);
        g.fill();
        g.fillStyle = "#7be36b";
        g.fillRect(ix, iy - 3, iw, 4);
      }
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
        g.fillStyle = "#ff4fd8";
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
  particles: Particle[] = [];
  rings: Ring[] = [];
  camX = 0;
  camY = 0;
  shake = 0;
  flash = 0;
  t = 0;
  sx = 1;
  sy = 1;
  tilt = 0;
  springAnim = 0;
  wasGround = true;
  trail: { x: number; y: number; life: number; facing: number; crouched: boolean }[] = [];
  stars: { x: number; y: number; s: number; p: number }[] = [];
  embers: { x: number; y: number; v: number; p: number }[] = [];
  assets: {
    dream: HTMLCanvasElement;
    ghost: HTMLCanvasElement;
    vignette: HTMLCanvasElement;
  } | null = null;
  enemySprites: { drone: HTMLImageElement[]; guard: HTMLImageElement[] } | null = null;
  themes = new Map<ThemeId, ThemeAssets>();
  skin: SkinDef;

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
    const loadFrames = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => {
        const frame = new Image();
        frame.src = `/assets/enemies/${prefix}-${i + 1}.png`;
        return frame;
      });
    this.enemySprites = { drone: loadFrames("drone", 4), guard: loadFrames("turret", 6) };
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
    const p = s.player;
    const cx = p.x / SUB + PW / 2;
    const fy = p.y / SUB + PH;
    const fx = this.skin.fx;
    const dust = fx.dust;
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
      this.burst(cx, fy - 9, 14, fx.dash, 2.2, 2, 0, true);
      this.rings.push({ x: cx, y: fy - 9, r: 4, max: 22, color: fx.dash[0] ?? "#ffb347" });
      this.sx = 1.35;
      this.sy = 0.75;
      if (!reducedMotion) this.shake = 3;
    }
    if (s.events & EV_BOMB) {
      this.burst(cx, fy, 34, fx.boom, 4, 3, 0.06, true);
      this.burst(cx, fy, 14, ["#3a3346", "#5a5068"], 1.5, 4, -0.02);
      this.rings.push({ x: cx, y: fy, r: 4, max: 48, color: fx.boom[1] ?? "#ffe066" });
      this.sx = 0.7;
      this.sy = 1.35;
      if (!reducedMotion) {
        this.shake = 8;
        this.flash = 0.5;
      }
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

  draw(ctx: CanvasRenderingContext2D, level: Level, s: SimState) {
    if (!this.assets) this.init();
    const A0 = this.assets;
    if (!A0) return;
    const T = THEMES[level.theme];
    let TA = this.themes.get(level.theme);
    if (!TA) {
      TA = { tiles: buildTiles(T), back: buildBackdrop(level.theme, T) };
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
    const skinGhost = isDream ? null : getSkinGhost(skin);
    if (p.dashTimer > 0 && t % 2 === 0) this.trail.push({ x: px, y: py, life: 12, facing: p.facing, crouched: p.crouched });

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

    // camera
    const targetX = px + PW / 2 - VIEW_W / 2 + p.facing * 36;
    const targetY = py - VIEW_H / 2 + 10;
    this.camX += (targetX - this.camX) * 0.1;
    this.camY += (targetY - this.camY) * 0.1;
    this.camX = Math.max(0, Math.min(level.width * TILE - VIEW_W, this.camX));
    this.camY = Math.max(-40, Math.min(level.height * TILE - VIEW_H + 14, this.camY));
    let sx = 0;
    let sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= 0.85;
      if (this.shake < 0.3) this.shake = 0;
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
    // synthwave sun
    const sunX = 330 - cx * 0.04;
    const sunY = 140 - cy * 0.05;
    const sg = ctx.createLinearGradient(0, sunY - 50, 0, sunY + 50);
    sg.addColorStop(0, T.sun[0]);
    sg.addColorStop(1, T.sun[1]);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = T.sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = T.sky[2];
    if (level.theme !== "sky") for (let i = 0; i < 6; i++) ctx.fillRect(sunX - 50, sunY + 6 + i * 7, 100, 1 + Math.floor(i / 2));
    ctx.restore();

    // parallax layers
    const factors = [0.12, 0.28, 0.5];
    A.back.forEach((layer, i) => {
      const f = factors[i] ?? 0.3;
      const off = -((cx * f) % layer.width);
      const oy = Math.round(-cy * f * 0.3);
      ctx.drawImage(layer, Math.round(off), oy);
      ctx.drawImage(layer, Math.round(off) + layer.width, oy);
    });
    // haze
    const haze = ctx.createLinearGradient(0, VIEW_H * 0.55, 0, VIEW_H);
    haze.addColorStop(0, `rgba(${T.haze},0)`);
    haze.addColorStop(1, `rgba(${T.haze},0.18)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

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

    // Enemies and their shots are part of the deterministic simulation.
    for (const enemy of s.enemies) drawEnemy(ctx, enemy, t, this.enemySprites);
    for (const shot of s.shots) drawEnemyShot(ctx, shot.x / SUB, shot.y / SUB, t);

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
      drawSprite(ctx, skinGhost ?? A.ghost, tr.x, tr.y, tr.facing, 1, tr.crouched ? 0.7 : 1, 0);
      tr.life -= 1;
    }
    ctx.globalAlpha = 1;
    this.trail = this.trail.filter((tr) => tr.life > 0);

    // squash & stretch easing
    this.sx += (1 - this.sx) * 0.2;
    this.sy += (1 - this.sy) * 0.2;
    const targetTilt = p.dashTimer > 0 ? p.facing * 0.25 : p.onGround ? 0 : Math.max(-0.2, Math.min(0.2, p.vx / 4000));
    this.tilt += (targetTilt - this.tilt) * 0.25;
    if (this.springAnim > 0) this.springAnim -= 1;

    if (s.deadTimer === 0 && !isDream) {
      const moving = p.onGround && Math.abs(p.vx) > 100;
      const st: PoseState = p.attackTimer > 0 ? "attack" : p.dashTimer > 0 ? "dash" : !p.onGround ? "air" : moving ? "run" : "idle";
      const sprite = getSkinCanvas(skin, { st, ph: phaseFor(st, t, p.vy) });
      const crouchK = p.crouched ? 0.62 : 1;
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(px + PW / 2, py + PH + 0.5, 7, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (sprite) {
        drawSprite(ctx, sprite, px, py, p.facing, this.sx, this.sy * crouchK, this.tilt);
        if (p.attackTimer > 0) drawAttack(ctx, p.x / SUB, p.y / SUB, p.attackDirX, p.attackDirY, p.attackTimer, skin.fx.accent);
        // Double-jump indicator: bright while available, grey once spent.
        const sparkX = px + PW / 2;
        const sparkY = py + PH - 1 - (sprite.height - 2) * this.sy * crouchK - 3;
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
      if (p.attackTimer > 0) drawAttack(ctx, px, py - bob, p.attackDirX, p.attackDirY, p.attackTimer, skin.fx.accent);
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
      ctx.fillStyle = `rgba(${T.ember},${0.25 + 0.25 * Math.sin(t / 15 + e.p)})`;
      ctx.fillRect(Math.round((e.x - cx * 0.6 + VIEW_W * 8) % VIEW_W), Math.round(e.y), 1, 1);
    }
    ctx.restore();

    ctx.drawImage(A.vignette, 0, 0);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,240,200,${this.flash})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.flash *= 0.8;
      if (this.flash < 0.02) this.flash = 0;
    }
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number, sprites: Renderer["enemySprites"]) {
  const x = Math.round(e.x / SUB);
  const y = Math.round(e.y / SUB);
  const frames = e.kind === "brute" ? sprites?.guard : sprites?.drone;
  const frameIndex = e.kind === "brute"
    ? e.state === "windup" ? 0 : e.state === "punch" ? 4 : e.state === "recover" ? 5 : Math.floor(t / 10) % 4
    : e.state === "charge" ? 3 : e.state === "throw" ? 2 : Math.floor(t / 12) % 4;
  const image = frames?.[frameIndex];
  if (image?.complete && image.naturalWidth > 0) {
    if (e.state === "dead" && e.timer <= 0) return;
    const drawH = e.kind === "brute" ? 38 : 34;
    const drawW = (image.naturalWidth / image.naturalHeight) * drawH;
    const centerX = x + e.w / 2;
    const destY = e.kind === "brute" ? y + e.h - drawH : y + e.h / 2 - drawH / 2;
    ctx.save();
    if (e.state === "dead") ctx.globalAlpha = e.timer / 24;
    ctx.drawImage(image, Math.round(centerX - drawW / 2), destY, drawW, drawH);
    if (e.kind === "brute" && e.state === "windup") {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255,224,102,.8)";
      ctx.fillRect(Math.round(centerX - 3), destY + 3, 6, 3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(centerX - 1), destY + 3, 2, 2);
    }
    if (e.kind === "brute" && e.state === "punch") {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255,224,102,.35)";
      ctx.fillRect(Math.round(centerX + e.facing * 8 - 7), destY + 16, 14, 10);
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(Math.round(centerX + e.facing * 14 - 3), destY + 18, 6, 5);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(centerX + e.facing * 17 - 1), destY + 19, 3, 2);
    }
    if (e.kind === "flyer" && e.state === "charge") {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(124,242,255,.45)";
      ctx.fillRect(Math.round(centerX - 6), destY + drawH - 8, 12, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(centerX - 2), destY + drawH - 5, 4, 3);
    }
    ctx.restore();
    return;
  }
  if (e.state === "dead") {
    if (e.timer <= 0) return;
    ctx.save();
    ctx.globalAlpha = e.timer / 24;
  }
  if (e.kind === "brute") {
    const crouch = e.state === "windup" ? 3 : 0;
    const punch = e.state === "punch";
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(x + 2, y + e.h - 1, e.w + 2, 2);
    ctx.fillStyle = "#17391f";
    ctx.fillRect(x + 2, y + 8 + crouch, 15, 10 - crouch);
    ctx.fillStyle = "#3fbf6a";
    ctx.fillRect(x + 1, y + 5 + crouch, 16, 10 - crouch);
    ctx.fillStyle = "#86e89a";
    ctx.fillRect(x + 4, y + 6 + crouch, 9, 3);
    ctx.fillStyle = "#e8384f";
    ctx.fillRect(x + 3, y + 2 + crouch, 12, 7);
    ctx.fillStyle = "#ff8b9b";
    ctx.fillRect(x + 5, y + 3 + crouch, 6, 2);
    ctx.fillStyle = e.state === "windup" ? "#ffe066" : "#ffffff";
    ctx.fillRect(x + (e.facing > 0 ? 11 : 4), y + 5 + crouch, 2, 2);
    ctx.fillStyle = "#16101f";
    ctx.fillRect(x + (e.facing > 0 ? 12 : 5), y + 6 + crouch, 1, 1);
    ctx.fillStyle = "#245137";
    ctx.fillRect(x + 3, y + 16, 4, 4);
    ctx.fillRect(x + 12, y + 16, 4, 4);
    if (punch) {
      const armX = e.facing > 0 ? x + 17 : x - 7;
      ctx.fillStyle = "#3fbf6a";
      ctx.fillRect(armX, y + 9, 9, 4);
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(armX + (e.facing > 0 ? 6 : 0), y + 8, 4, 6);
    }
    if (e.state === "windup") {
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(x + (e.facing > 0 ? 18 : -5), y - 5, 3, 2);
    }
  } else {
    const flap = Math.sin((t + e.timer) / 3) * (e.state === "charge" ? 8 : 5);
    const cx = x + 9;
    const cy = y + 8;
    ctx.fillStyle = e.state === "charge" ? "#ff7ad9" : "#ff9cda";
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - 1);
    ctx.lineTo(x - 4, cy - 5 - flap);
    ctx.lineTo(x + 3, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 1);
    ctx.lineTo(x + 22, cy - 5 + flap);
    ctx.lineTo(x + 15, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#5a2aa8";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b98cff";
    ctx.fillRect(cx - 4, cy - 6, 7, 3);
    ctx.fillStyle = "#fff7b0";
    ctx.fillRect(cx + e.facing * 2, cy - 2, 3, 3);
    ctx.fillStyle = "#ff7ad9";
    ctx.fillRect(cx + e.facing * 2, cy + 3, 4, 2);
    if (e.state === "charge") {
      ctx.fillStyle = "rgba(124,242,255,.35)";
      ctx.beginPath();
      ctx.arc(cx + e.facing * 9, cy + 3, 7 + (e.timer % 5), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7cf2ff";
      ctx.fillRect(cx + e.facing * 8, cy + 2, 3, 3);
    }
  }
  if (e.state === "dead") ctx.restore();
}

function drawEnemyShot(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const pulse = t % 4 < 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "rgba(124,242,255,.25)";
  ctx.fillRect(Math.round(x - 5), Math.round(y - 5), 10, 10);
  ctx.fillStyle = "#7cf2ff";
  ctx.fillRect(Math.round(x - (pulse ? 3 : 2)), Math.round(y - (pulse ? 2 : 3)), pulse ? 6 : 4, pulse ? 4 : 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2, 2);
  ctx.restore();
}

function drawAttack(ctx: CanvasRenderingContext2D, x: number, y: number, dirX: number, dirY: number, frame: number, accent: string) {
  const radius = 14 + Math.min(21, frame * 2.6);
  const cx = Math.round(x + PW / 2);
  const cy = Math.round(y + PH / 2);
  const alpha = Math.max(0.25, 1 - Math.max(0, frame - 6) * 0.18);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(dirY, dirX));
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * 0.16;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius, -0.55, 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha * 0.95;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -0.55, 0.55);
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 4, -0.48, 0.48);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  const tipX = Math.round(Math.cos(0.55) * radius);
  const tipY = Math.round(Math.sin(0.55) * radius);
  ctx.fillRect(tipX - 1, tipY - 1, 3, 3);
  ctx.fillRect(tipX - 1, -tipY - 1, 3, 3);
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
