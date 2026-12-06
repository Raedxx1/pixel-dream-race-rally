// Browser-only drawing, never read by the deterministic stage rules.
import type { Level } from "./level";
import { gateOpen, laserPhase, platformPhase, platformPosition, sawPosition } from "./stageMechanics";
import type { StageAnimation } from "./stageAnimation";

type Palette = Record<"outline" | "shade" | "steel" | "light" | "shine" | "redHi" | "redLo" | "amber" | "white" | "teal" | "tealLo" | "strike" | "warning" | "glow", string>;
let palette: Palette | undefined;
function stagePalette() {
  if (palette) return palette;
  const css = getComputedStyle(document.documentElement);
  const roles: Record<string, string> = { outline: "outline", shade: "shade", steel: "steel", light: "light", shine: "shine", redHi: "danger", redLo: "danger-low", amber: "charge", white: "core", teal: "ready", tealLo: "ready-low", strike: "beam-glow", warning: "charge-glow", glow: "ready-glow" };
  palette = Object.fromEntries(Object.entries(roles).map(([key, role]) => [key, css.getPropertyValue(`--stage-${role}`).trim()])) as Palette;
  return palette;
}

export function drawStage(ctx: CanvasRenderingContext2D, level: Level, frame: number, mask: number, playerX: number, playerY: number, cameraX: number, animation: StageAnimation, reducedMotion = false, combatMask = 0, arenaRemaining: number[] = [], riding = -1, viewportWidth = 480) {
  const P = stagePalette();
  const stage = level.mechanics;
  if (!stage) return;
  const visible = (x: number, width = 20) => x + width >= cameraX - 32 && x <= cameraX + viewportWidth + 32;
  ctx.save();
  ctx.lineWidth = 1;
  for (const [index, line] of (stage.ziplines ?? []).entries()) {
    if (!visible(line.x, line.endX - line.x)) continue;
    ctx.strokeStyle = P.outline; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(line.x, line.y); ctx.lineTo(line.endX, line.endY); ctx.stroke();
    ctx.strokeStyle = riding === index ? P.teal : P.light; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(line.x, line.y); ctx.lineTo(line.endX, line.endY); ctx.stroke();
    for (const [x, y] of [[line.x, line.y], [line.endX, line.endY]]) {
      if (x === undefined || y === undefined) continue;
      ctx.fillStyle = P.shade; ctx.fillRect(x - 3, y - 6, 6, 16);
      ctx.fillStyle = P.amber; ctx.fillRect(x - 2, y - 5, 4, 2);
    }
    if (riding === index) {
      ctx.strokeStyle = P.teal;
      ctx.beginPath(); ctx.moveTo(playerX - 4, playerY - 9); ctx.lineTo(playerX, playerY - 16); ctx.lineTo(playerX + 4, playerY - 9); ctx.stroke();
      ctx.fillStyle = P.shine; ctx.fillRect(playerX - 3, playerY - 18, 6, 3);
    }
  }
  for (const platform of stage.platforms ?? []) {
    const point = platformPosition(platform, frame);
    if (!visible(point.x, platform.w)) continue;
    const phase = platformPhase(platform, frame);
    if (platform.path) {
      ctx.strokeStyle = P.steel;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(platform.x + platform.w / 2, platform.y + 4); ctx.lineTo(platform.path.endX + platform.w / 2, platform.path.endY + 4); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    const flicker = phase === "warning" && !reducedMotion && frame % 6 < 2;
    ctx.globalAlpha = phase === "off" ? 0.2 : flicker ? 0.35 : 1;
    ctx.fillStyle = P.outline; ctx.fillRect(point.x - 1, point.y - 1, platform.w + 2, platform.h + 3);
    ctx.fillStyle = phase === "off" ? P.shade : P.steel; ctx.fillRect(point.x, point.y, platform.w, platform.h);
    ctx.fillStyle = phase === "warning" ? P.amber : P.teal; ctx.fillRect(point.x, point.y, platform.w, 2);
    ctx.fillStyle = P.light;
    for (let x = point.x + 5; x < point.x + platform.w - 3; x += 10) {
      ctx.fillRect(x, point.y + 3, 4, 1); ctx.fillRect(x + 1, point.y + 4, 1, 3);
    }
    if (phase === "off") {
      ctx.strokeStyle = P.tealLo; ctx.setLineDash([2, 3]); ctx.strokeRect(point.x + 0.5, point.y + 0.5, platform.w - 1, platform.h - 1); ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }
  for (const gate of stage.gates) {
    if (!visible(gate.x, gate.w)) continue;
    const open = gateOpen(gate, mask, combatMask);
    const button = stage.switches.find(b => (gate.requires & (1 << b.id)) !== 0);
    ctx.strokeStyle = open ? P.tealLo : P.redLo;
    if (button) {
      ctx.beginPath(); ctx.moveTo(button.x, button.y + 8); ctx.lineTo(button.x, gate.y + gate.h - 3); ctx.lineTo(gate.x, gate.y + gate.h - 3); ctx.stroke();
    }
    ctx.fillStyle = P.shade;
    // Carved arch cap and luminous keystone stay outside the actual gate rectangle.
    ctx.strokeStyle = P.steel; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(gate.x - 4, gate.y + 16); ctx.lineTo(gate.x + gate.w / 2, gate.y + 3); ctx.lineTo(gate.x + gate.w + 4, gate.y + 16); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillRect(gate.x - 3, gate.y, 3, gate.h);
    ctx.fillRect(gate.x + gate.w, gate.y, 3, gate.h);
    ctx.fillStyle = open ? P.teal : P.redHi;
    ctx.fillRect(gate.x - 2, gate.y, 1, gate.h);
    ctx.fillRect(gate.x + gate.w + 1, gate.y, 1, gate.h);
    const age = gate.arenaId === undefined ? Math.min(...stage.switches.filter(b => (gate.requires & (1 << b.id)) !== 0).map(b => animation.age(b.id, frame))) : animation.age(gate.arenaId + 16, frame);
    const dissolve = open ? reducedMotion ? 1 : Math.min(1, age / 24) : 0;
    // Collision opens immediately: disintegrating segments are translucent, never a fake solid door.
    ctx.globalAlpha = open ? (1 - dissolve) * 0.42 : 1;
    for (let y = gate.y; y < gate.y + gate.h; y += 16) {
      const drift = open ? Math.round(dissolve * 10) * ((y / 16) % 2 ? 1 : -1) : 0;
      ctx.fillStyle = P.outline; ctx.fillRect(gate.x + drift, y, gate.w, 15);
      ctx.fillStyle = P.steel; ctx.fillRect(gate.x + 2 + drift, y + 1, gate.w - 4, 12);
      ctx.fillStyle = P.light; ctx.fillRect(gate.x + 3 + drift, y + 1, gate.w - 6, 1);
      ctx.strokeStyle = open ? P.teal : P.redLo;
      ctx.beginPath(); ctx.moveTo(gate.x + 3 + drift, y + 4); ctx.lineTo(gate.x + 8 + drift, y + 9); ctx.lineTo(gate.x + 13 + drift, y + 4); ctx.stroke();
      ctx.fillStyle = open ? P.teal : P.amber; ctx.fillRect(gate.x + 7 + drift, y + 5, 2, 3);
    }
    ctx.globalAlpha = 1;
    const gy = gate.y + gate.h - 26;
    if (gate.arenaId !== undefined && !open) {
      // Skull + remaining enemies distinguishes combat seals from numbered switches.
      ctx.fillStyle = P.outline; ctx.fillRect(gate.x - 16, gy - 22, 32, 20);
      ctx.fillStyle = P.shine; ctx.fillRect(gate.x - 11, gy - 18, 8, 7); ctx.fillRect(gate.x - 9, gy - 11, 4, 3);
      ctx.fillStyle = P.outline; ctx.fillRect(gate.x - 10, gy - 16, 2, 2); ctx.fillRect(gate.x - 6, gy - 16, 2, 2);
      ctx.fillStyle = P.amber; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.fillText(String(arenaRemaining[gate.arenaId] ?? 0), gate.x + 6, gy - 9);
    }
    ctx.fillStyle = P.outline; ctx.fillRect(gate.x - 8, gy, 7, 14);
    ctx.fillStyle = open ? P.teal : P.amber;
    ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.fillText(String((button?.id ?? 0) + 1), gate.x - 4, gy + 10);
    if (open) {
      ctx.fillStyle = P.teal; ctx.fillRect(gate.x, gate.y + gate.h - 1, gate.w, 1);
      ctx.strokeStyle = P.teal;
      ctx.beginPath(); ctx.moveTo(gate.x + 2, gy + 4); ctx.lineTo(gate.x + 6, gy + 8); ctx.lineTo(gate.x + 13, gy); ctx.stroke();
    }
  }
  for (const laser of stage.lasers) {
    if (!visible(laser.x, laser.w)) continue;
    const phase = laserPhase(laser, frame);
    const vertical = laser.h > laser.w;
    const cycle = ((frame + laser.offset) % laser.period + laser.period) % laser.period;
    const charge = phase === "warning" ? (cycle - (laser.period - laser.warning)) / laser.warning : 0;
    const pulse = reducedMotion ? 0.6 : 0.65 + Math.sin(frame / 3) * 0.2;
    if (laser.style === "plume") {
      const baseY = laser.y + laser.h;
      ctx.fillStyle = P.outline; ctx.fillRect(laser.x - 6, baseY - 5, laser.w + 12, 5);
      ctx.fillStyle = P.steel; ctx.fillRect(laser.x - 4, baseY - 4, laser.w + 8, 2);
      if (phase === "warning") {
        ctx.fillStyle = P.amber;
        for (let i = 0; i < 4; i++) {
          const bubbleY = baseY - 6 - ((frame * 2 + i * 9) % 22);
          ctx.globalAlpha = pulse; ctx.fillRect(laser.x - 3 + (i % 2) * 5, bubbleY, 3, 3);
        }
        ctx.globalAlpha = 1;
      } else if (phase === "on") {
        ctx.fillStyle = P.strike; ctx.fillRect(laser.x - 5, laser.y, laser.w + 10, laser.h);
        ctx.fillStyle = P.redHi; ctx.fillRect(laser.x, laser.y, laser.w, laser.h);
        ctx.fillStyle = P.amber; ctx.fillRect(laser.x + 1, laser.y, Math.max(1, laser.w - 2), laser.h);
        ctx.fillStyle = P.white;
        for (let y = laser.y + (frame * 4) % 18; y < baseY; y += 18) ctx.fillRect(laser.x, y, laser.w, 3);
      } else {
        ctx.fillStyle = P.redLo; ctx.globalAlpha = 0.45; ctx.fillRect(laser.x - 2, baseY - 7, laser.w + 4, 2); ctx.globalAlpha = 1;
      }
      continue;
    }
    // Local axis keeps horizontal and vertical emitter geometry identical.
    ctx.save(); ctx.translate(laser.x + (vertical ? laser.w / 2 : 0), laser.y + (vertical ? 0 : laser.h / 2));
    if (!vertical) ctx.rotate(-Math.PI / 2);
    const length = vertical ? laser.h : laser.w;
    const width = vertical ? laser.w : laser.h;
    for (const end of [0, length]) {
      ctx.fillStyle = P.outline; ctx.fillRect(-8, end - 4, 16, 8);
      ctx.fillStyle = P.steel; ctx.fillRect(-7, end - 3, 14, 6);
      ctx.fillStyle = P.light; ctx.fillRect(-6, end - 3, 12, 1);
      ctx.fillStyle = phase === "on" ? P.redHi : phase === "warning" ? P.amber : P.tealLo;
      ctx.fillRect(-3, end - 2, 6, 4);
      ctx.fillStyle = P.shine; ctx.fillRect(-1, end - 1, 2, 2);
      if (phase === "warning") {
        ctx.strokeStyle = P.amber; ctx.globalAlpha = pulse;
        ctx.beginPath(); ctx.arc(0, end, 5 + charge * 4, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    if (phase === "on") {
      ctx.fillStyle = P.strike; ctx.fillRect(-width / 2 - 4, 0, width + 8, length);
      ctx.fillStyle = P.redHi; ctx.fillRect(-width / 2, 0, width, length);
      ctx.fillStyle = P.white; ctx.fillRect(-0.5, 0, 1, length);
      if (!reducedMotion) for (let y = (frame * 3) % 22; y < length; y += 22) {
        ctx.fillStyle = P.white; ctx.globalAlpha = 0.5; ctx.fillRect(-width / 2, y, width, 2);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = phase === "warning" ? pulse : 0.28;
      ctx.strokeStyle = phase === "warning" ? P.amber : P.tealLo;
      ctx.setLineDash(phase === "warning" ? [3, 2] : [1, 8]);
      ctx.lineDashOffset = reducedMotion ? 0 : -frame / 4;
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, length - 5); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Cycle dial: exact remaining phase, not an unrelated animation.
    ctx.strokeStyle = phase === "warning" ? P.amber : phase === "on" ? P.redHi : P.teal;
    ctx.beginPath(); ctx.arc(laser.x + laser.w / 2, laser.y + 4, 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cycle / laser.period); ctx.stroke();
  }
  for (const saw of stage.saws) {
    const center = sawPosition(saw, frame);
    if (!visible(center.x, saw.radius)) continue;
    ctx.strokeStyle = P.steel; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(saw.x, saw.y); ctx.lineTo(saw.endX, saw.endY); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(center.x, center.y); ctx.rotate(frame / 6);
    for (let i = 0; i < 10; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.fillStyle = P.shine;
      ctx.beginPath(); ctx.moveTo(saw.radius - 4, -2); ctx.lineTo(saw.radius, 0); ctx.lineTo(saw.radius - 3, 2); ctx.fill();
    }
    ctx.fillStyle = P.steel; ctx.beginPath(); ctx.arc(0, 0, saw.radius - 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.redHi; ctx.beginPath(); ctx.arc(0, 0, saw.radius - 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = P.outline; ctx.fillRect(-2, -2, 4, 4);
    ctx.fillStyle = P.amber; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
  }
  for (const button of stage.switches) {
    if (!visible(button.x)) continue;
    const active = (mask & (1 << button.id)) !== 0;
    const near = Math.abs(playerX - button.x) < 20 && Math.abs(playerY - button.y) < 24;
    const age = animation.age(button.id, frame);
    const press = active && age < 12 && !reducedMotion ? Math.sin(Math.PI * age / 12) * 2 : 0;
    ctx.fillStyle = P.shade; ctx.fillRect(button.x - 12, button.y + 8, 24, 4);
    ctx.strokeStyle = P.steel; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(button.x - 11, button.y + 8); ctx.lineTo(button.x - 11, button.y - 9); ctx.lineTo(button.x, button.y - 20); ctx.lineTo(button.x + 11, button.y - 9); ctx.lineTo(button.x + 11, button.y + 8); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = active ? P.glow : P.warning;
    ctx.beginPath(); ctx.arc(button.x, button.y - 2, 15, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(button.x, button.y + press - 2);
    ctx.fillStyle = P.outline; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.light; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = active ? P.teal : P.amber; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = active ? P.teal : P.amber;
    const spin = reducedMotion ? 0 : frame / 45;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, 11, spin + i * Math.PI * 2 / 3, spin + i * Math.PI * 2 / 3 + 0.6); ctx.stroke(); }
    ctx.fillStyle = P.outline; ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.fillText(String(button.id + 1), 0, 3);
    ctx.restore();
    if (active && age < 30 && !reducedMotion) {
      ctx.strokeStyle = P.teal; ctx.globalAlpha = 1 - age / 30;
      ctx.beginPath(); ctx.arc(button.x, button.y - 2, 10 + age * 0.65, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = active ? P.teal : P.redLo; ctx.fillRect(button.x - 5, button.y + 6, 10, 1);
    if (near && !active) {
      ctx.strokeStyle = P.white; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(button.x, button.y - 15); ctx.lineTo(button.x, button.y - 24); ctx.moveTo(button.x - 3, button.y - 21); ctx.lineTo(button.x, button.y - 24); ctx.lineTo(button.x + 3, button.y - 21); ctx.stroke(); ctx.lineWidth = 1;
    }
  }
  ctx.restore();
}