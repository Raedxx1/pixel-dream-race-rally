// Browser-only cosmetic painters; attack clocks, range and collisions belong to sim.
import { C, SUB, type SimState } from './sim';
import { type SkinId } from './skins';
import { cardStats } from './cards';

const palettes = new Map<SkinId, { accent: string; core: string; shade: string }>();
function colors(id: SkinId) {
  const cached = palettes.get(id);
  if (cached) return cached;
  const css = getComputedStyle(document.documentElement);
  const palette = { accent: css.getPropertyValue(`--combat-${id}`).trim(), core: css.getPropertyValue('--stage-core').trim(), shade: css.getPropertyValue('--stage-outline').trim() };
  palettes.set(id, palette);
  return palette;
}

/** Each character has a signature silhouette, not just a recolored projectile. */
function signature(ctx: CanvasRenderingContext2D, id: SkinId, size: number, phase: number) {
  ctx.beginPath();
  if (id === 'dream') {
    ctx.moveTo(size, 0); ctx.lineTo(-size, -size / 2); ctx.lineTo(-size / 2, 0); ctx.lineTo(-size, size / 2); ctx.closePath();
  } else if (id === 'batoot') {
    ctx.ellipse(0, 0, size, size / 3, -.3, 0, Math.PI * 2);
  } else if (id === 'dreambot') {
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size); } ctx.closePath();
  } else if (id === 'shawarma') {
    ctx.ellipse(0, 0, size, size / 2, phase * .2, 0, Math.PI * 2);
  } else if (id === 'mohammed') {
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; const r = i % 2 ? size * .4 : size; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath();
  } else if (id === 'mizix') {
    for (let i = -1; i <= 1; i++) { ctx.moveTo(-size, i * size / 2 + size / 4); ctx.lineTo(size, i * size / 2 - size / 4); }
  } else {
    ctx.moveTo(-size, -size / 3); ctx.lineTo(0, -size / 3); ctx.lineTo(-size / 3, size / 3); ctx.lineTo(size, 0); ctx.lineTo(size / 4, size / 6);
  }
  if (id === 'mizix' || id === 'kemo' || id === 'shawarma') ctx.stroke(); else ctx.fill();
}

export function drawPlayerCombat(ctx: CanvasRenderingContext2D, s: SimState, reduced: boolean, id: SkinId = 'dream') {
  if (s.deadTimer > 0) return;
  const c = colors(id), p = s.player;
  const phase = reduced ? 0 : s.frame % 8;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const shot of s.playerShots) {
    ctx.save();
    ctx.translate(Math.round(shot.x / SUB), Math.round(shot.y / SUB));
    ctx.rotate(Math.atan2(shot.vy, shot.vx));
    ctx.strokeStyle = c.accent; ctx.fillStyle = c.accent; ctx.lineWidth = 2;
    if (shot.charged) {
      // Close-range shock crescent: broad, brief and visibly different from the bolt.
      const fade = Math.min(1, shot.life / 4);
      ctx.globalAlpha = fade * .18;
      ctx.beginPath(); ctx.ellipse(-8, 0, 18, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = fade;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = fade * (1 - i * .25); ctx.lineWidth = 3 - i;
        ctx.beginPath(); ctx.arc(-18 - i * 6, 0, 24, -.7, .7); ctx.stroke();
      }
      ctx.translate(0, 0); signature(ctx, id, 9, phase);
      ctx.strokeStyle = c.core; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(-18, 0, 20, -.6, .6); ctx.stroke();
    } else {
      for (let i = 3; i > 0; i--) {
        ctx.globalAlpha = .12 * (4 - i); ctx.save(); ctx.translate(-i * 7, 0); signature(ctx, id, 5 - i / 2, phase); ctx.restore();
      }
      ctx.globalAlpha = 1; signature(ctx, id, 6, phase);
      ctx.fillStyle = c.core; ctx.fillRect(-1, -1, 3, 2);
    }
    ctx.restore();
  }
  const x = Math.round(p.x / SUB + 5), y = Math.round(p.y / SUB + 9);
  if (p.attackTimer > 0 || p.rangedTimer > 0 || p.recoil > 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(p.attackDirY, p.attackDirX));
    ctx.strokeStyle = c.accent; ctx.fillStyle = c.accent;
    if (p.attackTimer > 0) {
      const stats = cardStats(s.loadout);
      const progress = Math.min(1, p.attackTimer / 8);
      const radius = Math.round(12 + (stats.reachPx - 12) * progress);
      ctx.globalAlpha = Math.min(1, (C.attackFrames - p.attackTimer) / 3);
      ctx.lineWidth = 3 + Math.floor((stats.halfWidthPx - 10) / 3); ctx.beginPath(); ctx.arc(0, 0, radius, -.48, .48); ctx.stroke();
      ctx.save(); ctx.translate(radius - 3, 0); signature(ctx, id, 6, p.attackTimer); ctx.restore();
      ctx.strokeStyle = c.core; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, radius - 4, -.38, .38); ctx.stroke();
    }
    if (p.rangedTimer > 7) {
      ctx.globalAlpha = (p.rangedTimer - 7) / 5; ctx.lineWidth = 2;
      ctx.translate(13, 0); signature(ctx, id, 9 - (12 - p.rangedTimer), phase);
    }
    if (p.recoil > 0) {
      ctx.globalAlpha = p.recoil / 16 * .6; ctx.lineWidth = 2;
      const r = 10 + (16 - p.recoil) * 2;
      ctx.beginPath(); ctx.arc(0, 0, r, -.9, .9); ctx.stroke();
    }
    ctx.restore();
  }
  if (p.charge > 4) {
    const ratio = p.charge / C.chargeFrames;
    ctx.strokeStyle = c.accent; ctx.fillStyle = c.accent; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + (reduced ? 0 : s.frame / 10);
      const radius = 25 - ratio * 13;
      ctx.save(); ctx.translate(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius));
      signature(ctx, id, 1 + ratio * 2, phase); ctx.restore();
    }
    ctx.save(); ctx.translate(x + p.attackDirX * 13, y + p.attackDirY * 13);
    ctx.globalAlpha = .2 + ratio * .6; signature(ctx, id, 3 + ratio * 4, phase); ctx.restore();
  }
  ctx.restore();
}

export function drawFinisherMeter(ctx: CanvasRenderingContext2D, s: SimState, width: number) {
  if (s.deadTimer > 0) return;
  const c = colors('dream'), p = s.player;
  const x = width / 2 - 22;
  ctx.save();
  ctx.fillStyle = c.shade; ctx.fillRect(x - 1, 35, 46, 6);
  ctx.fillStyle = c.accent;
  const ratio = p.finisherCooldown > 0 ? 1 - p.finisherCooldown / C.finisherCooldown : p.charge > 0 ? p.charge / C.chargeFrames : 1;
  ctx.fillRect(x, 36, Math.floor(44 * ratio), 4);
  ctx.restore();
}
