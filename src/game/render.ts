// Cosmetic-only renderer. Math.random is fine here: it never touches the sim.
import { TILE, tileAt, type Level, type Sign } from "./level";
import { EV_BOMB, EV_DASH, EV_DIE, EV_JUMP, EV_LAND, EV_SPRING, EV_WALLJUMP, PH, PW, SUB, type SimState } from "./sim";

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
}

export class Renderer {
  particles: Particle[] = [];
  camX = 0;
  camY = 0;
  shake = 0;
  t = 0;
  trail: { x: number; y: number; life: number; facing: number }[] = [];

  burst(x: number, y: number, n: number, colors: string[], speed: number, size = 2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 20 + Math.random() * 20,
        max: 40,
        color: colors[i % colors.length] ?? "#fff",
        size,
      });
    }
  }

  onEvents(s: SimState, reducedMotion: boolean) {
    const p = s.player;
    const cx = p.x / SUB + PW / 2;
    const fy = p.y / SUB + PH;
    if (s.events & (EV_JUMP | EV_WALLJUMP)) this.burst(cx, fy, 6, ["#e8e2d0", "#bfb8a5"], 1.2);
    if (s.events & EV_LAND) this.burst(cx, fy, 4, ["#e8e2d0"], 0.8);
    if (s.events & EV_DASH) {
      this.burst(cx, fy - 8, 10, ["#ffb347", "#ff6b1a", "#ffe066"], 2);
      if (!reducedMotion) this.shake = 3;
    }
    if (s.events & EV_BOMB) {
      this.burst(cx, fy, 28, ["#ff6b1a", "#ffe066", "#ff3d3d", "#3a3a3a"], 3.5, 3);
      if (!reducedMotion) this.shake = 7;
    }
    if (s.events & EV_SPRING) this.burst(cx, fy, 10, ["#7cf2c5", "#ffffff"], 2);
    if (s.events & EV_DIE) {
      this.burst(cx, fy - 9, 30, ["#111", "#ff6b1a", "#ffe066", "#2f6bff"], 3, 3);
      if (!reducedMotion) this.shake = 6;
    }
  }

  draw(ctx: CanvasRenderingContext2D, level: Level, signs: Sign[], s: SimState) {
    this.t += 1;
    const p = s.player;
    const px = p.x / SUB;
    const py = p.y / SUB;
    if (p.dashTimer > 0 && this.t % 2 === 0) this.trail.push({ x: px, y: py, life: 10, facing: p.facing });

    // camera
    const targetX = px + PW / 2 - VIEW_W / 2 + p.facing * 30;
    const targetY = py - VIEW_H / 2 + 20;
    this.camX += (targetX - this.camX) * 0.12;
    this.camY += (targetY - this.camY) * 0.12;
    this.camX = Math.max(0, Math.min(level.width * TILE - VIEW_W, this.camX));
    this.camY = Math.max(0, Math.min(level.height * TILE - VIEW_H, this.camY));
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
    grad.addColorStop(0, "#1b1440");
    grad.addColorStop(0.6, "#5a2a6b");
    grad.addColorStop(1, "#ff7a59");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // parallax dunes
    ctx.fillStyle = "#3a1f52";
    for (let i = -1; i < 8; i++) {
      const bx = i * 120 - ((cx * 0.25) % 120);
      ctx.beginPath();
      ctx.moveTo(bx, VIEW_H);
      ctx.lineTo(bx + 60, VIEW_H - 90);
      ctx.lineTo(bx + 120, VIEW_H);
      ctx.fill();
    }
    ctx.fillStyle = "#2a1640";
    for (let i = -1; i < 10; i++) {
      const bx = i * 70 - ((cx * 0.5) % 70);
      ctx.fillRect(bx, VIEW_H - 50 - ((i * 37) % 30), 40, 80);
    }

    ctx.save();
    ctx.translate(-cx, -cy);

    // tiles
    const tx0 = Math.floor(cx / TILE) - 1;
    const tx1 = Math.floor((cx + VIEW_W) / TILE) + 1;
    const ty0 = Math.floor(cy / TILE) - 1;
    const ty1 = Math.floor((cy + VIEW_H) / TILE) + 1;
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const c = tileAt(level, tx, ty);
        const x = tx * TILE;
        const y = ty * TILE;
        if (c === "#") {
          ctx.fillStyle = "#24203a";
          ctx.fillRect(x, y, TILE, TILE);
          if (tileAt(level, tx, ty - 1) !== "#") {
            ctx.fillStyle = "#ff4fd8";
            ctx.fillRect(x, y, TILE, 2);
            ctx.fillStyle = "#3d3560";
            ctx.fillRect(x, y + 2, TILE, 3);
          }
          ctx.fillStyle = "#2e2948";
          if ((tx + ty) % 2 === 0) ctx.fillRect(x + 4, y + 8, 3, 3);
        } else if (c === "^") {
          ctx.fillStyle = "#ff3d5a";
          for (let k = 0; k < 4; k++) {
            ctx.beginPath();
            ctx.moveTo(x + k * 4, y + TILE);
            ctx.lineTo(x + k * 4 + 2, y + TILE / 2);
            ctx.lineTo(x + k * 4 + 4, y + TILE);
            ctx.fill();
          }
        } else if (c === "S") {
          ctx.fillStyle = "#7cf2c5";
          ctx.fillRect(x + 1, y + 12, 14, 4);
          ctx.fillStyle = "#c8fff0";
          ctx.fillRect(x + 3, y + 9, 10, 3);
        } else if (c === "C") {
          const active = s.checkpointTile === ty * level.width + tx;
          ctx.fillStyle = "#ccc";
          ctx.fillRect(x + 7, y, 2, TILE);
          ctx.fillStyle = active ? "#ffb347" : "#666";
          ctx.fillRect(x + 9, y + 1, 6, 5);
        } else if (c === "G") {
          const glow = 0.6 + 0.4 * Math.sin(this.t / 8);
          ctx.fillStyle = `rgba(255,224,102,${glow})`;
          ctx.fillRect(x + 2, y - 16, 12, 32);
          ctx.fillStyle = "#fff";
          ctx.fillRect(x + 6, y - 12, 4, 24);
        }
      }

    // signs
    ctx.font = "bold 9px Cairo, sans-serif";
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    for (const sign of signs) {
      const x = sign.tx * TILE + 8;
      const y = sign.ty * TILE + 8;
      const w = ctx.measureText(sign.text).width + 10;
      ctx.fillStyle = "rgba(10,8,25,0.75)";
      ctx.fillRect(x - w / 2, y - 9, w, 14);
      ctx.fillStyle = "#ffe066";
      ctx.fillText(sign.text, x, y + 1);
    }

    // dash trail
    for (const tr of this.trail) {
      ctx.globalAlpha = tr.life / 14;
      ctx.fillStyle = "#ff8a3d";
      ctx.beginPath();
      ctx.arc(tr.x + PW / 2, tr.y + PH - 9, 9, 0, Math.PI * 2);
      ctx.fill();
      tr.life -= 1;
    }
    ctx.globalAlpha = 1;
    this.trail = this.trail.filter((t) => t.life > 0);

    if (s.deadTimer === 0) drawDream(ctx, s, this.t);

    // particles
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.08;
      pt.life -= 1;
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((pt) => pt.life > 0);
    ctx.restore();
  }
}

function drawDream(ctx: CanvasRenderingContext2D, s: SimState, t: number) {
  const p = s.player;
  const crouch = p.crouched;
  const cx = Math.round(p.x / SUB + PW / 2);
  const feet = Math.round(p.y / SUB + PH);
  const sq = crouch ? 0.7 : 1;
  const r = 9;
  const by = feet - Math.round(r * sq) - 1;
  const f = p.facing;

  // hoodie (lower half)
  ctx.fillStyle = "#2f6bff";
  ctx.beginPath();
  ctx.ellipse(cx, by, r + 1, Math.round(r * sq) + 1, 0, 0, Math.PI);
  ctx.fill();
  // body
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.ellipse(cx, by, r, Math.round(r * sq), 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - r, by - 1, r * 2, 2);
  // hoodie stripe "X"
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(cx - 1, by + 3, 1, 1);
  ctx.fillRect(cx + 1, by + 3, 1, 1);
  ctx.fillRect(cx, by + 4, 1, 1);
  ctx.fillRect(cx - 1, by + 5, 1, 1);
  ctx.fillRect(cx + 1, by + 5, 1, 1);
  // eyes
  const glow = p.dashTimer > 0 ? "#ffe066" : "#ff8a1a";
  ctx.fillStyle = glow;
  const ey = by - Math.round(4 * sq);
  ctx.fillRect(cx + f * 1, ey, 2, 3);
  ctx.fillRect(cx + f * 5, ey, 2, 3);
  // grin
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(cx + f * 1, by - 1, 6, 1);
  ctx.fillRect(cx + f * 2 - (f < 0 ? 4 : 0), by, 4, 1);
  // fuse
  ctx.strokeStyle = "#c9a36b";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const fx = cx - f * 3;
  const fy = by - Math.round(r * sq);
  ctx.moveTo(fx, fy);
  ctx.quadraticCurveTo(fx - f * 3, fy - 4, fx - f * 1, fy - 7);
  ctx.stroke();
  const ready = p.bombAvailable;
  ctx.fillStyle = t % 6 < 3 ? "#ffe066" : ready ? "#ff6b1a" : "#555";
  ctx.fillRect(fx - f * 1 - 1, fy - 9, 3, 3);
}
