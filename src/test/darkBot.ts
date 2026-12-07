// Heuristic bot used to prove and tune the final boss phases. Test-only.
import { DARK_TUNING, crystalBox, darkMirror, darkSlashBox, pillarHeight, segmentBounds, type DarkState } from "../game/dark";
import { EV_BOSS_HURT } from "../game/boss";
import { IN_AIM_DOWN, IN_AIM_LEFT, IN_AIM_RIGHT, IN_AIM_UP, IN_ATTACK, IN_DASH, IN_JUMP, IN_LEFT, IN_RANGED, IN_RIGHT } from "../game/input";
import type { Level } from "../game/level";
import { SUB, completeTransition, step, type SimState } from "../game/sim";

/** Centre of the armed Black Sun crystal nearest to the player, or null when the Black Sun is not charging. */
export function sunTarget(d: DarkState, px: number, py: number): { x: number; y: number } | null {
  if (d.attack !== "blacksun" || d.t >= DARK_TUNING.blackSun.charge) return null;
  let best: { x: number; y: number } | null = null, bestDist = Infinity;
  for (let i = 0; i < 3; i++) {
    if (!(d.crystals & (1 << i))) continue;
    const b = crystalBox(i); const x = b.x + b.w / 2, y = b.y + b.h / 2; const dist = Math.abs(x - px) + Math.abs(y - py) / 4;
    if (dist < bestDist) { bestDist = dist; best = { x, y }; }
  }
  return best;
}

/**
 * Aim, ranged shots and the charged wave. Pointed at the boss, except while the Black Sun charges (the crystals
 * are the only target) and never firing plain shots into the mirror guard, which would throw them back.
 */
export function attackOverlay(s: SimState): number {
  const d = s.dark; if (!d) return 0;
  const p = s.player; const crystal = sunTarget(d, p.x / SUB + 5, p.y / SUB + 9);
  const dx = (crystal ? crystal.x : d.x / SUB) - (p.x / SUB + 5), dy = (crystal ? crystal.y : d.y / SUB - 13) - (p.y / SUB + 9);
  const ax = Math.abs(dx) * 2.4 > Math.abs(dy) ? Math.sign(dx) : 0, ay = Math.abs(dy) * 2.4 > Math.abs(dx) ? Math.sign(dy) : 0;
  let input = (ax > 0 ? IN_AIM_RIGHT : ax < 0 ? IN_AIM_LEFT : 0) | (ay > 0 ? IN_AIM_DOWN : ay < 0 ? IN_AIM_UP : 0);
  const len = Math.hypot(ax, ay) || 1; const miss = Math.abs(dx * ay - dy * ax) / len; const dist = Math.hypot(dx, dy);
  if (miss < (crystal ? 7 : 13) && p.rangedCooldown === 0 && (s.frame & 1) === 0 && !darkMirror(d)) input |= IN_RANGED;
  if (p.finisherCooldown === 0 && !(p.charge >= 30 && miss < 16 && dist < 92)) input |= IN_ATTACK;
  else if (p.finisherCooldown > 0 && dist < 34 && (s.frame & 1) === 1) input |= IN_ATTACK;
  return input;
}

const bits = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
/** Horizontal distance (px) to the spot under the nearest armed crystal: a straight shot up always reaches it. */
function sunOffset(s: SimState): number {
  const px = s.player.x / SUB + 5; const t = s.dark ? sunTarget(s.dark, px, s.player.y / SUB + 9) : null;
  return t ? Math.abs(t.x - px) : 0;
}
const MOVES = [0, IN_LEFT, IN_RIGHT, IN_JUMP, IN_JUMP | IN_LEFT, IN_JUMP | IN_RIGHT, IN_DASH | IN_LEFT, IN_DASH | IN_RIGHT] as const;
const plans = new WeakMap<SimState, { move: number; until: number }>();
/**
 * Phase 2+ planner: a short time-space search. Every candidate (a first move, a second move, then holding
 * its direction) is rolled out on a copy of the real simulation, so a chosen move is a verified no-hit path
 * whenever one exists among the candidates.
 */
function plannedMove(level: Level, s: SimState): number {
  const cached = plans.get(s);
  if (cached && s.frame < cached.until) return cached.move;
  let best = 0, bestScore = -Infinity;
  for (const move of MOVES) for (const next of MOVES) {
    const c = structuredClone(s); const hp = c.dark?.hp ?? 0; const deaths = c.deaths; let hurtAt = -1, i = 0;
    const armed = bits(c.dark?.crystals ?? 0); const sun = c.dark?.attack === "blacksun";
    for (; i < 60; i++) {
      step(level, c, (i < 6 ? move : i < 18 ? next : next & (IN_LEFT | IN_RIGHT)) | attackOverlay(c));
      if (c.events & EV_BOSS_HURT) { hurtAt = i; break; }
      if (c.finished || c.pendingTransition >= 0 || c.deaths > deaths) break;
    }
    const won = c.finished || c.pendingTransition >= 0;
    // A hit is always worse than no hit; among hits, a later one leaves more time to find a way out.
    const score = (won ? 500 : 0) + (hp - (c.dark?.hp ?? hp)) * 8 - (hurtAt >= 0 ? 2000 - hurtAt * 20 : 0) - (c.deaths > deaths ? 20000 : 0)
      - (won || hurtAt >= 0 || c.player.onGround ? 0 : 300) - (move ? 1 : 0) - (next ? 1 : 0)
      // Black Sun: every broken crystal counts, the stun counts most, and otherwise line up under the next crystal.
      + (sun ? (armed - bits(c.dark?.attack === "blacksun" ? c.dark.crystals : 0)) * 600 + (c.dark?.attack === "stun" ? 600 : 0) - sunOffset(c) * 3 : 0);
    if (score > bestScore) { bestScore = score; best = move; }
  }
  plans.set(s, { move: best, until: s.frame + 3 });
  return best;
}

export function darkBotInput(level: Level, s: SimState): number {
  const d = s.dark; const arena = level.finale;
  if (!d || !arena) return 0;
  if (d.phase >= 1) return plannedMove(level, s) | attackOverlay(s);
  const p = s.player; const px = p.x / SUB + 5, py = p.y / SUB + 9, bx = d.x / SUB;
  let input = 0;
  if (!d.started) return IN_RIGHT;
  // Stand on intact floor near the boss, keeping a short gap.
  let want = bx - Math.sign(bx - px || 1) * 26;
  if (d.attack === "slam") want = d.targetSeg >= 0 ? (segmentBounds(d.targetSeg).x + 24 + (px < bx ? -64 : 64)) : want;
  if (d.attack === "lazy") want = bx - Math.sign(bx - px || 1) * 18;
  const warn = darkSlashBox(d, true);
  if (warn) want = warn.x + warn.w / 2 < px ? warn.x + warn.w + 14 : warn.x - 14;
  want = Math.max(arena.left + 8, Math.min(arena.right - 16, want));
  const segAt = (x: number) => Math.floor((x - DARK_TUNING.segX0) / DARK_TUNING.segW);
  const missing = (x: number) => { const i = segAt(x); return i >= 0 && i < 8 && (d.segMask & (1 << i)) === 0; };
  if (missing(want)) { const b = segmentBounds(segAt(want)); want = Math.abs(b.x - 10 - px) < Math.abs(b.x + b.w + 10 - px) ? b.x - 10 : b.x + b.w + 10; }
  for (const pl of d.pillars) if (pl.t < DARK_TUNING.pillars.marker + DARK_TUNING.pillars.rise && Math.abs(pl.col * 16 + 8 - want) < 16) want += want < pl.col * 16 + 8 ? -20 : 20;
  if (want > px + 3) input |= IN_RIGHT; else if (want < px - 3) input |= IN_LEFT;
  const dir = input & IN_RIGHT ? 1 : input & IN_LEFT ? -1 : 0;
  // Jump across a missing segment, and never idle at its edge.
  if (dir !== 0 && p.onGround && missing(px + dir * 10) && !missing(want)) input |= IN_JUMP;
  if (!p.onGround && p.vy > 0 && missing(px)) input |= IN_JUMP;
  // Jump over threats on the ground; dash through anything that would hit anyway.
  let danger = false;
  for (const sh of d.shots) {
    const sx = sh.x / SUB, sy = sh.y / SUB;
    const harmful = sh.kind !== "crow" || sh.age > DARK_TUNING.crows.diveAt;
    if (!harmful || (sh.kind === "paleDagger" && (sh.flags & 1))) continue;
    const fx = sx + sh.vx / SUB * 8, fy = sy + sh.vy / SUB * 8;
    if (Math.abs(fx - px) < 18 && Math.abs(fy - py) < 18) danger = true;
  }
  for (const pl of d.pillars) { const top = arena.floor - pillarHeight(pl); if (pl.t > 30 && pl.t < 54 && Math.abs(pl.col * 16 + 8 - px) < 14 && top < arena.floor) danger = true; }
  if (warn && warn.x < px + 8 && warn.x + warn.w > px - 8 && d.t >= DARK_TUNING.slash.vanish + DARK_TUNING.slash.ripple - 4) danger = true;
  if (danger && p.dashAvailable) input |= IN_DASH;
  else if (danger && p.onGround) input |= IN_JUMP;
  // Attack: melee when close, ranged otherwise, charged wave during lazy.
  if ((s.frame & 1) === 0) input |= IN_RANGED;
  if (Math.abs(bx - px) < 40 && (s.frame & 1) === 1) input |= IN_ATTACK;
  return input;
}

export function runDarkBot(level: Level, s: SimState, maxFrames = 36_000, stopAtTransition = false): { frames: number; hurts: number; deaths: number; inputs: number[] } {
  const inputs: number[] = []; let hurts = 0;
  while (!s.finished && s.frame < maxFrames) {
    // The verifier completes transitions with no input, and so does the bot.
    if (s.pendingTransition >= 0) { if (stopAtTransition) break; completeTransition(level, s); }
    const input = darkBotInput(level, s); inputs.push(input);
    const before = s.dark?.playerHp ?? 3; step(level, s, input);
    if (s.dark && s.dark.playerHp < before) hurts++;
  }
  return { frames: s.frame, hurts, deaths: s.deaths, inputs };
}
