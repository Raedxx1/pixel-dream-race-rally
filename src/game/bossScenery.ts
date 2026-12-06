// Browser-only palace scenery. Cached architecture and cosmetic motion never enter replays.
import type { BossArena, BossState } from './boss';

const ROLES = ['night', 'sky', 'distant', 'wall', 'mortar', 'edge', 'jade', 'light', 'fabric', 'trim', 'smoke'] as const;
type Palette = Record<typeof ROLES[number], string>;
let palette: Palette | undefined;
let architecture: HTMLCanvasElement | undefined;
function colors(): Palette {
  if (palette) return palette;
  const css = getComputedStyle(document.documentElement);
  palette = Object.fromEntries(ROLES.map(role => [role, css.getPropertyValue(`--palace-${role}`).trim()])) as Palette;
  return palette;
}

function arch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w * .65);
  ctx.bezierCurveTo(x, y + w * .3, x + w * .28, y + w * .13, x + w / 2, y);
  ctx.bezierCurveTo(x + w * .72, y + w * .13, x + w, y + w * .3, x + w, y + w * .65);
  ctx.lineTo(x + w, y + h); ctx.closePath();
}

function palace() {
  if (architecture) return architecture;
  const c = colors();
  const canvas = document.createElement('canvas'); canvas.width = 448; canvas.height = 800;
  const ctx = canvas.getContext('2d'); if (!ctx) return canvas;
  ctx.fillStyle = c.wall; ctx.fillRect(0, 0, 448, 800);
  // Masonry, alternating joints, chipped edges and decorative friezes.
  for (let y = 0; y < 800; y += 16) {
    ctx.fillStyle = c.mortar; ctx.fillRect(0, y, 448, 1);
    for (let x = -(y % 32 ? 16 : 0); x < 448; x += 32) {
      ctx.fillRect(x, y, 1, 16);
      if ((x + y) % 48 === 0) { ctx.fillStyle = c.edge; ctx.globalAlpha = .25; ctx.fillRect(x + 3, y + 3, 7, 1); ctx.globalAlpha = 1; ctx.fillStyle = c.mortar; }
    }
  }
  for (const y of [80, 240, 432, 580, 764]) {
    ctx.fillStyle = c.mortar; ctx.fillRect(0, y, 448, 9);
    ctx.fillStyle = c.trim; ctx.globalAlpha = .5;
    for (let x = 7; x < 448; x += 16) { ctx.fillRect(x, y + 3, 5, 1); ctx.fillRect(x + 2, y + 1, 1, 5); }
    ctx.globalAlpha = 1;
  }
  // Central open vaulted window, with a distant moonlit city behind carved lattice.
  ctx.fillStyle = c.mortar; arch(ctx, 123, 505, 202, 270); ctx.fill();
  ctx.fillStyle = c.trim; arch(ctx, 129, 511, 190, 259); ctx.fill();
  ctx.fillStyle = c.night; arch(ctx, 135, 518, 178, 252); ctx.fill();
  ctx.save(); arch(ctx, 138, 522, 172, 248); ctx.clip();
  ctx.fillStyle = c.sky; ctx.fillRect(138, 522, 172, 248);
  ctx.fillStyle = c.light; ctx.beginPath(); ctx.arc(251, 587, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.sky; ctx.beginPath(); ctx.arc(258, 582, 17, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 38; i++) { ctx.fillStyle = c.light; ctx.globalAlpha = .2 + i % 4 * .15; ctx.fillRect(142 + i * 37 % 165, 532 + i * 29 % 126, 1, 1); }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 14; i++) {
    const x = 132 + i * 15, y = 700 + i * 17 % 35;
    ctx.fillStyle = c.distant; ctx.fillRect(x, y, 20, 90);
    ctx.beginPath(); ctx.arc(x + 10, y, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(x + 8, y - 19, 3, 12);
    ctx.fillStyle = c.trim; ctx.globalAlpha = .45; ctx.fillRect(x + 5, y + 14, 2, 4); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = c.jade; ctx.lineWidth = 1; ctx.globalAlpha = .4;
  for (let x = 130; x < 320; x += 24) { ctx.beginPath(); ctx.moveTo(x, 575); ctx.lineTo(x + 90, 770); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, 770); ctx.lineTo(x + 90, 575); ctx.stroke(); }
  ctx.restore();
  // Recessed side niches and upper galleries fill even a tall phone viewport.
  for (const y of [110, 290, 465, 640]) for (const x of [29, 352]) {
    ctx.fillStyle = c.mortar; arch(ctx, x, y, 68, 120); ctx.fill();
    ctx.strokeStyle = c.edge; ctx.lineWidth = 2; arch(ctx, x + 3, y + 4, 62, 116); ctx.stroke();
    ctx.fillStyle = c.jade; ctx.globalAlpha = .35;
    for (let k = 0; k < 4; k++) ctx.fillRect(x + 12 + k * 12, y + 47, 3, 62);
    ctx.globalAlpha = 1;
  }
  for (const x of [8, 108, 330, 424]) {
    ctx.fillStyle = c.mortar; ctx.fillRect(x, 0, 16, 800);
    ctx.fillStyle = c.edge; ctx.fillRect(x + 3, 0, 3, 800);
    ctx.fillStyle = c.wall; ctx.fillRect(x + 8, 0, 6, 800);
    for (let y = 12; y < 800; y += 96) {
      ctx.fillStyle = c.edge; ctx.fillRect(x - 3, y, 22, 5);
      ctx.fillStyle = c.trim; ctx.fillRect(x - 4, y + 5, 24, 2);
    }
  }
  // Stepped throne, carved back and geometric carpet (all behind the fighting lane).
  ctx.fillStyle = c.mortar; ctx.fillRect(162, 756, 124, 22); ctx.fillRect(148, 778, 152, 6);
  ctx.fillStyle = c.edge; ctx.fillRect(151, 778, 146, 1); ctx.fillRect(165, 756, 118, 1);
  ctx.fillStyle = c.trim; arch(ctx, 200, 687, 48, 70); ctx.fill();
  ctx.fillStyle = c.fabric; arch(ctx, 204, 692, 40, 64); ctx.fill();
  ctx.fillStyle = c.trim; ctx.fillRect(193, 744, 62, 4); ctx.fillRect(195, 744, 4, 15); ctx.fillRect(249, 744, 4, 15);
  ctx.fillStyle = c.fabric; ctx.fillRect(114, 785, 220, 15);
  ctx.fillStyle = c.trim; ctx.fillRect(114, 786, 220, 1);
  for (let x = 120; x < 330; x += 14) { ctx.fillRect(x, 791, 4, 1); ctx.fillRect(x + 1, 790, 2, 3); }
  architecture = canvas; return canvas;
}

export function drawBossScenery(ctx: CanvasRenderingContext2D, arena: BossArena, b: BossState, frame: number, reduced = false) {
  const c = colors(), t = reduced ? 0 : frame;
  const width = arena.right - arena.left, scale = width / 448;
  ctx.save(); ctx.translate(arena.left, arena.floor - 800 * scale); ctx.scale(scale, scale);
  ctx.drawImage(palace(), 0, 0);
  // Solid stone foundation: distinct from the other worlds' repeating platform tiles.
  ctx.fillStyle = c.mortar; ctx.fillRect(0, 800, 448, 300);
  ctx.fillStyle = c.edge; ctx.fillRect(0, 800, 448, 3);
  ctx.fillStyle = c.trim; ctx.globalAlpha = .45; ctx.fillRect(0, 804, 448, 1); ctx.globalAlpha = 1;
  for (let y = 816; y < 1100; y += 28) {
    ctx.fillStyle = c.wall; ctx.fillRect(0, y, 448, 25);
    for (let x = y % 56 ? -28 : 0; x < 448; x += 56) {
      ctx.fillStyle = c.mortar; ctx.fillRect(x, y, 2, 26);
      ctx.fillStyle = c.edge; ctx.globalAlpha = .18; ctx.fillRect(x + 5, y + 3, 40, 1); ctx.globalAlpha = 1;
    }
  }
  for (const x of [24, 112, 224, 336, 424]) {
    ctx.strokeStyle = c.edge; ctx.lineWidth = 1; ctx.globalAlpha = .4;
    ctx.beginPath(); ctx.moveTo(x, 823); ctx.lineTo(x + 10, 838); ctx.lineTo(x, 853); ctx.lineTo(x - 10, 838); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = c.jade; ctx.fillRect(x - 1, 836, 2, 4); ctx.globalAlpha = 1;
  }
  // Billowing fabric made of pixel strips: shemagh weave stays attached to each strip.
  for (const x of [63, 385]) {
    ctx.fillStyle = c.trim; ctx.fillRect(x - 21, 536, 42, 3);
    for (let row = 0; row < 98; row++) {
      const sway = Math.round(Math.sin(t / 38 + row / 19 + x) * row / 35);
      const taper = row > 84 ? Math.floor((row - 84) / 2) : 0;
      ctx.fillStyle = row % 7 < 2 ? c.fabric : c.mortar;
      ctx.fillRect(x - 18 + sway + taper, 540 + row, 36 - taper * 2, 1);
      if (row % 8 < 3) { ctx.fillStyle = c.light; ctx.globalAlpha = .42; for (let k = 0; k < 4; k++) ctx.fillRect(x - 14 + sway + k * 8 + Math.floor(row / 8) % 2 * 2, 540 + row, 3, 1); ctx.globalAlpha = 1; }
      ctx.fillStyle = c.trim; ctx.fillRect(x - 18 + sway + taper, 540 + row, 1, 1); ctx.fillRect(x + 17 + sway - taper, 540 + row, 1, 1);
    }
  }
  // Hanging lanterns and moving light shafts, deliberately faint behind combat.
  for (const [i, x] of [52, 152, 296, 396].entries()) {
    const y = i % 2 ? 511 : 680, sway = Math.sin(t / 65 + i) * 2;
    ctx.strokeStyle = c.edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 40); ctx.lineTo(x + sway, y); ctx.stroke();
    ctx.fillStyle = c.trim; ctx.fillRect(Math.round(x - 5 + sway), y, 10, 3); ctx.fillRect(Math.round(x - 4 + sway), y + 13, 8, 2);
    ctx.fillStyle = c.light; ctx.globalAlpha = .65 + Math.sin(t / 13 + i) * .12; ctx.fillRect(Math.round(x - 3 + sway), y + 3, 6, 10);
    ctx.globalAlpha = .055; ctx.beginPath(); ctx.moveTo(x + sway, y + 9); ctx.lineTo(x + 35, 796); ctx.lineTo(x - 35, 796); ctx.fill(); ctx.globalAlpha = 1;
  }
  // Incense braziers: layered flames, rising smoke and tiny drifting cinders.
  for (const x of [34, 414]) {
    ctx.fillStyle = c.edge; ctx.fillRect(x - 6, 772, 12, 28);
    ctx.fillStyle = c.trim; ctx.fillRect(x - 9, 768, 18, 5); ctx.fillRect(x - 8, 795, 16, 4);
    for (let k = 0; k < 5; k++) {
      const h = 7 + Math.round(Math.sin(t / 5 + k * 2 + x) * 3);
      ctx.fillStyle = k % 2 ? c.light : c.jade; ctx.fillRect(x - 5 + k * 2, 768 - h, 2, h);
    }
    ctx.strokeStyle = c.smoke; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = .11 - k * .025; ctx.beginPath(); ctx.moveTo(x, 755);
      ctx.bezierCurveTo(x + Math.sin(t / 40 + k) * 12, 726, x - 14, 713 - k * 12, x + Math.sin(t / 50 + k) * 18, 684 - k * 16); ctx.stroke();
    }
    for (let k = 0; k < 7; k++) {
      const life = (t * .5 + k * 19) % 93;
      ctx.globalAlpha = (1 - life / 93) * .55; ctx.fillStyle = c.trim;
      ctx.fillRect(Math.round(x + Math.sin(k + t / 40) * life / 7), Math.round(762 - life), 1, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Suspended dust in the upper hall; no particles obscure the ground attack lane.
  for (let i = 0; i < 32; i++) {
    const x = 28 + (i * 79 + t * .05) % 392, y = 70 + (i * 47 + t * .13) % 650;
    ctx.fillStyle = c.light; ctx.globalAlpha = .08 + Math.sin(t / 35 + i) ** 2 * .16; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 1;
  if (b.hp <= 6 && b.phase !== 'defeated') {
    ctx.fillStyle = c.fabric; ctx.globalAlpha = .035 + Math.sin(t / 24) ** 2 * .025; ctx.fillRect(0, 520, 448, 280);
  }
  ctx.restore();
}