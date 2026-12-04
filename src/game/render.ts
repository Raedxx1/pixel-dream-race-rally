// Cosmetic-only renderer. Math.random is fine here: it never touches the sim.
import { TILE, tileAt, type Level, type Sign } from "./level";
import {
  EV_BOMB,
  EV_CHECKPOINT,
  EV_DASH,
  EV_DIE,
  EV_FINISH,
  EV_JUMP,
  EV_LAND,
  EV_SLIDE,
  EV_SPRING,
  EV_WALLJUMP,
  PH,
  PW,
  SUB,
  type SimState,
} from "./sim";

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

function buildDream(tint: string | null): HTMLCanvasElement {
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

function buildTiles() {
  const top: HTMLCanvasElement[] = [];
  const inner: HTMLCanvasElement[] = [];
  for (let v = 0; v < 4; v++) {
    for (const isTop of [true, false]) {
      const [c, g] = makeCanvas(TILE, TILE);
      g.fillStyle = "#2a2140";
      g.fillRect(0, 0, TILE, TILE);
      // bricks
      for (let row = 0; row < 4; row++) {
        const off = row % 2 === 0 ? 0 : 4;
        for (let col = -1; col < 3; col++) {
          const bx = col * 8 + off;
          const by = row * 4;
          const shade = hash(v * 7 + col, row + (isTop ? 11 : 3));
          g.fillStyle = shade > 0.66 ? "#3a2d55" : shade > 0.33 ? "#33284c" : "#2e2446";
          g.fillRect(bx + 1, by + 1, 7, 3);
          g.fillStyle = "#43355f";
          g.fillRect(bx + 1, by + 1, 7, 1);
        }
      }
      // cracks / runes
      if (hash(v, 99) > 0.5) {
        g.fillStyle = "#1c1630";
        g.fillRect(4 + v, 9, 1, 3);
        g.fillRect(5 + v, 11, 2, 1);
      }
      if (isTop) {
        g.fillStyle = "#e3b878";
        g.fillRect(0, 0, TILE, 4);
        g.fillStyle = "#f6d79c";
        g.fillRect(0, 0, TILE, 1);
        g.fillStyle = "#b8865a";
        for (let x = 0; x < TILE; x++) if (hash(x, v + 40) > 0.45) g.fillRect(x, 4, 1, 1 + Math.floor(hash(x, v) * 2));
        g.fillStyle = "#ff4fd8";
        g.fillRect(0, 0, TILE, 1);
      }
      (isTop ? top : inner).push(c);
    }
  }
  return { top, inner };
}

function buildBackdrop(): HTMLCanvasElement[] {
  // [far mountains, mid ruins, near palms] each 960 wide, tiled
  const layers: HTMLCanvasElement[] = [];
  const W = 960;
  {
    const [c, g] = makeCanvas(W, VIEW_H);
    g.fillStyle = "#3b1d5e";
    g.beginPath();
    g.moveTo(0, VIEW_H);
    for (let x = 0; x <= W; x += 8) {
      const y = 150 + Math.sin(x / 70) * 22 + Math.sin(x / 23) * 8 + Math.sin(x / 160) * 18;
      g.lineTo(x, Math.round(y));
    }
    g.lineTo(W, VIEW_H);
    g.fill();
    g.fillStyle = "#5a2b72";
    for (let x = 0; x <= W; x += 8) {
      const y = 150 + Math.sin(x / 70) * 22 + Math.sin(x / 23) * 8 + Math.sin(x / 160) * 18;
      g.fillRect(x, Math.round(y), 8, 1);
    }
    layers.push(c);
  }
  {
    const [c, g] = makeCanvas(W, VIEW_H);
    const pyr = (bx: number, base: number, h: number) => {
      g.fillStyle = "#2a1546";
      g.beginPath();
      g.moveTo(bx - h, base);
      g.lineTo(bx, base - h);
      g.lineTo(bx + h, base);
      g.fill();
      g.fillStyle = "#3d1f5c";
      g.beginPath();
      g.moveTo(bx, base - h);
      g.lineTo(bx + h, base);
      g.lineTo(bx + h * 0.35, base);
      g.fill();
      g.fillStyle = "#ff4fd8";
      g.fillRect(bx - 1, base - h, 2, 2);
    };
    pyr(120, 230, 70);
    pyr(210, 230, 40);
    pyr(520, 230, 90);
    pyr(640, 230, 45);
    pyr(840, 230, 60);
    g.fillStyle = "#2a1546";
    g.fillRect(0, 228, W, 60);
    // ruined columns
    for (const x of [300, 340, 720, 760, 790]) {
      const h = 40 + ((x * 13) % 30);
      g.fillStyle = "#24123d";
      g.fillRect(x, 230 - h, 10, h);
      g.fillStyle = "#331a52";
      g.fillRect(x, 230 - h, 3, h);
      g.fillRect(x - 2, 230 - h, 14, 3);
    }
    layers.push(c);
  }
  {
    const [c, g] = makeCanvas(W, VIEW_H);
    const palm = (x: number, h: number) => {
      g.fillStyle = "#12081f";
      for (let i = 0; i < h; i++) g.fillRect(x + Math.round(Math.sin(i / 14) * 4), VIEW_H - i, 4, 1);
      const tx = x + Math.round(Math.sin(h / 14) * 4) + 2;
      const ty = VIEW_H - h;
      for (let a = 0; a < 7; a++) {
        const ang = Math.PI + (a / 6) * Math.PI;
        for (let r = 0; r < 22; r++) {
          const fx = tx + Math.cos(ang) * r;
          const fy = ty + Math.sin(ang) * r * 0.5 + (r * r) / 40;
          g.fillRect(Math.round(fx), Math.round(fy), 2, 2);
        }
      }
    };
    palm(60, 120);
    palm(380, 95);
    palm(430, 140);
    palm(800, 110);
    g.fillStyle = "#12081f";
    for (let x = 0; x < W; x += 4) g.fillRect(x, VIEW_H - 14 - Math.round(Math.sin(x / 30) * 4 + Math.sin(x / 9) * 2), 4, 30);
    layers.push(c);
  }
  return layers;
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
    tiles: { top: HTMLCanvasElement[]; inner: HTMLCanvasElement[] };
    back: HTMLCanvasElement[];
    vignette: HTMLCanvasElement;
  } | null = null;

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
      tiles: buildTiles(),
      back: buildBackdrop(),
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
    const p = s.player;
    const cx = p.x / SUB + PW / 2;
    const fy = p.y / SUB + PH;
    const dust = ["#f6d79c", "#e3b878", "#c79a66"];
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
      this.burst(cx, fy - 9, 14, ["#ffb347", "#ff6b1a", "#ffe066"], 2.2, 2, 0, true);
      this.rings.push({ x: cx, y: fy - 9, r: 4, max: 22, color: "#ffb347" });
      this.sx = 1.35;
      this.sy = 0.75;
      if (!reducedMotion) this.shake = 3;
    }
    if (s.events & EV_BOMB) {
      this.burst(cx, fy, 34, ["#ff6b1a", "#ffe066", "#ff3d3d", "#fff3c4"], 4, 3, 0.06, true);
      this.burst(cx, fy, 14, ["#3a3346", "#5a5068"], 1.5, 4, -0.02);
      this.rings.push({ x: cx, y: fy, r: 4, max: 48, color: "#ffe066" });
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
      this.burst(cx, fy - 9, 36, ["#15141e", "#ff6b1a", "#ffe066", "#2f6bff"], 3.5, 3, 0.1, false);
      this.rings.push({ x: cx, y: fy - 9, r: 4, max: 40, color: "#ff6b1a" });
      if (!reducedMotion) {
        this.shake = 7;
        this.flash = 0.35;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, level: Level, signs: Sign[], s: SimState) {
    if (!this.assets) this.init();
    const A = this.assets;
    if (!A) return;
    this.t += 1;
    const t = this.t;
    const p = s.player;
    const px = p.x / SUB;
    const py = p.y / SUB;
    if (p.dashTimer > 0 && t % 2 === 0) this.trail.push({ x: px, y: py, life: 12, facing: p.facing, crouched: p.crouched });

    // spark from fuse while running
    if (s.deadTimer === 0 && t % 3 === 0) {
      const fx = px + PW / 2 - p.facing * 4;
      const fy = py + PH - 22;
      this.particles.push({ x: fx, y: fy, vx: (Math.random() - 0.5) * 0.6, vy: -Math.random() * 0.8, life: 12, max: 12, color: p.bombAvailable ? "#ffe066" : "#777", size: 1, grav: 0.02, glow: true });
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
    grad.addColorStop(0, "#0d0826");
    grad.addColorStop(0.45, "#3a1752");
    grad.addColorStop(0.75, "#a33a6e");
    grad.addColorStop(1, "#ff8a5c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const st of this.stars) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(t / 40 + st.p));
      ctx.fillStyle = `rgba(255,240,220,${a})`;
      ctx.fillRect(Math.round((st.x - cx * 0.03 + VIEW_W * 4) % VIEW_W), st.y, st.s, st.s);
    }
    // synthwave sun
    const sunX = 330 - cx * 0.04;
    const sunY = 140 - cy * 0.05;
    const sg = ctx.createLinearGradient(0, sunY - 50, 0, sunY + 50);
    sg.addColorStop(0, "#ffe066");
    sg.addColorStop(1, "#ff3d8a");
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ff6bb0";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a33a6e";
    for (let i = 0; i < 6; i++) ctx.fillRect(sunX - 50, sunY + 6 + i * 7, 100, 1 + Math.floor(i / 2));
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
    haze.addColorStop(0, "rgba(255,120,140,0)");
    haze.addColorStop(1, "rgba(255,120,140,0.18)");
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
            ctx.fillStyle = "rgba(255,79,216,0.35)";
            ctx.fillRect(x, y, 1, TILE);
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
            ctx.fillStyle = "#4fd18b";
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
      drawSprite(ctx, A.ghost, tr.x, tr.y, tr.facing, 1, tr.crouched ? 0.7 : 1, 0);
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

    if (s.deadTimer === 0) {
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
      ctx.fillStyle = `rgba(255,180,90,${0.25 + 0.25 * Math.sin(t / 15 + e.p)})`;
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
  ctx.drawImage(img, -S / 2, -S);
  ctx.restore();
}
