// Hand-drawn pixel painters for every final-boss attack: minions, weapons, hazards and wards.
// Drawing only: positions and hit radii come from DarkState, so replays never change.
type Set = (x: number, y: number, c: string) => void;
const cache = new Map<string, HTMLCanvasElement>();

function sprite(key: string, w: number, h: number, ink: string, paint: (set: Set) => void): HTMLCanvasElement {
  const hit = cache.get(key); if (hit) return hit;
  const px: (string | null)[] = Array<string | null>(w * h).fill(null);
  const set: Set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; };
  paint(set);
  const filled = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (filled[y * w + x]) continue;
    const n = (dx: number, dy: number) => { const xx = x + dx, yy = y + dy; return xx >= 0 && xx < w && yy >= 0 && yy < h && filled[yy * w + xx]; };
    if (n(1, 0) || n(-1, 0) || n(0, 1) || n(0, -1)) px[y * w + x] = ink;
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const col = px[y * w + x]; if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); } }
  cache.set(key, c); return c;
}

/** Wing tip height per flap frame (0 = up, 3 = down). */
const FLAP = [-5, -2, 2, 4, 1, -3] as const;

/** A right-facing raven, `size` 1 (small) or 2 (big). `frame` 0-5 is the wing beat. */
export function ravenSprite(frame: number, body: string, shade: string, eye: string, beak: string, ink: string, size: 1 | 2): HTMLCanvasElement {
  const f = frame % 6; const w = size === 2 ? 24 : 16, h = size === 2 ? 18 : 13; const k = size === 2 ? 1.4 : 1;
  return sprite(`raven:${f}:${body}:${eye}:${ink}:${size}`, w, h, ink, set => {
    const cx = w / 2, cy = h / 2 + 1;
    // Tail fan behind.
    for (let i = 0; i < 4 * k; i++) for (let j = -Math.ceil(i / 2); j <= Math.ceil(i / 2); j++) set(cx - 4 * k - i, cy + j, j === 0 ? shade : body);
    // Body (teardrop).
    for (let y = -2 * k; y <= 2 * k; y++) for (let x = -4 * k; x <= 3 * k; x++) if ((x * x) / (16 * k * k) + (y * y) / (5 * k * k) <= 1) set(cx + x, cy + y, y > 0 ? shade : body);
    // Head, eye and beak.
    const hx = cx + 4 * k, hy = cy - 2 * k;
    for (let y = -2; y <= 1; y++) for (let x = -2; x <= 1; x++) if (x * x + y * y <= 4) set(hx + x, hy + y, body);
    set(hx, hy - 1, eye);
    set(hx + 2, hy, beak); set(hx + 3, hy, beak); if (size === 2) set(hx + 4, hy + 1, beak);
    // Two wings: the far one darker and slightly behind.
    const tip = (FLAP[f] ?? 0) * k;
    for (const [off, col] of [[-1, shade], [1, body]] as const) {
      const len = 7 * k;
      for (let i = 0; i <= len; i++) {
        const u = i / len; const y = cy - 1 + tip * u + (u > .6 ? Math.sign(tip) * (u - .6) * 4 : 0);
        const x = cx - 1 + off - u * 2 * k;
        const thick = Math.max(1, Math.round((1 - u) * 2 * k));
        for (let t = 0; t < thick; t++) set(x - t, y + (tip < 0 ? t : -t), col);
        if (i % 3 === 0 && u > .4) set(x - thick, y, shade); // primary feathers
      }
    }
  });
}

export function featherSprite(frame: number, body: string, edge: string, ink: string): HTMLCanvasElement {
  const f = frame % 4;
  return sprite(`feather:${f}:${body}:${ink}`, 9, 9, ink, set => {
    const a = f * Math.PI / 4; const ca = Math.cos(a), sa = Math.sin(a);
    for (let i = -3; i <= 3; i++) {
      set(4 + ca * i, 4 + sa * i, edge);
      const vane = 3 - Math.abs(i) > 0 ? 1 : 0;
      if (vane) { set(4 + ca * i - sa, 4 + sa * i + ca, body); set(4 + ca * i + sa, 4 + sa * i - ca, body); }
    }
  });
}

/** Low shadow flame running along the ground; facing right. */
export function flameWaveSprite(frame: number, deadly: string, core: string, trim: string, ink: string): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`wave:${f}:${deadly}:${ink}`, 18, 14, ink, set => {
    for (let x = 0; x < 18; x++) {
      const u = x / 17; const hgt = Math.round(3 + u * 7 + Math.sin(x * 1.3 + f * 1.1) * 2);
      for (let y = 0; y < hgt; y++) set(x, 13 - y, y > hgt - 3 ? trim : x > 6 && y < hgt - 3 && y > 1 ? core : deadly);
    }
  });
}

/** A screaming spirit wisp (shootable). */
export function spiritSprite(frame: number, body: string, shoot: string, eye: string, ink: string): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`spirit:${f}:${body}:${ink}`, 14, 16, ink, set => {
    for (let y = 0; y < 9; y++) for (let x = -5; x <= 5; x++) if (x * x + (y - 4) * (y - 4) <= 22) set(7 + x, 1 + y, Math.abs(x) >= 4 || y === 0 ? shoot : body);
    for (let i = 0; i < 6; i++) { const wob = Math.round(Math.sin(i * .9 + f) * 1.5); for (let x = -3 + (i >> 1); x <= 3 - (i >> 1); x++) set(7 + x + wob, 10 + i, i % 2 ? body : shoot); }
    set(5, 5, eye); set(9, 5, eye); set(5, 4, eye); set(9, 4, eye); set(7, 7 + (f % 2), ink); set(7, 8, ink);
  });
}

/** A small burning bat (embers). */
export function batSprite(frame: number, deadly: string, core: string, ink: string): HTMLCanvasElement {
  const f = frame % 4; const up = f === 0 ? -3 : f === 1 ? -1 : f === 2 ? 2 : 0;
  return sprite(`bat:${f}:${deadly}:${ink}`, 14, 10, ink, set => {
    for (let y = -1; y <= 2; y++) for (let x = -1; x <= 1; x++) set(7 + x, 5 + y, core);
    set(6, 3, deadly); set(8, 3, deadly);
    for (let i = 1; i <= 5; i++) { const y = 5 + Math.round(up * i / 5); set(7 - 1 - i, y, deadly); set(7 + 1 + i, y, deadly); if (i < 4) { set(6 - i, y + 1, deadly); set(8 + i, y + 1, deadly); } }
  });
}

/** Draws a sprite centred at x,y, rotated by `angle` and optionally flipped. */
export function blit(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, angle = 0, flip = false, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); if (angle) ctx.rotate(angle); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
}

/** Flowing cloth streamers drawn behind a body: smooth wind motion every frame. */
export function drawWindCloth(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, frame: number, o: { color: string; edge: string; len: number; strands: number; width: number; lift?: number; alpha?: number }) {
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1;
  for (let s = 0; s < o.strands; s++) {
    const t = frame / 9 + s * 1.7; const len = o.len * (1 - s * .12); const oy = s * 4 - (o.strands - 1) * 2;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      pts.push([x - facing * u * len, y + oy + u * (o.lift ?? 6) + Math.sin(t - u * 4) * u * 6]);
    }
    ctx.fillStyle = s === 0 ? o.color : o.edge;
    ctx.beginPath();
    pts.forEach(([px, py], i) => { const wd = o.width * (1 - i / 9); if (i === 0) ctx.moveTo(px, py - wd); else ctx.lineTo(px, py - wd); });
    for (let i = pts.length - 1; i >= 0; i--) { const [px, py] = pts[i]!; const wd = o.width * (1 - i / 9); ctx.lineTo(px, py + wd); }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Full attack art
export interface AttackInk { ink: string; body: string; shade: string; edge: string; glow: string; core: string }
type Point = readonly [number, number];

function line(set: Set, x0: number, y0: number, x1: number, y1: number, color: string) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, color);
}
function polygon(set: Set, points: readonly Point[], color: string) {
  const ys = points.map(p => p[1]); const min = Math.floor(Math.min(...ys)), max = Math.ceil(Math.max(...ys));
  for (let y = min; y <= max; y++) for (let x = -4; x < 100; x++) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i]!, b = points[j]!;
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    if (inside) set(x, y, color);
  }
}
const inkKey = (c: AttackInk) => `${c.ink}:${c.body}:${c.shade}:${c.edge}:${c.glow}:${c.core}`;

/** An authored summoning seal: thorned diamond, split eye, teeth and rotating outer runes. */
export function summonRuneSprite(frame: number, color: string, core: string, ink: string): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`seal:${f}:${color}:${core}:${ink}`, 19, 19, ink, set => {
    polygon(set, [[9, 1], [17, 9], [9, 17], [1, 9]], color);
    polygon(set, [[9, 4], [14, 9], [9, 14], [4, 9]], ink);
    polygon(set, [[9, 6], [12, 9], [9, 12], [6, 9]], core);
    set(9, 9, ink);
    for (let i = 0; i < 8; i++) {
      const a = (i + f * .18) * Math.PI / 4; const x = 9 + Math.cos(a) * 8, y = 9 + Math.sin(a) * 8;
      line(set, x, y, 9 + Math.cos(a + .18) * 6, 9 + Math.sin(a + .18) * 6, i % 2 ? core : color);
    }
    line(set, 3, 3, 1, 0, color); line(set, 15, 3, 17, 0, color);
    line(set, 3, 15, 1, 18, color); line(set, 15, 15, 17, 18, color);
  });
}

/** Ground seal with a flattened perspective and sparks rising through the exact warning lane. */
export function drawGroundRune(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, color: string, core: string, ink: string, alpha = 1) {
  const img = summonRuneSprite(frame, color, core, ink);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(Math.round(x), Math.round(y)); ctx.scale(1, .32);
  ctx.drawImage(img, -img.width / 2 - 1, -img.height / 2 - 1); ctx.restore();
  ctx.save(); ctx.globalAlpha *= alpha * .55; ctx.fillStyle = core;
  for (let i = 0; i < 4; i++) {
    const yy = (frame * .7 + i * 13) % 45; const xx = x + Math.sin(frame / 8 + i * 2) * 5, sy = y - 4 - yy;
    ctx.beginPath(); ctx.moveTo(xx, sy - 2); ctx.lineTo(xx + 1.5, sy); ctx.lineTo(xx, sy + 2); ctx.lineTo(xx - 1.5, sy); ctx.fill();
  }
  ctx.restore();
}

/** A serrated obsidian spire with ribs, side thorns and a living red rune. Height follows collision exactly. */
export function thornPillarSprite(frame: number, height: number, c: AttackInk): HTMLCanvasElement {
  const h = Math.max(6, Math.round(height)), f = frame % 6;
  return sprite(`spire:${h}:${f}:${inkKey(c)}`, 20, h, c.ink, set => {
    for (let y = 0; y < h; y++) {
      const u = y / Math.max(1, h - 1); const half = Math.min(7, 2 + Math.floor(u * 6));
      for (let x = 10 - half; x <= 10 + half; x++) {
        const edge = x <= 10 - half + 1 || x >= 10 + half - 1;
        set(x, y, edge ? c.edge : (x + y) % 6 === 0 ? c.shade : c.body);
      }
      if (y > 5 && y % 12 === (f % 3)) {
        const dir = (Math.floor(y / 12) & 1) ? 1 : -1;
        polygon(set, [[10 + dir * (half - 1), y - 3], [10 + dir * 10, y - 6], [10 + dir * (half + 1), y + 2]], c.shade);
        line(set, 10 + dir * half, y - 2, 10 + dir * 8, y - 5, c.edge);
      }
    }
    polygon(set, [[10, 0], [13, 6], [10, 5], [7, 6]], c.glow);
    if (h > 17) {
      const ry = Math.min(h - 6, 10);
      polygon(set, [[10, ry - 4], [14, ry], [10, ry + 4], [6, ry]], c.shade);
      polygon(set, [[10, ry - 2], [12, ry], [10, ry + 2], [8, ry]], f % 2 ? c.core : c.glow);
      set(10, ry, c.ink);
    }
    for (let y = 16; y < h - 2; y += 13) { line(set, 7, y, 13, y + 3, c.edge); set(10, y + 1, c.core); }
  });
}

/** Three broad, ragged claw ribbons filling the real slash box; warning mode only etches their paths. */
export function drawShadowSlash(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, facing: number, frame: number, c: AttackInk, warning = false) {
  ctx.save(); ctx.translate(box.x + (facing < 0 ? box.w : 0), box.y); ctx.scale(facing, 1);
  const w = box.w, h = box.h; const pulse = warning ? .35 + (Math.floor(frame / 4) % 2) * .25 : .92;
  ctx.globalAlpha *= pulse; ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const y = 4 + i * (h - 8) / 2;
    ctx.beginPath(); ctx.moveTo(1, y - 5); ctx.quadraticCurveTo(w * .48, y - 10 - i * 2, w - 1, y + 3); ctx.quadraticCurveTo(w * .48, y + 1, 4, y + 4);
    if (warning) { ctx.strokeStyle = i === 1 ? c.core : c.edge; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.stroke(); }
    else {
      ctx.fillStyle = i === 1 ? c.glow : c.body; ctx.fill();
      ctx.strokeStyle = c.core; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, y); ctx.quadraticCurveTo(w * .55, y - 6, w - 3, y + 2); ctx.stroke();
    }
  }
  ctx.setLineDash([]); ctx.restore();
}

/** Interlocked, alternating metal links ending in a hooked executioner's blade. */
export function drawChainAttack(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, dir: number, frame: number, c: AttackInk) {
  ctx.save(); ctx.lineWidth = 2;
  for (let x = 2, link = 0; x < box.w - 4; x += 5, link++) {
    const cx = box.x + x, cy = box.y + box.h / 2 + Math.sin(frame / 5 + x * .4) * .6;
    ctx.strokeStyle = c.ink; ctx.beginPath(); ctx.ellipse(cx, cy, 3.3, link % 2 ? 2.2 : 1.4, link % 2 ? .25 : -.25, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = link % 2 ? c.body : c.edge; ctx.lineWidth = 1; ctx.stroke(); ctx.lineWidth = 2;
  }
  const hx = dir > 0 ? box.x + box.w - 2 : box.x + 2;
  ctx.translate(hx, box.y + box.h / 2); ctx.scale(dir, 1);
  ctx.fillStyle = c.ink; ctx.beginPath(); ctx.moveTo(-5, -5); ctx.quadraticCurveTo(8, -9, 7, 1); ctx.quadraticCurveTo(6, 8, -1, 8); ctx.lineTo(2, 4); ctx.quadraticCurveTo(5, 2, 2, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.glow; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.quadraticCurveTo(5, -5, 4, 1); ctx.quadraticCurveTo(3, 4, 0, 5); ctx.lineTo(1, 2); ctx.quadraticCurveTo(3, 0, 0, -1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.core; ctx.beginPath(); ctx.arc(-1, -1, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** Ornate falling cage: arched roof, hook, individual bars, rivets, a lock and bottom spikes. */
export function cageSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 4;
  return sprite(`cage:${f}:${inkKey(c)}`, 20, 38, c.ink, set => {
    // Suspension hook and chain.
    line(set, 10, 0, 10, 4, c.edge); line(set, 8, 1, 12, 1, c.body); line(set, 8, 1, 8, 3, c.body);
    for (let x = 3; x <= 16; x++) {
      const y = Math.round(11 - Math.sqrt(Math.max(0, 49 - (x - 10) * (x - 10))) * .65);
      line(set, x, y, x, 32, x % 4 === 0 ? c.edge : c.body);
    }
    for (let y = 10; y <= 15; y++) { set(3, y, c.edge); set(16, y, c.edge); }
    line(set, 3, 14, 16, 14, c.shade); line(set, 3, 31, 16, 31, c.edge); line(set, 4, 34, 15, 34, c.shade);
    for (const x of [4, 8, 12, 16]) polygon(set, [[x - 1, 34], [x + 1, 34], [x, 37]], c.edge);
    // A heart-shaped padlock with a bright keyhole.
    polygon(set, [[8, 20], [10, 18], [12, 20], [12, 25], [8, 25]], f % 2 ? c.glow : c.edge);
    set(10, 21, c.ink); set(10, 22, c.ink); set(10, 23, c.core);
    for (const x of [3, 16]) for (const y of [14, 31]) set(x, y, c.core);
  });
}

/** Horned ghost-fire left by the shadow dash. Faces right; rotate along the recorded path. */
export function dashFlameSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`dashflame:${f}:${inkKey(c)}`, 16, 16, c.ink, set => {
    const lick = f % 3;
    polygon(set, [[1, 12], [4, 7], [3, 3 - lick], [7, 6], [9, 1 + lick], [11, 6], [15, 5], [13, 10], [10, 14], [5, 14]], c.body);
    polygon(set, [[5, 12], [7, 7], [9, 4], [11, 8], [12, 11], [9, 13]], c.glow);
    polygon(set, [[7, 12], [9, 8], [11, 12]], c.core);
    set(11, 7, c.core); set(12, 7, c.ink);
    line(set, 1, 11, 0, 8 - lick, c.edge); line(set, 3, 13, 0, 14, c.shade);
  });
}

/** A rising fire elemental rather than a rectangle: three tongues, a bright core and a screaming face. */
export function geyserSprite(frame: number, height: number, c: AttackInk): HTMLCanvasElement {
  const h = Math.max(8, Math.round(height)), f = frame % 6;
  return sprite(`geyser:${h}:${f}:${inkKey(c)}`, 18, h, c.ink, set => {
    for (let y = 0; y < h; y++) {
      const fromBase = h - 1 - y; const taper = Math.max(1, Math.round(7 * (fromBase + 8) / (h + 8)));
      const sway = Math.round(Math.sin(y * .25 + f) * Math.min(2, y / 12));
      for (let x = 9 - taper + sway; x <= 9 + taper + sway; x++) {
        const d = Math.abs(x - 9 - sway); set(x, y, d <= 1 ? c.core : d <= Math.max(2, taper - 3) ? c.glow : c.body);
      }
    }
    for (let i = 0; i < 3; i++) {
      const bx = 4 + i * 5, tip = (i * 7 + f * 2) % 13;
      polygon(set, [[bx - 3, h * .45], [bx + Math.sin(f + i) * 3, tip], [bx + 3, h * .45]], i === 1 ? c.glow : c.body);
    }
    if (h > 25) {
      const fy = Math.min(h - 9, 17 + (f % 3));
      set(6, fy, c.ink); set(7, fy, c.ink); set(11, fy, c.ink); set(12, fy, c.ink);
      polygon(set, [[7, fy + 3], [9, fy + 6], [11, fy + 3]], c.ink); line(set, 8, fy + 4, 10, fy + 4, c.core);
    }
  });
}

/** Jagged molten rock with a cracked crust, embedded embers and a separate animated flame tail. */
export function meteorSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`meteor:${f}:${inkKey(c)}`, 24, 24, c.ink, set => {
    polygon(set, [[12, 1], [18, 4], [22, 10], [20, 18], [14, 22], [6, 21], [2, 15], [3, 7], [8, 3]], c.shade);
    polygon(set, [[12, 4], [18, 7], [19, 14], [15, 19], [8, 18], [5, 13], [6, 7]], c.body);
    line(set, 12, 3, 11, 9, c.glow); line(set, 11, 9, 15, 13, c.glow); line(set, 15, 13, 13, 20, c.core);
    line(set, 11, 9, 7, 12, c.core); line(set, 7, 12, 5, 17, c.glow); line(set, 18, 7, 15, 13, c.glow);
    for (const [x, y] of [[8, 6], [17, 16], [8, 17]] as const) set(x + (f % 2), y, c.core);
  });
}

/** Meteor impact crown: asymmetric rock shards and fire tongues, not a semicircle. */
export function meteorBlastSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 4;
  return sprite(`impact:${f}:${inkKey(c)}`, 38, 26, c.ink, set => {
    polygon(set, [[1, 24], [5, 14], [8, 20], [11, 5 + f], [15, 17], [19, 1], [23, 17], [28, 7 - f], [30, 20], [36, 14], [37, 25]], c.body);
    polygon(set, [[7, 24], [12, 15], [16, 21], [20, 8], [24, 22], [29, 16], [32, 25]], c.glow);
    polygon(set, [[14, 25], [19, 16], [23, 25]], c.core);
    for (const [x, y] of [[3, 8], [33, 5], [27, 1]] as const) polygon(set, [[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]], c.shade);
  });
}

/** The vertical void beam has torn edges, a black heart, moving runes and trapped screaming faces. */
export function voidBeamSprite(frame: number, height: number, c: AttackInk): HTMLCanvasElement {
  const h = Math.max(16, Math.round(height)), f = frame % 6;
  return sprite(`beam:${h}:${f}:${inkKey(c)}`, 24, h, c.ink, set => {
    for (let y = 0; y < h; y++) {
      const wave = Math.round(Math.sin(y * .17 + f) * 1.5); const half = 8 + ((y + f * 3) % 17 < 3 ? 2 : 0);
      for (let x = 12 - half + wave; x <= 12 + half + wave; x++) {
        const d = Math.abs(x - 12 - wave);
        set(x, y, d >= half - 1 ? c.edge : d >= half - 3 ? c.glow : d <= 3 ? c.ink : c.body);
      }
      if ((y + f * 5) % 29 < 8) { set(6 + wave, y, c.core); set(18 + wave, y, c.core); }
    }
    for (let y = 22; y < h - 8; y += 43) {
      const xx = 12 + Math.round(Math.sin(y * .17 + f) * 1.5);
      polygon(set, [[xx - 4, y], [xx, y - 4], [xx + 4, y], [xx, y + 5]], c.shade);
      set(xx - 2, y, c.core); set(xx + 2, y, c.core); line(set, xx - 1, y + 3, xx + 1, y + 3, c.glow);
    }
  });
}

/** Mirror guard assembled from orbiting mirrored blades and an inner broken halo. */
export function mirrorShieldSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`mirror:${f}:${inkKey(c)}`, 58, 58, c.ink, set => {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + f * .035; const x = 29 + Math.cos(a) * 23, y = 29 + Math.sin(a) * 23;
      const tx = Math.cos(a), ty = Math.sin(a), nx = -ty, ny = tx;
      polygon(set, [[x + tx * 6, y + ty * 6], [x + nx * 3, y + ny * 3], [x - tx * 6, y - ty * 6], [x - nx * 3, y - ny * 3]], i % 2 ? c.body : c.edge);
      line(set, x - tx * 3, y - ty * 3, x + tx * 3, y + ty * 3, c.core);
      const aa = a + .32; line(set, 29 + Math.cos(a) * 17, 29 + Math.sin(a) * 17, 29 + Math.cos(aa) * 17, 29 + Math.sin(aa) * 17, c.glow);
    }
    polygon(set, [[29, 17], [40, 29], [29, 41], [18, 29]], c.glow);
    polygon(set, [[29, 21], [36, 29], [29, 37], [22, 29]], c.ink);
    line(set, 24, 25, 34, 34, c.edge); line(set, 34, 24, 25, 35, c.edge);
  });
}

/** Faceted Black Sun crystal, with internal rune, orbiting splinters and a cyan shootable core. */
export function sunCrystalSprite(frame: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 6;
  return sprite(`sun-crystal:${f}:${inkKey(c)}`, 20, 26, c.ink, set => {
    polygon(set, [[10, 1], [17, 10], [13, 23], [7, 23], [3, 10]], c.shade);
    polygon(set, [[10, 3], [14, 10], [11, 21], [7, 18], [6, 10]], c.body);
    polygon(set, [[10, 3], [10, 18], [6, 10]], c.edge);
    line(set, 10, 3, 14, 10, c.core); line(set, 14, 10, 11, 21, c.glow);
    polygon(set, [[8, 10], [12, 10], [10, 15]], c.core);
    const ox = Math.round(Math.cos(f * Math.PI / 3) * 9), oy = Math.round(Math.sin(f * Math.PI / 3) * 4);
    polygon(set, [[10 + ox, 12 + oy - 2], [11 + ox, 12 + oy], [10 + ox, 12 + oy + 2], [9 + ox, 12 + oy]], c.glow);
  });
}

/** A total eclipse with a serrated animated corona, orbiting seals and glowing cracks across the black disc. */
export function blackSunSprite(frame: number, radius: number, c: AttackInk): HTMLCanvasElement {
  const f = frame % 6, r = Math.max(6, Math.round(radius));
  return sprite(`black-sun:${r}:${f}:${inkKey(c)}`, 96, 96, c.ink, set => {
    const cx = 48, cy = 48;
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12; const len = r + 5 + ((i * 7 + f * 3) % 9);
      const bx = cx + Math.cos(a) * (r - 1), by = cy + Math.sin(a) * (r - 1);
      const tx = cx + Math.cos(a + .07) * len, ty = cy + Math.sin(a + .07) * len;
      line(set, bx, by, tx, ty, i % 3 ? c.body : c.glow);
      if (i % 2 === 0) line(set, bx + Math.sin(a) * 2, by - Math.cos(a) * 2, tx, ty, c.edge);
    }
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.sqrt(x * x + y * y); if (d > r) continue;
      set(cx + x, cy + y, d > r - 2 ? c.edge : d > r - 4 ? c.body : c.ink);
    }
    line(set, cx - r * .6, cy - r * .4, cx - 2, cy - 1, c.glow);
    line(set, cx - 2, cy - 1, cx + r * .45, cy + r * .55, c.body);
    line(set, cx - 2, cy - 1, cx + r * .55, cy - r * .35, c.glow);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 - f * .08; const x = cx + Math.cos(a) * (r + 10), y = cy + Math.sin(a) * (r + 10);
      polygon(set, [[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]], i % 2 ? c.core : c.edge);
    }
  });
}

const echoCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function echoImage(original: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const prior = echoCache.get(original); if (prior) return prior;
  const c = document.createElement("canvas"); c.width = original.width; c.height = original.height;
  const x = c.getContext("2d");
  if (x) {
    x.drawImage(original, 0, 0); x.globalCompositeOperation = "source-atop"; x.globalAlpha = .82; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  }
  echoCache.set(original, c); return c;
}

/** The player's actual silhouette, with torn shadow trails and bright eyes, replaces the old block clone. */
export function drawEchoClone(ctx: CanvasRenderingContext2D, original: HTMLCanvasElement | null, x: number, y: number, frame: number, c: AttackInk, fade: number, alpha: number) {
  ctx.save(); ctx.globalAlpha *= alpha; const baseAlpha = ctx.globalAlpha;
  if (fade < 1) {
    ctx.strokeStyle = c.edge; ctx.setLineDash([2, 2]); ctx.globalAlpha *= .35 + fade * .55;
    ctx.beginPath(); ctx.moveTo(x + 5, y - 3); ctx.lineTo(x + 11, y + 3); ctx.lineTo(x + 10, y + 17); ctx.lineTo(x + 5, y + 21); ctx.lineTo(x, y + 17); ctx.lineTo(x - 1, y + 3); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  }
  if (original) ctx.drawImage(echoImage(original, c.body), Math.round(x - 1), Math.round(y - 2));
  else blit(ctx, spiritSprite(frame, c.body, c.edge, c.core, c.ink), x + 5, y + 10, 0, false, .9);
  ctx.fillStyle = c.core; ctx.globalAlpha *= .8;
  for (const ex of [x + 3, x + 7]) { ctx.beginPath(); ctx.moveTo(ex, y + 3); ctx.lineTo(ex + 1.5, y + 4); ctx.lineTo(ex, y + 5); ctx.fill(); }
  if (fade >= 1) for (let i = 0; i < 3; i++) {
    const yy = y + 17 + i * 3, drift = Math.sin(frame / 5 + i) * 2;
    ctx.strokeStyle = i % 2 ? c.edge : c.body; ctx.globalAlpha = baseAlpha * (.6 - i * .15);
    ctx.beginPath(); ctx.moveTo(x + 2 + i * 3, yy); ctx.quadraticCurveTo(x + drift, yy + 4, x + 4 + drift, yy + 7); ctx.stroke();
  }
  ctx.restore();
}
