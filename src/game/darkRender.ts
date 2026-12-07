import { BOSS_VISUAL_SCALE, drawArenaAmbience, drawBossBody, drawMoveFx, drawPhaseScenery, drawShadowWings, easeWings, wingTarget, type BossMotion } from "./darkFx";
// Renderer for the final boss. Reads DarkState only; cosmetic randomness stays here.
import { DARK_TUNING, beamBox, crystalBox, darkAbyssBoxes, darkTide, geyserBox, cageBox, clonePosition, darkChains, darkPlatformBoxes, darkSlashBox, dashPoints, pillarHeight, segmentBounds, SHOT_REFLECTED, type DarkState, type FinaleArena } from "./dark";
import { paintRevealed, paintVeiled, VEILED_H, VEILED_W, type DarkPalette, type RevealedPalette, type RevealedPose, type VeiledPose } from "./darkArt";
import { cinematicCard, cinematicFalling, cinematicLine, cinematicRevealed, FALL_SCENE_MS, type BossCinematic } from "./bossCinematic";
import { BASE_SKINS as SKINS } from "./skins";
import { getSkinCanvas } from "./skinSprites";
import { batSprite, blackSunSprite, blit, cageSprite, dashFlameSprite, drawChainAttack, drawEchoClone, drawGroundRune, drawShadowSlash, drawWindCloth, featherSprite, flameWaveSprite, geyserSprite, meteorBlastSprite, meteorSprite, mirrorShieldSprite, ravenSprite, spiritSprite, summonRuneSprite, sunCrystalSprite, thornPillarSprite, voidBeamSprite, type AttackInk } from "./darkMinions";

const ROLES = ["ink", "cloak", "cloakShade", "trim", "trimLight", "void", "eye", "pale", "deadly", "core", "shoot", "sky", "skyLow", "stone", "stoneLight", "stoneShade", "candle", "banner", "moon", "glass", "spike", "dungeon", "dungeonLow", "brick", "brickLight", "brickShade", "torch", "metal", "metalShade", "flame", "water", "clone", "abyss", "abyssLow", "crack", "basalt", "basaltLight", "basaltShade", "lava", "lavaLight", "body", "bodyShade", "sun", "crystal", "dawn", "dawnLight", "grass", "grassShade"] as const;
type Role = typeof ROLES[number];
let palette: Record<Role, string> | null = null;
function colors(): Record<Role, string> {
  if (palette) return palette;
  const css = getComputedStyle(document.documentElement);
  palette = Object.fromEntries(ROLES.map(k => [k, css.getPropertyValue(`--dark-${k}`).trim() || "#888"])) as Record<Role, string>;
  return palette;
}
const rnd = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

const sprites = new Map<string, HTMLCanvasElement>();
function veiledSprite(pose: VeiledPose, frame: number, tint?: string, tatter = 0): HTMLCanvasElement {
  const f = Math.floor(frame / 5) % 6; const key = `${pose}:${f}:${tint ?? ""}:${tatter}`;
  const hit = sprites.get(key); if (hit) return hit;
  const grid = paintVeiled(pose, f, colors() as unknown as DarkPalette, tatter);
  const c = document.createElement("canvas"); c.width = grid.w; c.height = grid.h;
  const ctx = c.getContext("2d");
  if (ctx) for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) {
    const col = grid.px[y * grid.w + x]; if (!col) continue;
    ctx.fillStyle = tint ?? col; ctx.fillRect(x, y, 1, 1);
  }
  sprites.set(key, c); return c;
}
function revealedSprite(pose: RevealedPose, frame: number, tint?: string): HTMLCanvasElement {
  const f = Math.floor(frame / 6) % 6; const key = `R:${pose}:${f}:${tint ?? ""}`;
  const hit = sprites.get(key); if (hit) return hit;
  const grid = paintRevealed(pose, f, colors() as unknown as RevealedPalette);
  const c = document.createElement("canvas"); c.width = grid.w; c.height = grid.h;
  const ctx = c.getContext("2d");
  if (ctx) for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) {
    const col = grid.px[y * grid.w + x]; if (!col) continue;
    ctx.fillStyle = tint ?? col; ctx.fillRect(x, y, 1, 1);
  }
  sprites.set(key, c); return c;
}
/** The veil tears as the fight goes on: 0-1 in the palace, 2-3 in the dungeon (3 below half of the phase). */
export function tatterStage(d: DarkState): number {
  const mid = ((DARK_TUNING.phaseHp[d.phase] ?? 0) + (DARK_TUNING.phaseEnd[d.phase] ?? 0)) / 2;
  return Math.min(3, d.phase * 2 + (d.hp <= mid ? 1 : 0));
}
function veiledMotion(p: VeiledPose): BossMotion {
  return p === "slash" ? "attack" : p;
}
function revealedMotion(p: RevealedPose, attack: string): BossMotion {
  if (p === "idle" && (attack === "combo" || attack === "beam" || attack === "hellfire")) return "attack";
  return p;
}
function poseOf(d: DarkState): VeiledPose {
  const T = DARK_TUNING;
  if (d.attack === "whip" || d.attack === "orbs" || d.attack === "echo" || d.attack === "cages") return d.t < 30 ? "cast" : "hover";
  if (d.attack === "dash") return d.t <= T.dash.telegraph ? "crouch" : d.t <= T.dash.telegraph + T.dash.frames ? "dash" : "hover";
  if (d.attack === "nova") return d.t < T.nova.travel ? "crouch" : d.t < T.nova.travel + T.nova.second + 12 ? "slam" : "idle";
  if (d.phase === 1 && d.attack === "idle") return "hover";
  if (d.attack === "lazy" || d.attack === "idle") return "lazy";
  if (d.attack === "fan" || d.attack === "crows") return d.t < 30 ? "cast" : "idle";
  if (d.attack === "pillars") return d.t < 20 ? "cast" : "idle";
  if (d.attack === "slash") return d.t >= T.slash.vanish + T.slash.ripple ? "slash" : "idle";
  if (d.attack === "slam") return d.t <= T.slam.crouch ? "crouch" : d.t < T.slam.crouch + T.slam.air ? "air" : d.t < T.slam.crouch + T.slam.air + 14 ? "slam" : "idle";
  return "idle";
}

function drawPalace(ctx: CanvasRenderingContext2D, arena: FinaleArena, frame: number, reduced: boolean) {
  const P = colors(); const W = arena.right - arena.left; const top = arena.floor - 260;
  const g = ctx.createLinearGradient(0, top, 0, arena.floor);
  g.addColorStop(0, P.sky); g.addColorStop(1, P.skyLow);
  ctx.fillStyle = g; ctx.fillRect(arena.left - 40, top, W + 80, arena.floor - top);
  // Stained-glass window with a dark moon behind the throne.
  const mx = (arena.left + arena.right) / 2, my = arena.floor - 150;
  ctx.fillStyle = P.stoneShade; ctx.beginPath(); ctx.ellipse(mx, my, 40, 52, 0, Math.PI, 0); ctx.rect(mx - 40, my, 80, 50); ctx.fill();
  ctx.fillStyle = P.glass; ctx.beginPath(); ctx.ellipse(mx, my, 34, 46, 0, Math.PI, 0); ctx.rect(mx - 34, my, 68, 44); ctx.fill();
  ctx.fillStyle = P.moon; ctx.globalAlpha = .85; ctx.beginPath(); ctx.arc(mx, my - 6, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P.void; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(mx + 7, my - 9, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.stoneShade; ctx.lineWidth = 2;
  for (const dx of [-17, 0, 17]) { ctx.beginPath(); ctx.moveTo(mx + dx, my - 44); ctx.lineTo(mx + dx, my + 44); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(mx - 34, my + 10); ctx.lineTo(mx + 34, my + 10); ctx.stroke(); ctx.lineWidth = 1;
  // Light shaft from the window.
  ctx.fillStyle = P.moon; ctx.globalAlpha = .06 + (reduced ? 0 : Math.sin(frame / 90) * .02);
  ctx.beginPath(); ctx.moveTo(mx - 30, my); ctx.lineTo(mx + 30, my); ctx.lineTo(mx + 80, arena.floor); ctx.lineTo(mx - 80, arena.floor); ctx.fill(); ctx.globalAlpha = 1;
  // Empty throne.
  ctx.fillStyle = P.stoneShade; ctx.fillRect(mx - 16, arena.floor - 70, 32, 70);
  ctx.fillStyle = P.banner; ctx.fillRect(mx - 11, arena.floor - 62, 22, 40);
  ctx.fillStyle = P.stone; ctx.fillRect(mx - 20, arena.floor - 30, 40, 8); ctx.fillRect(mx - 20, arena.floor - 22, 6, 22); ctx.fillRect(mx + 14, arena.floor - 22, 6, 22);
  ctx.fillStyle = P.candle; ctx.fillRect(mx - 18, arena.floor - 74, 3, 4); ctx.fillRect(mx + 15, arena.floor - 74, 3, 4);
  // Columns, tattered banners and torches.
  for (let i = 0; i < 6; i++) {
    const x = arena.left + 22 + i * (W - 44) / 5; if (Math.abs(x - mx) < 50) continue;
    ctx.fillStyle = P.stoneShade; ctx.fillRect(x - 9, top, 18, arena.floor - top);
    ctx.fillStyle = P.stone; ctx.fillRect(x - 7, top, 12, arena.floor - top);
    ctx.fillStyle = P.stoneLight; ctx.fillRect(x - 7, top, 2, arena.floor - top);
    ctx.fillRect(x - 11, arena.floor - 12, 22, 4); ctx.fillRect(x - 11, arena.floor - 210, 22, 4);
    if (i % 2 === 0) {
      ctx.fillStyle = P.banner; const sway = reduced ? 0 : Math.sin(frame / 40 + i) * 1.5;
      ctx.beginPath(); ctx.moveTo(x - 6, arena.floor - 190); ctx.lineTo(x + 6, arena.floor - 190); ctx.lineTo(x + 6 + sway, arena.floor - 130); ctx.lineTo(x + sway, arena.floor - 138); ctx.lineTo(x - 6 + sway, arena.floor - 128); ctx.fill();
      ctx.fillStyle = P.trim; ctx.fillRect(x - 6, arena.floor - 190, 12, 2);
    } else {
      const fl = reduced ? 0 : rnd(Math.floor(frame / 5) + i) * 2;
      ctx.fillStyle = P.stoneShade; ctx.fillRect(x - 2, arena.floor - 110, 4, 8);
      ctx.fillStyle = P.candle; ctx.globalAlpha = .18; ctx.beginPath(); ctx.arc(x, arena.floor - 115, 14 + fl, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillRect(x - 2, arena.floor - 117 - fl, 4, 6 + fl); ctx.fillStyle = P.core; ctx.fillRect(x - 1, arena.floor - 115, 2, 3);
    }
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number) {
  const P = colors(); const y = arena.floor;
  // Spike pit beneath the whole hall.
  ctx.fillStyle = P.void; ctx.fillRect(arena.left, y, arena.right - arena.left, 34);
  ctx.fillStyle = P.spike;
  for (let x = arena.left; x < arena.right; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 32); ctx.lineTo(x + 4, y + 20); ctx.lineTo(x + 8, y + 32); ctx.fill(); }
  const tile = (x: number, w: number, crumble = 0) => {
    ctx.fillStyle = P.stoneShade; ctx.fillRect(x, y, w, 16);
    ctx.fillStyle = P.stone; ctx.fillRect(x + 1, y + 1, w - 2, 12);
    ctx.fillStyle = P.stoneLight; ctx.fillRect(x + 1, y + 1, w - 2, 2);
    ctx.fillStyle = P.stoneShade; for (let i = 16; i < w; i += 16) ctx.fillRect(x + i, y + 3, 1, 10);
    if (crumble) { ctx.fillStyle = P.trim; ctx.globalAlpha = crumble; ctx.fillRect(x, y, w, 2); ctx.globalAlpha = 1; }
  };
  tile(arena.left, DARK_TUNING.segX0 - arena.left);
  const endX = DARK_TUNING.segX0 + DARK_TUNING.segW * DARK_TUNING.segCount;
  tile(endX, arena.right - endX);
  for (let i = 0; i < DARK_TUNING.segCount; i++) {
    const b = segmentBounds(i);
    if (d.segMask & (1 << i)) {
      tile(b.x, b.w);
      const timer = d.segTimers[i] ?? 0; void timer;
      if (d.attack === "slam" && d.targetSeg === i && d.t < DARK_TUNING.slam.crouch + DARK_TUNING.slam.air) {
        // Slam warning: the segment glows and cracks before it falls.
        const pulse = Math.floor(frame / 8) % 2 ? .85 : .45;
        drawGroundRune(ctx, b.x + b.w / 2, y, frame, P.eye, P.core, P.ink, pulse);
        ctx.strokeStyle = P.eye; ctx.globalAlpha = pulse; ctx.beginPath(); ctx.moveTo(b.x + 2, y + 1); ctx.lineTo(b.x + 12, y + 5); ctx.lineTo(b.x + 18, y + 9); ctx.lineTo(b.x + 30, y + 4); ctx.lineTo(b.x + 36, y + 10); ctx.lineTo(b.x + 46, y + 2); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.strokeStyle = P.ink; ctx.beginPath(); ctx.moveTo(b.x + 6, y + 2); ctx.lineTo(b.x + 18, y + 9); ctx.lineTo(b.x + 30, y + 4); ctx.lineTo(b.x + 42, y + 12); ctx.stroke();
      }
    } else {
      const timer = d.segTimers[i] ?? 0;
      if (timer < 60 && Math.floor(frame / 6) % 2) { ctx.fillStyle = P.stone; ctx.globalAlpha = .35; ctx.fillRect(b.x, y, b.w, 4); ctx.globalAlpha = 1; }
      ctx.fillStyle = P.eye; ctx.globalAlpha = .25; ctx.fillRect(b.x, y - 1, 2, 2); ctx.fillRect(b.x + b.w - 2, y - 1, 2, 2); ctx.globalAlpha = 1;
    }
  }
}

function drawPillars(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number) {
  const P = colors(); const M = DARK_TUNING.pillars;
  const ink: AttackInk = { ink: P.ink, body: P.cloak, shade: P.cloakShade, edge: P.trim, glow: P.eye, core: P.trimLight };
  for (const pl of d.pillars) {
    const x = pl.col * 16;
    if (pl.t < M.marker) {
      const pulse = Math.floor(frame / 6) % 2 ? .95 : .55;
      drawGroundRune(ctx, x + 8, arena.floor, frame + pl.col, P.trim, P.eye, P.ink, pulse);
      // Floating seals mark the full column without drawing a placeholder rectangle.
      for (let yy = arena.floor - 18; yy > arena.floor - 64; yy -= 16) {
        const rune = summonRuneSprite(frame + yy, P.trim, P.eye, P.ink);
        blit(ctx, rune, x + 8, yy, 0, false, .12 + pulse * .12);
      }
      continue;
    }
    const h = pillarHeight(pl); const top = arena.floor - h;
    const img = thornPillarSprite(frame + pl.col, h, ink);
    if (pl.t > M.marker + M.rise + M.solid - 30 && Math.floor(frame / 4) % 2) ctx.globalAlpha = .55;
    ctx.drawImage(img, x - 2, top); ctx.globalAlpha = 1;
    if (pl.t > M.marker + M.rise + M.solid - 30) {
      // Hairline fractures spread before the spire bursts into feathers.
      ctx.strokeStyle = P.trimLight; ctx.globalAlpha = .6; ctx.beginPath(); ctx.moveTo(x + 8, top + 8); ctx.lineTo(x + 4, top + 18); ctx.lineTo(x + 11, top + 27); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
}

/** Cloak tails streaming in the wind behind the veiled figure; faster and longer when it moves or casts. */
function drawVeilWind(ctx: CanvasRenderingContext2D, bx: number, by: number, facing: number, frame: number, pose: VeiledPose, alpha: number) {
  const P = colors(); const S = BOSS_VISUAL_SCALE;
  const fast = pose === "dash" || pose === "air" || pose === "slam" ? 2 : pose === "cast" || pose === "hover" ? 1.4 : 1;
  drawWindCloth(ctx, bx - facing * 4 * S, by - 22 * S, facing, frame * fast, { color: P.cloak, edge: P.cloakShade, len: 22 * S * (fast > 1 ? 1.25 : 1), strands: 3, width: 3.2, lift: 14, alpha });
  drawWindCloth(ctx, bx - facing * 2 * S, by - 5 * S, facing, frame * fast + 20, { color: P.cloakShade, edge: P.trim, len: 14 * S, strands: 2, width: 2.4, lift: 2, alpha: alpha * .9 });
}
/** Cape and torn scarf of the revealed X Dream. */
function drawRevealedWind(ctx: CanvasRenderingContext2D, bx: number, by: number, facing: number, frame: number, pose: RevealedPose) {
  const P = colors(); const S = BOSS_VISUAL_SCALE;
  const fast = pose === "dash" || pose === "air" ? 2.2 : pose === "slam" || pose === "cast" ? 1.5 : pose === "stun" ? .5 : 1;
  const low = pose === "crouch" || pose === "slam" ? 3 * S : pose === "kneel" ? 7 * S : 0;
  drawWindCloth(ctx, bx - facing * 2 * S, by - 18 * S + low, facing, frame * fast, { color: P.bodyShade, edge: P.trim, len: (pose === "dash" || pose === "air" ? 30 : 20) * S, strands: 3, width: 3.6, lift: pose === "dash" ? 0 : 12, alpha: .95 });
  drawWindCloth(ctx, bx - facing * 3 * S, by - 25 * S + low, facing, frame * fast * 1.4 + 11, { color: P.trim, edge: P.trimLight, len: 16 * S, strands: 2, width: 1.6, lift: 4 });
}

/** Wings, flight cloth and per-move flourishes around the boss body; drawing only. */
function drawFlight(ctx: CanvasRenderingContext2D, bx: number, by: number, facing: number, frame: number, motion: BossMotion, reduced: boolean, floor: number, alpha = 1) {
  const S = BOSS_VISUAL_SCALE; const P = colors();
  const spread = easeWings(wingTarget(motion, floor - by), frame, reduced);
  drawShadowWings(ctx, bx, by - 22 * S, facing, frame, spread, reduced, alpha, motion === "air" || motion === "dash");
  if (spread > .3 && !reduced) {
    // Clothes whip hard in the downdraft of each wingbeat.
    drawWindCloth(ctx, bx - facing * 3 * S, by - 14 * S, facing, frame * 2.6 + 7, { color: P.cloakShade, edge: P.trimLight, len: 26 * S * spread, strands: 4, width: 2.6, lift: -6, alpha: alpha * .85 });
    drawWindCloth(ctx, bx - facing * 1 * S, by - 3 * S, facing, frame * 3 + 31, { color: P.cloak, edge: P.trim, len: 18 * S * spread, strands: 3, width: 2, lift: -14, alpha: alpha * .75 });
  }
}

function drawShots(ctx: CanvasRenderingContext2D, d: DarkState, frame: number) {
  const P = colors();
  for (const s of d.shots) {
    const x = Math.round(s.x / 256), y = Math.round(s.y / 256);
    const beat = Math.floor((frame + s.age + (s.x >> 10)) / 4);
    if (s.kind === "dagger" || s.kind === "paleDagger") {
      // Shadow ravens: pale (white) ones can be hit back, cyan once reflected.
      const pale = s.kind === "paleDagger"; const back = s.flags & SHOT_REFLECTED;
      const body = back ? P.shoot : pale ? P.pale : P.ink; const shade = back ? P.water : pale ? P.metal : P.cloakShade;
      const ang = Math.atan2(s.vy, s.vx); const flip = s.vx < 0;
      const img = ravenSprite(beat, body, shade, back ? P.pale : P.eye, P.deadly, pale || back ? P.ink : P.deadly, 1);
      ctx.save(); ctx.fillStyle = pale ? P.pale : P.deadly;
      for (let i = 1; i <= 3; i++) {
        const tx = x - Math.cos(ang) * i * 5, ty = y - Math.sin(ang) * i * 5, r = Math.max(1, 2.5 - i * .5);
        ctx.globalAlpha = .38 / i; ctx.beginPath(); ctx.moveTo(tx, ty - r); ctx.lineTo(tx + r, ty); ctx.lineTo(tx, ty + r); ctx.lineTo(tx - r, ty); ctx.fill();
      }
      ctx.restore();
      blit(ctx, img, x, y, flip ? ang - Math.PI : ang, flip);
      if (pale && !back && Math.floor(frame / 5) % 2) { ctx.fillStyle = P.pale; ctx.globalAlpha = .25; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    } else if (s.kind === "shard") {
      blit(ctx, featherSprite(beat, P.cloak, P.deadly, P.ink), x, y);
    } else if (s.kind === "wave") {
      blit(ctx, flameWaveSprite(beat, P.deadly, P.core, P.trim, P.ink), x, y - 2, 0, s.vx < 0);
    } else if (s.kind === "orb") {
      const armed = s.age > DARK_TUNING.orbs.orbit + s.tx * DARK_TUNING.orbs.gap;
      blit(ctx, spiritSprite(beat, P.deadly, P.shoot, P.core, P.ink), x, y + 2, 0, false, armed ? 1 : .7);
    } else if (s.kind === "ember") {
      blit(ctx, batSprite(beat, P.deadly, P.core, P.ink), x, y, 0, s.vx < 0);
    } else if (s.kind === "crow") {
      const warn = s.age >= DARK_TUNING.crows.lockAt && s.age < DARK_TUNING.crows.diveAt;
      const diving = s.age >= DARK_TUNING.crows.diveAt;
      const img = ravenSprite(diving ? 2 : beat, P.ink, P.cloakShade, warn && Math.floor(frame / 4) % 2 ? P.pale : P.eye, P.shoot, P.shoot, 2);
      const ang = diving ? Math.atan2(s.vy, s.vx) : 0; const flip = diving ? s.vx < 0 : s.vx < 0 || (s.tx / 256) < x;
      blit(ctx, img, x, y, diving ? (flip ? ang - Math.PI : ang) : 0, flip);
      if (warn) { ctx.strokeStyle = P.eye; ctx.globalAlpha = .45; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(s.tx / 256, s.ty / 256); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    }
  }
}

// ---------------------------------------------------------------- Phase 2: the dungeon
type Mood = "calm" | "worried" | "cheer" | "shake";
let mood: Mood = "calm"; let moodUntil = 0;
/** Prisoners react to the fight. Renderer-owned wall-clock state; the sim never reads it. */
export function darkPrisonerMood(next: Exclude<Mood, "calm">, ms = 700) {
  const now = performance.now();
  if (next === "cheer" && mood !== "calm" && mood !== "cheer" && now < moodUntil) return;
  mood = next; moodUntil = now + ms;
}
const CELLS = 10; // sprite cap: every playable character plus the two earlier bosses
function drawPrisoner(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, frame: number, reduced: boolean, original: HTMLCanvasElement | null) {
  const P = colors(); const active: Mood = performance.now() < moodUntil ? mood : "calm";
  const beat = Math.floor(frame / 30 + i * .37) % 2;
  let ox = 0, oy = beat;
  if (!reduced && active === "worried") ox = Math.floor(frame / 3 + i) % 2 ? 1 : -1;
  if (!reduced && active === "shake") { ox = Math.floor(frame / 2 + i) % 2 ? 1 : -1; oy = Math.floor(frame / 3 + i) % 2; }
  if (active === "cheer") oy = reduced ? -2 : Math.floor(frame / 5 + i) % 2 ? -4 : -1;
  const def = SKINS[i];
  if (def) {
    const img = getSkinCanvas(def, { st: "idle", ph: beat * 4 }) ?? original;
    if (img) ctx.drawImage(img, 0, 0, img.width, img.height, Math.round(x - img.width / 2 + ox), Math.round(y - img.height + oy), img.width, img.height);
    return;
  }
  const bx = x + ox, by = y + oy;
  if (i === SKINS.length) {
    // Khashmrita: round body and the famous nose.
    ctx.fillStyle = P.ink; ctx.fillRect(bx - 7, by - 19, 14, 19);
    ctx.fillStyle = P.candle; ctx.fillRect(bx - 6, by - 18, 12, 17);
    ctx.fillStyle = P.core; ctx.fillRect(bx + 1, by - 13, 8, 4);
    ctx.fillStyle = P.ink; ctx.fillRect(bx - 3, by - 15, 2, 2); ctx.fillRect(bx - 5, by - 1, 4, 1); ctx.fillRect(bx + 1, by - 1, 4, 1);
  } else {
    // Solatri: scarf and sunglasses.
    ctx.fillStyle = P.ink; ctx.fillRect(bx - 6, by - 20, 12, 20);
    ctx.fillStyle = P.metal; ctx.fillRect(bx - 5, by - 19, 10, 18);
    ctx.fillStyle = P.pale; ctx.fillRect(bx - 5, by - 12, 10, 4);
    ctx.fillStyle = P.ink; ctx.fillRect(bx - 5, by - 16, 10, 3);
    ctx.fillStyle = P.torch; ctx.fillRect(bx - 4, by - 16, 3, 1);
  }
  if (active === "worried") { ctx.fillStyle = P.water; ctx.fillRect(bx + 6, by - 20, 1, 3); }
}
function drawDungeon(ctx: CanvasRenderingContext2D, arena: FinaleArena, frame: number, reduced: boolean, original: HTMLCanvasElement | null) {
  const P = colors(); const W = arena.right - arena.left; const top = arena.floor - 260;
  const g = ctx.createLinearGradient(0, top, 0, arena.floor);
  g.addColorStop(0, P.dungeon); g.addColorStop(1, P.dungeonLow);
  ctx.fillStyle = P.dungeon; ctx.fillRect(arena.left - 40, top - 400, W + 80, 400);
  ctx.fillStyle = g; ctx.fillRect(arena.left - 40, top, W + 80, arena.floor - top + 40);
  // Cold brickwork.
  ctx.fillStyle = P.brickShade; ctx.globalAlpha = .5;
  for (let row = 0; row < 17; row++) {
    const y = arena.floor - 16 - row * 16; ctx.fillRect(arena.left, y, W, 1);
    for (let x = arena.left + (row % 2 ? 16 : 0); x < arena.right; x += 32) ctx.fillRect(x, y, 1, 16);
  }
  ctx.globalAlpha = 1;
  // Two rows of cells. Cartoon cages: everyone inside is worried but unharmed.
  for (let i = 0; i < CELLS; i++) {
    const cx = arena.left + 46 + (i % 5) * 89, cy = arena.floor - (i < 5 ? 122 : 46);
    ctx.fillStyle = P.brickShade; ctx.fillRect(cx - 24, cy - 40, 48, 42);
    ctx.fillStyle = P.void; ctx.fillRect(cx - 21, cy - 37, 42, 37);
    ctx.fillStyle = P.torch; ctx.globalAlpha = .07; ctx.fillRect(cx - 21, cy - 37, 42, 37); ctx.globalAlpha = 1;
    if (i < SKINS.length + 2) { ctx.globalAlpha = .85; drawPrisoner(ctx, i, cx, cy - 1, frame, reduced, original); ctx.globalAlpha = 1; }
    ctx.fillStyle = P.metalShade; for (let b = -18; b <= 18; b += 6) ctx.fillRect(cx + b, cy - 37, 1, 37);
    ctx.fillRect(cx - 21, cy - 20, 42, 1);
    ctx.fillStyle = P.brickLight; ctx.fillRect(cx - 24, cy - 41, 48, 2); ctx.fillRect(cx - 24, cy, 48, 2);
  }
  // Torches between the cells, hanging chains and dripping water.
  for (let i = 0; i < 4; i++) {
    const x = arena.left + 90 + i * 89, y = arena.floor - 150; const fl = reduced ? 0 : rnd(Math.floor(frame / 5) + i) * 2;
    ctx.fillStyle = P.torch; ctx.globalAlpha = .14; ctx.beginPath(); ctx.arc(x, y, 18 + fl, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = P.metalShade; ctx.fillRect(x - 1, y + 2, 3, 7);
    ctx.fillStyle = P.torch; ctx.fillRect(x - 2, y - 4 - fl, 5, 6 + fl); ctx.fillStyle = P.core; ctx.fillRect(x - 1, y - 1, 2, 3);
  }
  for (let i = 0; i < 6; i++) {
    const x = arena.left + 24 + i * 80, len = 34 + (i * 29) % 40; const sway = reduced ? 0 : Math.sin(frame / 50 + i * 2) * 2;
    for (let y = 0; y < len; y += 4) { ctx.fillStyle = (y >> 2) % 2 ? P.metal : P.metalShade; ctx.fillRect(Math.round(x + sway * y / len), top + 18 + y, 2, 3); }
    if (!reduced) {
      const fall = (frame * 2 + i * 67) % 260;
      ctx.fillStyle = P.water; ctx.globalAlpha = .7; ctx.fillRect(x + 31, top + 60 + fall, 1, 3); ctx.globalAlpha = 1;
    }
  }
}
function drawGrate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const P = colors();
  ctx.fillStyle = P.ink; ctx.fillRect(x - 1, y - 1, w + 2, 8);
  ctx.fillStyle = P.metalShade; ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = P.metal; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = P.ink; for (let i = 4; i < w - 2; i += 6) ctx.fillRect(x + i, y + 3, 2, 2);
}
function drawDungeonFloor(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number) {
  const P = colors(); const y = arena.floor; const T = DARK_TUNING;
  const pitL = segmentBounds(2).x, pitR = segmentBounds(5).x + T.segW;
  ctx.fillStyle = P.void; ctx.fillRect(arena.left, y, arena.right - arena.left, 34);
  ctx.fillStyle = P.spike;
  for (let x = pitL; x < pitR; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 32); ctx.lineTo(x + 4, y + 20); ctx.lineTo(x + 8, y + 32); ctx.fill(); }
  for (const [x, w] of [[arena.left, pitL - arena.left], [pitR, arena.right - pitR]] as const) {
    ctx.fillStyle = P.brickShade; ctx.fillRect(x, y, w, 34);
    ctx.fillStyle = P.brick; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = P.brickLight; ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = P.brickShade; for (let i = 16; i < w; i += 16) ctx.fillRect(x + i, y + 3, 1, 10);
  }
  const boxes = darkPlatformBoxes(d);
  // A: rail-mounted grate. B: a lift on two chains.
  ctx.fillStyle = P.metalShade; ctx.globalAlpha = .5; ctx.fillRect(T.platA.x, y + 7, T.platA.endX + T.platA.w - T.platA.x, 1); ctx.globalAlpha = 1;
  drawGrate(ctx, boxes.a.x, boxes.a.y, boxes.a.w);
  for (const cx of [boxes.b.x + 3, boxes.b.x + boxes.b.w - 5]) for (let cy = arena.floor - 250; cy < boxes.b.y; cy += 4) { ctx.fillStyle = (cy >> 2) % 2 ? P.metal : P.metalShade; ctx.fillRect(cx, cy, 2, 3); }
  drawGrate(ctx, boxes.b.x, boxes.b.y, boxes.b.w);
  // C: the crumble island.
  const I = boxes.island; const flick = d.crumble >= T.island.stable && boxes.islandSolid;
  if (boxes.islandSolid) {
    ctx.globalAlpha = flick && Math.floor(frame / 3) % 2 ? .45 : 1;
    ctx.fillStyle = P.ink; ctx.fillRect(I.x - 1, I.y - 1, I.w + 2, I.h + 2);
    ctx.fillStyle = P.brick; ctx.fillRect(I.x, I.y, I.w, I.h);
    ctx.fillStyle = P.brickLight; ctx.fillRect(I.x, I.y, I.w, 2);
    ctx.fillStyle = P.brickShade; ctx.fillRect(I.x + 6, I.y + I.h, I.w - 12, 4); ctx.fillRect(I.x + 14, I.y + I.h + 4, I.w - 28, 3);
    if (d.crumble > 0) { ctx.strokeStyle = P.ink; ctx.beginPath(); ctx.moveTo(I.x + 8, I.y + 1); ctx.lineTo(I.x + 16, I.y + 6); ctx.lineTo(I.x + 27, I.y + 2); ctx.lineTo(I.x + 38, I.y + 7); ctx.stroke(); }
    if (flick) { ctx.fillStyle = P.eye; ctx.fillRect(I.x, I.y - 2, I.w, 2); }
    ctx.globalAlpha = 1;
  } else {
    const back = T.island.stable + T.island.flicker + T.island.gone - d.crumble;
    ctx.strokeStyle = P.brickLight; ctx.globalAlpha = back < 40 ? .7 : .25; ctx.setLineDash([3, 3]); ctx.strokeRect(I.x + .5, I.y + .5, I.w - 1, I.h - 1); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
}
function drawDungeonHazards(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number, original: HTMLCanvasElement | null) {
  const P = colors(); const T = DARK_TUNING; const blink = Math.floor(frame / 5) % 2;
  const chainInk: AttackInk = { ink: P.ink, body: P.metalShade, shade: P.void, edge: P.metal, glow: P.deadly, core: P.core };
  // B1: a wall seal and a lane of ghost links, followed by the physical hooked chains.
  for (const chain of darkChains(arena, d)) {
    const b = chain.box; const wallX = chain.dir > 0 ? arena.left + 5 : arena.right - 5;
    if (!chain.active) {
      blit(ctx, summonRuneSprite(frame, P.eye, P.core, P.ink), wallX, b.y + b.h / 2, 0, false, blink ? .95 : .55);
      for (let x = arena.left + 16; x < arena.right; x += 24) blit(ctx, summonRuneSprite(frame + x, P.metal, P.eye, P.ink), x, b.y + b.h / 2, 0, false, .09);
      continue;
    }
    drawChainAttack(ctx, b, chain.dir, frame, chainInk);
  }
  // B4: arched, riveted cages with hooks, padlocks and pointed feet.
  const cageInk: AttackInk = { ink: P.ink, body: P.metalShade, shade: P.void, edge: P.metal, glow: P.trim, core: P.eye };
  for (const c of d.cages) {
    const b = cageBox(arena, c); const baseY = b.state === "marker" ? b.y + 160 : b.y;
    if (b.state === "marker") {
      drawGroundRune(ctx, b.x + 8, baseY + 32, frame + c.col, P.eye, P.core, P.ink, blink ? .9 : .5);
      for (let yy = baseY - 112; yy < baseY + 16; yy += 24) blit(ctx, summonRuneSprite(frame + yy, P.metal, P.eye, P.ink), b.x + 8, yy, 0, false, .1);
      continue;
    }
    const wobble = b.state === "falling" ? Math.sin(frame / 3 + c.col) * .035 : 0;
    if (b.state === "solid" && c.t > T.cages.marker + T.cages.fall + T.cages.solid - 30 && blink) ctx.globalAlpha = .55;
    blit(ctx, cageSprite(frame + c.col, cageInk), b.x + 8, b.y + 17, wobble); ctx.globalAlpha = 1;
  }
  // B5: horned ghost-fires follow the same swept path as the collision samples.
  const D = T.dash; const points = dashPoints(d);
  const flameInk: AttackInk = { ink: P.ink, body: P.deadly, shade: P.cloakShade, edge: P.trim, glow: P.flame, core: P.core };
  if (d.attack === "dash" && d.t <= D.telegraph) points.forEach((pt, i) => {
    const next = points[Math.min(points.length - 1, i + 1)] ?? pt; const prev = points[Math.max(0, i - 1)] ?? pt;
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    blit(ctx, dashFlameSprite(frame + i, flameInk), pt.x, pt.y, angle, false, blink ? .48 : .24);
  });
  if (d.flameT > 0) {
    const fade = d.flameT < 12 ? d.flameT / 12 : 1;
    points.forEach((pt, i) => {
      const next = points[Math.min(points.length - 1, i + 1)] ?? pt; const prev = points[Math.max(0, i - 1)] ?? pt;
      const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
      blit(ctx, dashFlameSprite(frame + i, flameInk), pt.x, pt.y, angle, false, fade);
    });
  }
  // B3/C3: the echo preserves the hero's real silhouette instead of a box-shaped dummy.
  const echoInk: AttackInk = { ink: P.ink, body: P.clone, shade: P.void, edge: P.trimLight, glow: P.trim, core: P.eye };
  for (const c of d.clones) {
    const at = clonePosition(d, c); if (!at) continue;
    const x = Math.round(at.x / 256), y = Math.round(at.y / 256); const E = T.echo;
    const alpha = c.age > E.life - 40 && blink ? .4 : .9;
    drawEchoClone(ctx, original, x, y, frame + c.delay, echoInk, Math.min(1, c.age / E.fade), alpha);
  }
}
const TAUNTS_P2 = ["لسا واقف؟", "الأرض تخونك…", "اسمع صدى خطواتك.", "هم يتفرجون عليك.", "تعبت؟ أنا لا."] as const;
function drawDungeonArena(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number, reduced: boolean, original: HTMLCanvasElement | null) {
  const P = colors(); const T = DARK_TUNING;
  ctx.save();
  drawDungeon(ctx, arena, frame, reduced, original);
  drawPhaseScenery(ctx, 1, frame, reduced, arena.floor);
  drawArenaAmbience(ctx, 1, frame, reduced, arena.floor);
  drawDungeonFloor(ctx, arena, d, frame);
  drawDungeonHazards(ctx, arena, d, frame, original);
  if (!d.cleared) {
    const bx = Math.round(d.x / 256), by = Math.round(d.y / 256) + (reduced || d.attack === "lazy" ? 0 : Math.round(Math.sin(frame / 14) * 1.5));
    const pose = poseOf(d); const tatter = tatterStage(d);
    // Mist trailing below the hovering cloak.
    ctx.fillStyle = P.cloakShade;
    for (let i = 0; i < 3; i++) { ctx.globalAlpha = .28 - i * .08; ctx.beginPath(); ctx.ellipse(bx - d.facing * i * 2, by + 3 + i * 5, 9 - i * 2, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (pose === "dash" && !reduced) {
      // Afterimages along the dash.
      const img = veiledSprite("dash", 0, P.trim, tatter);
      for (let i = 1; i <= 3; i++) {
        const k = i / T.dash.frames * 1.6;
        ctx.globalAlpha = .3 - i * .07; ctx.save(); ctx.translate(bx - (d.dashX1 - d.dashX0) / 256 * k, by - (d.dashY1 - d.dashY0) / 256 * k); ctx.scale(d.facing, 1);
        ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    if (d.attack === "nova" && d.t < T.nova.travel) {
      const k = d.t / T.nova.travel;
      // Fire bats gather into a rotating summoning crown before the two radial bursts.
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + frame * .035, r = 32 - k * 18;
        blit(ctx, batSprite(frame + i, P.deadly, P.core, P.ink), bx + Math.cos(a) * r, by - 13 + Math.sin(a) * r, a + Math.PI / 2, false, .35 + k * .6);
      }
      blit(ctx, summonRuneSprite(frame, P.eye, P.core, P.ink), bx, by - 13, frame * .02, false, .5 + k * .4);
    }
    if (d.attack === "echo" && d.t < T.echo.telegraph) {
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 - frame * .025, r = 12 + d.t * .45;
        blit(ctx, summonRuneSprite(frame + i, P.trimLight, P.eye, P.ink), bx + Math.cos(a) * r, by - 13 + Math.sin(a) * r * .55, -a, false, .65);
      }
    }
    if (!reduced) drawVeilWind(ctx, bx, by, d.facing, frame, pose, 1);
    const img = veiledSprite(pose, reduced ? 0 : frame, d.hitFlash > 6 ? "#fff" : undefined, tatter);
    drawFlight(ctx, bx, by, d.facing, frame, veiledMotion(pose), reduced, arena.floor);
    drawBossBody(ctx, img, bx, by, d.facing, frame, { motion: veiledMotion(pose), reduced, rage: tatter >= 3 ? 1 : .5 });
    drawMoveFx(ctx, bx, by, d.facing, frame, veiledMotion(pose), reduced, arena.floor);
    if (d.landing === 0 && d.attack === "lazy") drawTaunt(ctx, bx, by - VEILED_H * 1.45 - 6, d.cycleIndex, TAUNTS_P2);
  }
  drawShots(ctx, d, frame);
  ctx.restore();
}


// ---------------------------------------------------------------- Phase 3: the Abyss
function revealedPose(d: DarkState): RevealedPose {
  const T = DARK_TUNING;
  if (d.attack === "stun") return "stun";
  if (d.attack === "lazy" || d.attack === "idle") return "lazy";
  if (d.attack === "combo") {
    const lt = (d.t - 1) % T.combo.rep + 1;
    if (d.t > 3 * T.combo.rep) return d.t < 3 * T.combo.rep + T.combo.slamCrouch ? "crouch" : "slam";
    return lt <= T.combo.telegraph ? "crouch" : lt <= T.combo.telegraph + T.combo.frames ? "dash" : "idle";
  }
  if (d.attack === "meteor" || d.attack === "beam" || d.attack === "blacksun" || d.attack === "hellfire" || d.attack === "storm") return d.t < 40 || d.attack === "blacksun" ? "cast" : "air";
  return "idle";
}
function drawAbyss(ctx: CanvasRenderingContext2D, arena: FinaleArena, frame: number, reduced: boolean, dark = 0) {
  const P = colors(); const W = arena.right - arena.left; const top = arena.floor - 260;
  const g = ctx.createLinearGradient(0, top, 0, arena.floor);
  g.addColorStop(0, P.abyss); g.addColorStop(1, P.abyssLow);
  ctx.fillStyle = P.abyss; ctx.fillRect(arena.left - 40, top - 400, W + 80, 400);
  ctx.fillStyle = g; ctx.fillRect(arena.left - 40, top, W + 80, arena.floor - top + 40);
  // Red sky split by glowing cracks; heat wobble on the far layers.
  const wob = (y: number) => (reduced ? 0 : Math.sin(frame / 11 + y / 9) * 1.2);
  ctx.strokeStyle = P.crack; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = .35 + (reduced ? 0 : Math.sin(frame / 40 + i) * .15);
    let x = arena.left + 30 + i * 96, y = top + 4; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd(i * 13 + k) - .5) * 30; y += 14 + rnd(i * 7 + k) * 10; ctx.lineTo(x + wob(y), y); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Distant basalt spires.
  ctx.fillStyle = P.basaltShade;
  for (let i = 0; i < 9; i++) {
    const x = arena.left - 20 + i * 58, hgt = 50 + rnd(i * 3.3) * 70;
    ctx.beginPath(); ctx.moveTo(x + wob(i * 20), arena.floor); ctx.lineTo(x + 14 + wob(i * 20 + 5), arena.floor - hgt); ctx.lineTo(x + 30, arena.floor); ctx.fill();
  }
  // Chains hanging into the dark.
  for (let i = 0; i < 5; i++) {
    const x = arena.left + 60 + i * 90, len = 40 + (i * 37) % 60; const sway = reduced ? 0 : Math.sin(frame / 60 + i * 2) * 2;
    for (let y = 0; y < len; y += 4) { ctx.fillStyle = (y >> 2) % 2 ? P.basaltLight : P.basaltShade; ctx.fillRect(Math.round(x + sway * y / len), top + 6 + y, 2, 3); }
  }
  // Embers rising.
  if (!reduced) for (let i = 0; i < 26; i++) {
    const x = arena.left + rnd(i * 2.7) * W + Math.sin(frame / 30 + i) * 6, y = arena.floor - ((frame * (.4 + rnd(i) * .6) + i * 41) % 250);
    ctx.fillStyle = i % 3 ? P.lava : P.lavaLight; ctx.globalAlpha = .7; ctx.fillRect(Math.round(x), Math.round(y), 1, 1 + (i % 2));
  }
  ctx.globalAlpha = 1;
  if (dark > 0) { ctx.fillStyle = P.void; ctx.globalAlpha = dark; ctx.fillRect(arena.left - 40, top - 400, W + 80, 700); ctx.globalAlpha = 1; }
}
function drawBasalt(ctx: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }) {
  const P = colors();
  ctx.fillStyle = P.ink; ctx.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
  ctx.fillStyle = P.basalt; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = P.basaltLight; ctx.fillRect(b.x, b.y, b.w, 2);
  ctx.fillStyle = P.crack; ctx.globalAlpha = .6; for (let i = 7; i < b.w - 3; i += 11) ctx.fillRect(b.x + i, b.y + 3, 1, b.h - 4); ctx.globalAlpha = 1;
  ctx.fillStyle = P.basaltShade; ctx.fillRect(b.x + 4, b.y + b.h, b.w - 8, 4); ctx.fillRect(b.x + 10, b.y + b.h + 4, Math.max(0, b.w - 20), 3);
}
function drawAbyssFloor(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number, reduced: boolean) {
  const P = colors(); const y = arena.floor;
  // Lava under the whole arena.
  ctx.fillStyle = P.lava; ctx.fillRect(arena.left, y, arena.right - arena.left, 34);
  ctx.fillStyle = P.lavaLight; for (let x = arena.left; x < arena.right; x += 12) ctx.fillRect(x + (reduced ? 0 : Math.floor(frame / 8) % 6), y + 18 + (x % 3), 5, 1);
  const tile = (x: number, w: number) => {
    ctx.fillStyle = P.basaltShade; ctx.fillRect(x, y, w, 16);
    ctx.fillStyle = P.basalt; ctx.fillRect(x + 1, y + 1, w - 2, 12);
    ctx.fillStyle = P.basaltLight; ctx.fillRect(x + 1, y + 1, w - 2, 2);
    ctx.fillStyle = P.crack; ctx.globalAlpha = .45; for (let i = 9; i < w; i += 16) ctx.fillRect(x + i, y + 4, 1, 8); ctx.globalAlpha = 1;
  };
  tile(arena.left, DARK_TUNING.segX0 - arena.left);
  const endX = DARK_TUNING.segX0 + DARK_TUNING.segW * DARK_TUNING.segCount; tile(endX, arena.right - endX);
  for (let i = 0; i < DARK_TUNING.segCount; i++) if (d.segMask & (1 << i)) { const b = segmentBounds(i); tile(b.x, b.w); }
  // Platforms: two low steps, three high islands.
  for (const b of darkAbyssBoxes(d)) drawBasalt(ctx, b);
  // The tide.
  const tide = darkTide(d);
  const lavaInk: AttackInk = { ink: P.ink, body: P.lava, shade: P.basaltShade, edge: P.crack, glow: P.lavaLight, core: P.core };
  if (tide.stage === "rumble") {
    const blink = Math.floor(frame / 6) % 2;
    // A row of eruption seals and ghost flames shows both the floor and the future tide height.
    for (let x = arena.left + 10; x < arena.right; x += 32) {
      drawGroundRune(ctx, x, y, frame + x, P.lava, P.lavaLight, P.ink, blink ? .85 : .45);
      blit(ctx, geyserSprite(frame + x, 16, lavaInk), x, y - DARK_TUNING.tide.top + 8, 0, false, .12);
    }
    ctx.strokeStyle = P.lavaLight; ctx.globalAlpha = .4; ctx.setLineDash([2, 5]); ctx.beginPath();
    for (let x = arena.left; x <= arena.right; x += 8) { const yy = y - DARK_TUNING.tide.top + Math.sin(x * .3 + frame / 5) * 2; if (x === arena.left) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  if (tide.height > 0) {
    const ty = y - tide.height;
    ctx.fillStyle = P.lava; ctx.globalAlpha = .92; ctx.fillRect(arena.left, ty, arena.right - arena.left, tide.height); ctx.globalAlpha = 1;
    for (let x = arena.left + 8; x < arena.right; x += 18) {
      const h = 10 + (reduced ? 0 : Math.round(Math.sin(frame / 5 + x) * 4));
      blit(ctx, geyserSprite(frame + x, h, lavaInk), x, ty - h / 2 + 2, 0, false, .9);
    }
  }
}
function drawAbyssHazards(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number) {
  const P = colors(); const T = DARK_TUNING; const blink = Math.floor(frame / 5) % 2;
  const fireInk: AttackInk = { ink: P.ink, body: P.lava, shade: P.basaltShade, edge: P.crack, glow: P.lavaLight, core: P.core };
  for (const s of d.shots) {
    if (s.kind === "geyser") {
      const b = geyserBox(arena, s);
      if (s.age <= T.hellfire.marker) {
        drawGroundRune(ctx, b.x + 8, arena.floor, frame + s.tx, P.lava, P.lavaLight, P.ink, blink ? .95 : .55);
        for (let yy = arena.floor - 16; yy > b.y; yy -= 16) blit(ctx, summonRuneSprite(frame + yy, P.lava, P.lavaLight, P.ink), b.x + 8, yy, 0, false, .1);
      } else {
        const k = Math.min(1, (s.age - T.hellfire.marker) / 4); const hh = Math.max(8, b.h * k);
        ctx.drawImage(geyserSprite(frame + s.tx, hh, fireInk), b.x - 1, arena.floor - hh);
      }
    } else if (s.kind === "meteor") {
      const tx = s.tx / 256, ty = s.ty / 256; const M = T.meteor;
      if (s.age < M.marker) {
        drawGroundRune(ctx, tx, ty, frame, P.lava, P.lavaLight, P.ink, blink ? .95 : .55);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4 + frame * .015, rr = M.radius * (.8 + .2 * Math.sin(frame / 7 + i));
          blit(ctx, summonRuneSprite(frame + i, P.crack, P.core, P.ink), tx + Math.cos(a) * rr, ty + Math.sin(a) * rr * .18, 0, false, .45);
        }
        const my = s.y / 256;
        blit(ctx, dashFlameSprite(frame, fireInk), tx, my - 15, Math.PI / 2, false, .5);
        blit(ctx, meteorSprite(frame + s.age, fireInk), tx, my, s.age * .055);
      } else {
        blit(ctx, meteorBlastSprite(frame + s.age, fireInk), tx, ty - 12, 0, false, .95);
      }
    }
  }
  // C5: a living column of void fire with torn edges, runes and faces trapped inside.
  const beam = beamBox(arena, d);
  const beamInk: AttackInk = { ink: P.sun, body: P.trim, shade: P.cloakShade, edge: P.trimLight, glow: P.eye, core: P.core };
  if (beam) {
    const bx = beam.x + beam.w / 2;
    if (!beam.active) {
      ctx.strokeStyle = P.eye; ctx.globalAlpha = blink ? .65 : .3; ctx.beginPath(); ctx.moveTo(bx, beam.y);
      for (let y = beam.y; y < beam.y + beam.h; y += 10) ctx.lineTo(bx + (y % 20 ? 2 : -2), y);
      ctx.stroke(); ctx.globalAlpha = 1;
      for (let y = beam.y + 9; y < beam.y + beam.h; y += 22) blit(ctx, summonRuneSprite(frame + y, P.eye, P.core, P.ink), bx, y, 0, false, blink ? .65 : .3);
    } else ctx.drawImage(voidBeamSprite(frame, beam.h, beamInk), beam.x - 2, beam.y);
  }
  // C7: a total eclipse with a serrated corona, orbiting seals and three faceted crystals.
  if (d.attack === "blacksun") {
    const S = T.blackSun; const k = Math.min(1, d.t / S.charge);
    const sunInk: AttackInk = { ink: P.sun, body: P.trim, shade: P.cloakShade, edge: P.crack, glow: P.lava, core: P.lavaLight };
    if (d.t < S.charge) {
      const r = 8 + k * 26;
      blit(ctx, blackSunSprite(frame, r, sunInk), S.x, S.y);
      // Feathers and burning shards spiral into the eclipse.
      for (let i = 0; i < 16; i++) {
        const a = i * .39 + frame * .03, dist = 80 - ((frame * 1.5 + i * 23) % 70);
        const x = S.x + Math.cos(a) * (r + dist), y = S.y + Math.sin(a) * (r + dist);
        blit(ctx, featherSprite(frame + i, i % 2 ? P.lava : P.trimLight, P.crack, P.ink), x, y, a, false, .75);
      }
      const crystalInk: AttackInk = { ink: P.ink, body: P.crystal, shade: P.cloakShade, edge: P.shoot, glow: P.trimLight, core: P.pale };
      for (let i = 0; i < 3; i++) {
        if (!(d.crystals & (1 << i))) continue;
        const b = crystalBox(i); const cx = b.x + b.w / 2, cy = b.y + b.h / 2 + Math.round(Math.sin(frame / 15 + i) * 2);
        ctx.strokeStyle = P.crystal; ctx.globalAlpha = .35; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(S.x, S.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        blit(ctx, sunCrystalSprite(frame + i * 2, crystalInk), cx, cy);
      }
      // Rune countdown: each extinguished tooth makes the remaining charge readable.
      for (let i = 0; i < 24; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 12; const live = i / 24 < 1 - k;
        ctx.fillStyle = live ? P.lavaLight : P.basaltShade; ctx.globalAlpha = live ? .9 : .3;
        ctx.save(); ctx.translate(S.x + Math.cos(a) * 43, S.y + Math.sin(a) * 43); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(0, 2); ctx.lineTo(-3, 0); ctx.lineTo(0, -2); ctx.fill(); ctx.restore();
      }
      ctx.globalAlpha = 1;
    } else if (d.t < S.charge + 20) {
      ctx.fillStyle = P.pale; ctx.globalAlpha = 1 - (d.t - S.charge) / 20; ctx.fillRect(arena.left, arena.floor - 260, arena.right - arena.left, 260); ctx.globalAlpha = 1;
    }
  }
}
const TAUNTS_P3 = ["احترق معي!", "هذا وجهك الحقيقي.", "ما في مكان تهرب له.", "النار تعرف اسمي.", "يلا… قوم!"] as const;
function drawAbyssArena(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number, reduced: boolean, original: HTMLCanvasElement | null) {
  const P = colors(); const T = DARK_TUNING;
  const sun = d.attack === "blacksun" && d.t < T.blackSun.charge ? Math.min(.55, d.t / T.blackSun.charge * .7) : 0;
  ctx.save();
  drawAbyss(ctx, arena, frame, reduced, sun);
  drawPhaseScenery(ctx, 2, frame, reduced, arena.floor);
  drawArenaAmbience(ctx, 2, frame, reduced, arena.floor);
  drawAbyssFloor(ctx, arena, d, frame, reduced);
  drawDungeonHazards(ctx, arena, d, frame, original); // echo clones share the dungeon painter
  drawAbyssHazards(ctx, arena, d, frame);
  if (!d.cleared) {
    const bx = Math.round(d.x / 256), by = Math.round(d.y / 256);
    const pose = revealedPose(d);
    // Dark mist aura and the berserk flame around him.
    ctx.fillStyle = P.cloakShade;
    for (let i = 0; i < 3; i++) { ctx.globalAlpha = .3 - i * .08; ctx.beginPath(); ctx.ellipse(bx, by - 14, 13 + i * 4 + (reduced ? 0 : Math.sin(frame / 8 + i)), 18 + i * 3, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (pose === "dash" && !reduced) {
      const img = revealedSprite("dash", 0, P.trim);
      for (let i = 1; i <= 3; i++) { ctx.globalAlpha = .32 - i * .08; ctx.save(); ctx.translate(bx - d.facing * i * 9, by); ctx.scale(d.facing, 1); ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore(); }
      ctx.globalAlpha = 1;
    }
    // Combo telegraph: three spectral claw paths and a seal at the locked destination.
    if (d.attack === "combo" && d.t <= 3 * T.combo.rep) {
      const lt = (d.t - 1) % T.combo.rep + 1;
      if (lt <= T.combo.telegraph) {
        const tx = d.targetX / 256, dir = tx >= bx ? 1 : -1;
        const comboInk: AttackInk = { ink: P.ink, body: P.deadly, shade: P.cloakShade, edge: P.eye, glow: P.lava, core: P.lavaLight };
        drawShadowSlash(ctx, { x: Math.min(bx, tx), y: arena.floor - 24, w: Math.max(4, Math.abs(tx - bx)), h: 24 }, dir, frame, comboInk, true);
        drawGroundRune(ctx, tx, arena.floor, frame, P.eye, P.lavaLight, P.ink, Math.floor(frame / 3) % 2 ? .9 : .5);
      }
    }
    // Three echo seals unfold before the storm borrows the player's earlier movement.
    if (d.attack === "storm" && d.t < T.storm.telegraph) for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + frame * .03, r = 24 + d.t * .6;
      blit(ctx, summonRuneSprite(frame + i, P.crystal, P.eye, P.ink), bx + Math.cos(a) * r, by - 18 + Math.sin(a) * r * .5, a, false, .75);
    }
    // The combo's final slam uses the same jagged impact crown as the palace slam, now molten.
    if (d.attack === "combo" && d.t >= 3 * T.combo.rep + T.combo.slamCrouch - 2 && d.t <= 3 * T.combo.rep + T.combo.slamCrouch + 12) {
      const impactInk: AttackInk = { ink: P.ink, body: P.lava, shade: P.basaltShade, edge: P.crack, glow: P.lavaLight, core: P.core };
      blit(ctx, meteorBlastSprite(frame, impactInk), bx, arena.floor - 12);
    }
    if (!reduced) drawRevealedWind(ctx, bx, by, d.facing, frame, pose);
    const img = revealedSprite(pose, reduced ? 0 : frame, d.hitFlash > 6 ? "#fff" : undefined);
    drawFlight(ctx, bx, by, d.facing, frame, revealedMotion(pose, d.attack), reduced, arena.floor);
    drawBossBody(ctx, img, bx, by, d.facing, frame, { motion: revealedMotion(pose, d.attack), reduced, rage: 1 });
    drawMoveFx(ctx, bx, by, d.facing, frame, revealedMotion(pose, d.attack), reduced, arena.floor);
    // A small ember detaches from the burning eye and curls upward.
    if (!reduced) {
      const ex = bx - d.facing * 4, ey = by - 26 - (frame % 6); ctx.fillStyle = P.eye; ctx.globalAlpha = .55;
      ctx.beginPath(); ctx.moveTo(ex, ey - 2); ctx.lineTo(ex + 2, ey); ctx.lineTo(ex, ey + 2); ctx.lineTo(ex - 1, ey); ctx.fill(); ctx.globalAlpha = 1;
    }
    // C6: eight mirrored blades orbit a cracked inner seal; ranged shots visibly ricochet from it.
    if (d.attack === "mirror" && d.t < T.mirror.frames) {
      const mirrorInk: AttackInk = { ink: P.ink, body: P.trim, shade: P.clone, edge: P.trimLight, glow: P.crystal, core: P.shoot };
      blit(ctx, mirrorShieldSprite(frame, mirrorInk), bx, by - 14, 0, false, .65 + (Math.floor(frame / 4) % 2) * .25);
    }
    if (d.attack === "stun") for (let i = 0; i < 3; i++) {
      const a = frame / 10 + i * 2.1;
      blit(ctx, summonRuneSprite(frame + i, P.shoot, P.trimLight, P.ink), bx + Math.cos(a) * 10, by - 36 + Math.sin(a) * 3, a, false, .8);
    }
    if (d.landing === 0 && d.attack === "lazy") drawTaunt(ctx, bx, by - VEILED_H * 1.45 - 6, d.cycleIndex, TAUNTS_P3);
  }
  drawShots(ctx, d, frame);
  ctx.restore();
}

export function drawDarkArena(ctx: CanvasRenderingContext2D, arena: FinaleArena, d: DarkState, frame: number, reduced = false, original: HTMLCanvasElement | null = null) {
  if (d.phase === 1) { drawDungeonArena(ctx, arena, d, frame, reduced, original); return; }
  if (d.phase === 2) { drawAbyssArena(ctx, arena, d, frame, reduced, original); return; }
  const P = colors(); const T = DARK_TUNING;
  ctx.save();
  drawPalace(ctx, arena, frame, reduced);
  drawPhaseScenery(ctx, 0, frame, reduced, arena.floor);
  drawArenaAmbience(ctx, 0, frame, reduced, arena.floor);
  drawFloor(ctx, arena, d, frame);
  drawPillars(ctx, arena, d, frame);
  // Shadow-step seal and three etched claw paths preview the real slash box.
  const warn = darkSlashBox(d, true);
  const slashInk: AttackInk = { ink: P.ink, body: P.trim, shade: P.cloakShade, edge: P.trimLight, glow: P.eye, core: P.pale };
  if (d.attack === "slash" && d.t >= T.slash.vanish && d.t < T.slash.vanish + T.slash.ripple && warn) {
    const tx = d.targetX / 256; const k = (d.t - T.slash.vanish) / T.slash.ripple;
    drawGroundRune(ctx, tx, arena.floor, frame, P.trim, P.eye, P.ink, .5 + k * .4);
    drawShadowSlash(ctx, warn, d.facing, frame, slashInk, true);
  }
  // Slam target: a broken summoning column and a large seal under the locked segment.
  if (d.attack === "slam" && d.t < T.slam.crouch + T.slam.air) {
    const tx = d.targetX / 256;
    drawGroundRune(ctx, tx, arena.floor, frame, P.eye, P.core, P.ink, .85);
    for (let yy = arena.floor - 18; yy > arena.floor - 120; yy -= 22) blit(ctx, summonRuneSprite(frame + yy, P.eye, P.core, P.ink), tx, yy, 0, false, .14);
  }
  // The landing crown blooms under the boss while both flame waves leave his feet.
  if (d.attack === "slam" && d.t >= T.slam.crouch + T.slam.air - 2 && d.t <= T.slam.crouch + T.slam.air + 12) {
    const impactInk: AttackInk = { ink: P.ink, body: P.deadly, shade: P.stoneShade, edge: P.trim, glow: P.eye, core: P.core };
    blit(ctx, meteorBlastSprite(frame, impactInk), d.x / 256, arena.floor - 12);
  }
  // Boss.
  if (!d.cleared) {
    const vanished = d.attack === "slash" && d.t < T.slash.vanish + T.slash.ripple;
    const fade = d.attack === "slash" && d.t < T.slash.vanish ? 1 - d.t / T.slash.vanish : vanished ? 0 : 1;
    const bx = Math.round(d.x / 256), by = Math.round(d.y / 256);
    // Mist pooling under him (also hides floating over a missing segment).
    ctx.fillStyle = P.cloakShade; ctx.globalAlpha = .45 * fade; ctx.beginPath(); ctx.ellipse(bx, arena.floor - 1, 14, 3, 0, 0, Math.PI * 2); ctx.fill();
    if (fade > 0) {
      const pose = poseOf(d);
      if (!reduced) drawVeilWind(ctx, bx, by, d.facing, frame, pose, fade);
      const img = veiledSprite(pose, reduced ? 0 : frame, d.hitFlash > 6 ? "#fff" : undefined, tatterStage(d));
      drawFlight(ctx, bx, by, d.facing, frame, veiledMotion(pose), reduced, arena.floor, fade);
      drawBossBody(ctx, img, bx, by, d.facing, frame, { motion: veiledMotion(pose), alpha: fade, reduced, rage: tatterStage(d) * .3 });
      drawMoveFx(ctx, bx, by, d.facing, frame, veiledMotion(pose), reduced, arena.floor);
      if (pose === "slash") {
        const box = darkSlashBox(d);
        if (box) {
          drawShadowSlash(ctx, box, d.facing, frame, slashInk);
          // Torn feathers kicked off by the claw wave.
          for (let i = 0; i < 4; i++) blit(ctx, featherSprite(frame + i, P.trimLight, P.eye, P.ink), box.x + 8 + i * 11, box.y + 5 + (i % 2) * 18, i * .5, false, .65);
        }
      }
    }
    // Lazy-stance taunt.
    if (d.attack === "lazy") drawTaunt(ctx, bx, by - VEILED_H * 1.45 - 6, d.cycleIndex);
  }
  drawShots(ctx, d, frame);
  ctx.restore();
}

const TAUNTS = ["تعبت؟", "خذ راحتك…", "هذا كل اللي عندك؟", "ههه… ببطء.", "أنا مو مستعجل."] as const;
function drawTaunt(ctx: CanvasRenderingContext2D, x: number, y: number, i: number, list: readonly string[] = TAUNTS) {
  const P = colors(); const text = list[i % list.length] ?? "";
  ctx.font = "bold 8px Cairo, sans-serif"; ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = P.pale; ctx.fillRect(Math.round(x - w / 2), y - 7, Math.round(w), 13); ctx.fillRect(x - 2, y + 6, 4, 3);
  ctx.fillStyle = P.ink; ctx.fillText(text, x, y);
}

export function drawDarkHud(ctx: CanvasRenderingContext2D, d: DarkState, frame: number, width = 480) {
  if (!d.started || d.cleared) return;
  const P = colors(); const cx = width / 2; ctx.save();
  ctx.fillStyle = P.ink; ctx.globalAlpha = .88; ctx.fillRect(cx - 130, 8, 260, 36); ctx.globalAlpha = 1;
  ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.font = "bold 11px Cairo, sans-serif";
  // Mystery name plate: an occasional glitch offset.
  // The dungeon tears at the name too: the letters glitch more often and one of them is swapped.
  const glitch = Math.floor(frame / 9) % (d.phase >= 1 ? 4 : 11) === 0;
  const letters = ["م", "ج", "ه", "و", "ل"]; if (d.phase >= 1 && glitch) letters[Math.floor(frame / 9) % 5] = "؟";
  const plate = d.phase >= 2 ? "اكس دريم الأسود" : `؟؟؟ ${letters.join("")}`;
  if (glitch) { ctx.fillStyle = P.eye; ctx.fillText(plate, cx + 1, 21); }
  ctx.fillStyle = P.pale; ctx.fillText(plate, cx - (glitch ? 1 : 0), 20);
  ctx.font = "bold 8px Cairo, sans-serif"; ctx.fillStyle = P.trimLight; ctx.fillText(d.phase >= 2 ? "الهاوية" : d.phase >= 1 ? "الظل · الزنزانة" : "القصر", cx + 96, 20); ctx.font = "bold 11px Cairo, sans-serif";
  if (d.phase >= 1 && (d.flawlessMask & (1 << (d.phase - 1))) && d.phaseFrame < 170) { ctx.fillStyle = P.candle; ctx.fillText("طور بلا ضربة!", cx, 58); }
  const barX = cx - 116, barW = 232; const total = DARK_TUNING.phaseHp[0] ?? 420;
  ctx.fillStyle = P.stoneShade; ctx.fillRect(barX, 29, barW, 6);
  ctx.fillStyle = d.attack === "lazy" ? P.candle : P.trim; ctx.fillRect(barX + barW - Math.ceil(barW * d.hp / total), 29, Math.ceil(barW * d.hp / total), 6);
  ctx.fillStyle = P.pale; for (const mark of [280, 140]) ctx.fillRect(barX + barW - Math.round(barW * mark / total), 27, 1, 10);
  if (d.attack === "lazy") { ctx.font = "bold 8px Cairo, sans-serif"; ctx.fillStyle = P.candle; ctx.fillText("ضرر ×٢", cx, 42); }
  if (d.attack === "stun") { ctx.font = "bold 8px Cairo, sans-serif"; ctx.fillStyle = P.shoot; ctx.fillText("مذهول · ضرر ×٣", cx, 42); }
  if (d.phase === 2) {
    ctx.font = "bold 8px Cairo, sans-serif";
    if (d.attack === "mirror" && d.t < DARK_TUNING.mirror.frames) { ctx.fillStyle = P.trimLight; ctx.fillText("درع المرآة — اضرب من قريب!", cx, 70); }
    if (d.attack === "blacksun" && d.t < DARK_TUNING.blackSun.charge) { ctx.fillStyle = P.crystal; ctx.fillText("اكسر البلورات الثلاث!", cx, 70); }
    // Tide indicator.
    const tide = darkTide(d); const warn = tide.stage === "rumble" || tide.stage === "high";
    ctx.fillStyle = P.ink; ctx.globalAlpha = .8; ctx.fillRect(width - 78, 48, 66, 14); ctx.globalAlpha = 1;
    ctx.fillStyle = warn && Math.floor(frame / 8) % 2 ? P.lavaLight : warn ? P.lava : P.basaltLight;
    ctx.fillText(tide.stage === "rumble" ? "الحمم تصعد!" : tide.stage === "high" ? "اطلع فوق!" : "المد هادئ", width - 45, 58);
  }
  for (let i = 0; i < DARK_TUNING.playerHealth; i++) {
    ctx.fillStyle = i < d.playerHp ? P.eye : P.stoneShade;
    const hx = 25 + i * 14;
    ctx.beginPath(); ctx.moveTo(hx, 54); ctx.lineTo(hx - 6, 47); ctx.arc(hx - 3, 46, 3, Math.PI, 0); ctx.arc(hx + 3, 46, 3, Math.PI, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []; let line = "";
  for (const word of text.split(" ")) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > max && line) { lines.push(line); line = word; } else line = next; }
  if (line) lines.push(line); return lines;
}
const mod = (v: number, m: number) => ((v % m) + m) % m;
/** The fall between arenas: brick walls rushing upward, debris, both figures in slow motion, then the dungeon rises. */
function drawFallShaft(ctx: CanvasRenderingContext2D, u: number, frame: number, reduced: boolean, original: HTMLCanvasElement, tatter: number) {
  const P = colors(); const scroll = reduced ? 0 : frame * 9;
  ctx.fillStyle = P.dungeon; ctx.fillRect(0, 30, 480, 170);
  ctx.fillStyle = P.skyLow; ctx.globalAlpha = (1 - u) * .55; ctx.fillRect(0, 30, 480, 170); ctx.globalAlpha = 1;
  // Far wall: slow parallax courses.
  ctx.fillStyle = P.brickShade; ctx.globalAlpha = .55;
  for (let i = 0; i < 10; i++) { const y = 30 + mod(i * 22 - scroll * .45, 190); ctx.fillRect(70, y, 340, 1); for (let x = 86 + (i % 2) * 20; x < 410; x += 40) ctx.fillRect(x, y, 1, 22); }
  ctx.globalAlpha = 1;
  // Near walls: fast courses on both sides, cold and wet.
  for (const side of [0, 410]) {
    ctx.fillStyle = P.brick; ctx.fillRect(side, 30, 70, 170);
    ctx.fillStyle = P.brickShade;
    for (let i = 0; i < 11; i++) { const y = 30 + mod(i * 18 - scroll, 190); ctx.fillRect(side, y, 70, 2); ctx.fillRect(side + 18 + (i % 2) * 22, y, 2, 18); }
    ctx.fillStyle = P.brickLight; ctx.fillRect(side === 0 ? 68 : 410, 30, 2, 170);
  }
  // Water streaks and the last torchlight rushing past.
  for (let i = 0; i < 16; i++) {
    const x = 78 + rnd(i * 3.1) * 324, len = 14 + rnd(i * 7.7) * 26, y = 30 + mod(i * 37 - scroll * (1.2 + rnd(i) * .6), 200);
    ctx.fillStyle = P.water; ctx.globalAlpha = .28; ctx.fillRect(Math.round(x), y, 1, len);
  }
  ctx.fillStyle = P.torch; ctx.globalAlpha = .16;
  for (let i = 0; i < 3; i++) { const y = 30 + mod(i * 90 - scroll * .9, 260) - 40; ctx.beginPath(); ctx.arc(i % 2 ? 404 : 76, y, 20, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  // Debris from the palace floor falls with them, drifting slowly upward in the frame.
  for (let i = 0; i < 12; i++) {
    const x = 96 + rnd(i * 5.3) * 290, y = 40 + mod(i * 31 - (reduced ? 0 : frame * (.5 + rnd(i * 2.2))), 170), size = 3 + Math.floor(rnd(i * 9.1) * 6);
    ctx.fillStyle = i % 3 ? P.stone : P.stoneLight; ctx.fillRect(Math.round(x), Math.round(y), size, size - 1);
    ctx.fillStyle = P.stoneShade; ctx.fillRect(Math.round(x), Math.round(y) + size - 2, size, 1);
  }
  const bob = (n: number, amp: number) => (reduced ? 0 : Math.sin(frame / n) * amp);
  // The hero tumbles; the veiled figure falls calmly, cloak flaring.
  ctx.save(); ctx.translate(196, 124 + bob(25, 4)); ctx.rotate(reduced ? -.3 : -.3 + Math.sin(frame / 18) * .18); ctx.scale(2, 2);
  ctx.drawImage(original, 0, 0, original.width, original.height, -original.width / 2, -original.height / 2, original.width, original.height); ctx.restore();
  const img = veiledSprite("air", reduced ? 0 : frame, undefined, tatter);
  ctx.save(); ctx.translate(292, 134 + bob(31, 3)); ctx.scale(-2, 2); ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore();
  // Landing: the dungeon floor rises to meet them.
  if (u > .8) {
    const rise = (u - .8) / .2; const y = 200 - rise * 46;
    ctx.fillStyle = P.brickShade; ctx.fillRect(0, y, 480, 60);
    ctx.fillStyle = P.brick; ctx.fillRect(0, y, 480, 10); ctx.fillStyle = P.brickLight; ctx.fillRect(0, y, 480, 2);
    ctx.fillStyle = P.void; ctx.fillRect(150, y, 180, 60);
    ctx.fillStyle = P.spike; for (let x = 150; x < 330; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 40); ctx.lineTo(x + 4, y + 28); ctx.lineTo(x + 8, y + 40); ctx.fill(); }
  }
}

function drawSceneLine(ctx: CanvasRenderingContext2D, line: { speaker: string; text: string }, frame: number) {
  if (!line.text) return;
  const P = colors();
  ctx.textAlign = "right"; ctx.direction = "rtl"; ctx.textBaseline = "top";
  ctx.font = "bold 11px Cairo, sans-serif"; ctx.fillStyle = line.speaker === "مجهول" ? P.trimLight : line.speaker === "اكس دريم الأسود" ? P.eye : P.candle; ctx.fillText(line.speaker, 460, 208);
  ctx.font = "10px Cairo, sans-serif"; ctx.fillStyle = P.pale;
  wrap(ctx, line.text, 430).forEach((l, i) => ctx.fillText(l, 460, 224 + i * 14));
  ctx.textAlign = "left"; ctx.fillStyle = P.trim; ctx.globalAlpha = Math.floor(frame / 20) % 2 ? 1 : .4; ctx.fillText("▼", 20, 250); ctx.globalAlpha = 1;
}
/** Tinted silhouette of a sprite (cached): the hero swallowed by the shadow. */
const shades = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function silhouette(img: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const hit = shades.get(img); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d");
  if (x) { x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); }
  shades.set(img, c); return c;
}
function drawCast(ctx: CanvasRenderingContext2D, frame: number, y: number, hop: number, alpha: number) {
  const n = Math.min(SKINS.length, CELLS);
  for (let i = 0; i < n; i++) {
    const def = SKINS[i]; if (!def) continue;
    const beat = Math.floor(frame / 12 + i * .5) % 2;
    const img = getSkinCanvas(def, { st: "idle", ph: beat * 4 }); if (!img) continue;
    const x = 240 + (i - (n - 1) / 2) * 52;
    ctx.globalAlpha = alpha; ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height - (beat ? hop : 0)));
  }
  ctx.globalAlpha = 1;
}
/** The two endings: a golden sunrise, or the violet rule of the shadow. Untimed; elapsed time animates only. */
function drawEnding(ctx: CanvasRenderingContext2D, scene: BossCinematic, original: HTMLCanvasElement, reduced: boolean) {
  const P = colors(); const frame = Math.floor(scene.elapsed / 1000 * 60); const good = scene.kind === "ending_good";
  const since = scene.elapsed - (scene.lineStart ?? 0); const k = Math.min(1, since / 1800);
  const card = cinematicCard(scene); const arena = { left: 0, right: 480, floor: 200, startPhase: 0 };
  const whole = Math.min(1, (Math.min(scene.lineIndex, 2) + k) / 3);
  const t = reduced ? 0 : frame;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 30, 480, 170); ctx.clip();
  if (!card) {
    drawAbyss(ctx, arena, frame, reduced); ctx.fillStyle = P.basalt; ctx.fillRect(0, 200, 480, 10);
    ctx.fillStyle = good ? P.dawnLight : P.trim; ctx.globalAlpha = .08 + whole * (good ? .3 : .25); ctx.fillRect(0, 30, 480, 170); ctx.globalAlpha = 1;
    const heroX = good ? 150 : 150 + whole * 128;
    // He kneels; in the good ending he dissolves into light, in the bad one the two shadows close in and merge.
    const bossAlpha = good ? (scene.lineIndex >= 2 ? Math.max(0, 1 - k * 1.2) : scene.lineIndex === 1 ? 1 - k * .4 : 1) : scene.lineIndex >= 2 ? Math.max(.25, 1 - k) : 1;
    const img = revealedSprite(good || scene.lineIndex === 0 ? "kneel" : "idle", t);
    ctx.save(); ctx.translate(300, 200); ctx.scale(-2.3, 2.3); ctx.globalAlpha = bossAlpha; ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore(); ctx.globalAlpha = 1;
    if (good) {
      drawLightSeams(ctx, 300, 200, 2.3, frame, reduced);
      const motes = reduced ? 8 : 26;
      for (let i = 0; i < motes; i++) {
        const rise = (frame * (.4 + rnd(i * 3.1) * .8) + i * 23) % 150;
        ctx.fillStyle = i % 3 ? P.dawnLight : P.lavaLight; ctx.globalAlpha = Math.min(1, whole * 1.6) * (1 - rise / 150);
        ctx.fillRect(Math.round(300 + (rnd(i * 7.7) - .5) * 60 - (scene.lineIndex >= 2 ? rise * .7 : 0)), Math.round(196 - (reduced ? i * 6 : rise)), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    const hero = !good && scene.lineIndex >= 2 ? silhouette(original, P.void) : original;
    ctx.save(); ctx.translate(heroX, 200); ctx.scale(2, 2); ctx.drawImage(hero, 0, 0, hero.width, hero.height, -8, -hero.height + 1, hero.width, hero.height);
    if (!good && scene.lineIndex >= 2) { ctx.fillStyle = P.eye; ctx.globalAlpha = k; ctx.fillRect(2, -original.height + 8, 3, 2); ctx.fillRect(7, -original.height + 8, 3, 2); }
    ctx.restore(); ctx.globalAlpha = 1;
  } else if (good) {
    // Sunrise over the Abyss turning into green land; everyone is free and dancing.
    const rise = reduced ? 1 : Math.min(1, since / 2600);
    const bands = [P.dawnLight, P.dawn, P.candle, P.banner];
    bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, 30 + (3 - i) * 34, 480, 36); });
    ctx.fillStyle = P.dawnLight; ctx.globalAlpha = .35; ctx.beginPath(); ctx.arc(240, 176 - rise * 46, 46, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = P.shoot; ctx.beginPath(); ctx.arc(240, 176 - rise * 46, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.grassShade; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(i * 100 - 10, 176, 70, 16 + (i % 2) * 6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = P.grass; ctx.fillRect(0, 174, 480, 26);
    ctx.fillStyle = P.dawnLight; for (let x = 6; x < 480; x += 22) ctx.fillRect(x + (x % 3), 180 + (x % 5) * 3, 2, 2);
    drawCast(ctx, frame, 190, reduced ? 0 : 5, 1);
    if (!reduced) for (let i = 0; i < 30; i++) {
      ctx.fillStyle = [P.dawnLight, P.shoot, P.trimLight, P.crystal][i % 4] ?? P.shoot;
      ctx.fillRect(Math.round(rnd(i * 5.1) * 480), Math.round(30 + (frame * (.5 + rnd(i * 2.3)) + i * 37) % 150), 2, 3);
    }
  } else if (card.title) {
    // The throne of the shadow: the hero in black with burning eyes and a dark crown; the prisoners only watch.
    ctx.fillStyle = P.void; ctx.fillRect(0, 30, 480, 170);
    ctx.fillStyle = P.trim; ctx.globalAlpha = .16 + (reduced ? 0 : Math.sin(frame / 50) * .04); ctx.beginPath(); ctx.ellipse(240, 120, 150, 90, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = P.stoneShade; ctx.fillRect(206, 62, 68, 118); ctx.fillStyle = P.stone; ctx.fillRect(210, 66, 60, 110);
    ctx.fillStyle = P.stoneShade; ctx.fillRect(196, 150, 88, 34); ctx.fillStyle = P.trim; ctx.fillRect(206, 62, 68, 3);
    const hero = silhouette(original, P.void);
    ctx.save(); ctx.translate(240, 166); ctx.scale(3, 3);
    ctx.drawImage(hero, 0, 0, hero.width, hero.height, -hero.width / 2, -hero.height + 1, hero.width, hero.height);
    ctx.fillStyle = P.eye; ctx.fillRect(-2, -hero.height + 8, 3, 2); ctx.fillRect(3, -hero.height + 8, 3, 2);
    ctx.fillStyle = P.trimLight; ctx.fillRect(-6, -hero.height - 1, 13, 2);
    for (const cx of [-6, -1, 4]) ctx.fillRect(cx, -hero.height - 4, 3, 3);
    ctx.restore();
    drawCast(ctx, 0, 198, 0, .45);
  } else {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 30, 480, 170);
  }
  ctx.restore();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 480, 30); ctx.fillRect(0, 200, 480, 70);
  if (card) {
    const a = Math.min(1, since / 700);
    ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.textBaseline = "middle"; ctx.globalAlpha = reduced ? 1 : a;
    if (card.title) {
      ctx.font = "900 26px Cairo, sans-serif"; ctx.fillStyle = P.void; ctx.fillText(card.title, 241, 57);
      ctx.fillStyle = good ? P.dawnLight : P.trimLight; ctx.fillText(card.title, 240, 56);
      ctx.font = "bold 11px Cairo, sans-serif"; ctx.fillStyle = P.pale; ctx.fillText(card.note, 240, 222);
      ctx.font = "10px Cairo, sans-serif"; ctx.fillStyle = good ? P.dawn : P.trim; ctx.fillText(good ? "شكراً لأنك لعبت" : "النهاية؟", 240, 242);
    } else { ctx.font = "bold 12px Cairo, sans-serif"; ctx.fillStyle = P.trimLight; ctx.fillText(card.note, 240, 116); }
    ctx.globalAlpha = 1; ctx.textBaseline = "alphabetic";
  }
}
/** Untimed intro, phase transition and phase-end scenes. Elapsed time animates visuals only. */
export function drawDarkCinematic(ctx: CanvasRenderingContext2D, scene: BossCinematic, d: DarkState, original: HTMLCanvasElement, reduced: boolean, width = 480, height = 270) {
  const P = colors(); const frame = Math.floor(scene.elapsed / 1000 * 60); const line = cinematicLine(scene);
  ctx.save();
  ctx.fillStyle = P.void; ctx.fillRect(0, 0, width, height);
  ctx.translate((width - 480) / 2, (height - 270) / 2);
  if (scene.kind === "ending_good" || scene.kind === "ending_bad") { drawEnding(ctx, scene, original, reduced); drawSceneLine(ctx, line, frame); ctx.restore(); return; }
  const arena = { left: 0, right: 480, floor: 200, startPhase: 0 };
  const intro = scene.kind === "intro"; const fall = scene.kind === "fall1" || scene.kind === "fall2";
  const reveal = scene.kind === "fall2"; const revealed = cinematicRevealed(scene);
  const since = scene.elapsed - (scene.lineStart ?? 0);
  const falling = cinematicFalling(scene); const k = falling ? Math.min(1, since / FALL_SCENE_MS) : 0;
  const abyss = scene.kind === "defeat" && d.phase >= 2;
  const dungeon = reveal || (scene.kind === "defeat" && d.phase === 1); const tatter = reveal ? 3 : tatterStage(d);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 30, 480, 170); ctx.clip();
  if (falling && k >= .2 && reveal) drawFireShaft(ctx, (k - .2) / .8, frame, reduced, original);
  else if (falling && k >= .2) drawFallShaft(ctx, (k - .2) / .8, frame, reduced, original, tatter);
  else {
    const shake = reduced ? 0 : falling ? 3 : fall && scene.lineIndex === 2 ? 1 : 0;
    if (shake) ctx.translate(Math.round((rnd(frame) - .5) * 2 * shake), Math.round((rnd(frame + 9) - .5) * 2 * shake));
    if (abyss) { drawAbyss(ctx, arena, frame, reduced); ctx.fillStyle = P.basalt; ctx.fillRect(0, 200, 480, 10); }
    else if (dungeon) { drawDungeon(ctx, arena, frame, reduced, original); ctx.fillStyle = P.brick; ctx.fillRect(0, 200, 480, 10); }
    else { drawPalace(ctx, arena, frame, reduced); ctx.fillStyle = P.stone; ctx.fillRect(0, 200, 480, 10); }
    // Mist drifting across the floor.
    if (!reduced) for (let i = 0; i < 14; i++) { ctx.fillStyle = P.moon; ctx.globalAlpha = .05; ctx.beginPath(); ctx.ellipse((i * 47 + frame * .3) % 520 - 20, 196 - (i % 3) * 3, 40, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    const drop = falling ? (k / .2) * (k / .2) * 70 : 0;
    // The veiled figure: on the throne with its back turned for the first line, then facing the hero.
    const pose: VeiledPose = falling ? "air" : intro && scene.lineIndex === 0 ? "idle" : "lazy";
    const kneel = scene.kind === "defeat" && d.phase >= 2;
    const img = revealed ? revealedSprite(kneel ? "kneel" : falling ? "air" : "idle", reduced ? 0 : frame) : veiledSprite(pose, reduced ? 0 : frame, undefined, tatter);
    const push = Math.min(1, scene.elapsed / 1500);
    const scale = 2 + (reduced ? 0 : push * .3);
    ctx.save(); ctx.translate(intro ? 240 : 300, (intro ? 176 : 200) + drop * .8); ctx.scale(-scale, scale);
    if (intro && scene.lineIndex === 0) { ctx.globalAlpha = .9; ctx.filter = "brightness(0.5)"; }
    if (kneel && !reduced && Math.floor(frame / 4) % 5 === 0) ctx.globalAlpha = .55; // the dark body flickers
    ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore(); ctx.filter = "none"; ctx.globalAlpha = 1;
    if (kneel) drawLightSeams(ctx, 300, 200, scale, frame, reduced);
    if (reveal && scene.lineIndex === 2) drawVeilTear(ctx, 300, 200, since, reduced);
    ctx.save(); ctx.translate(150, 200 + drop); ctx.scale(2, 2); ctx.drawImage(original, 0, 0, original.width, original.height, -8, -original.height + 1, original.width, original.height); ctx.restore();
    // Cracks race across the floor on the last line, then the floor gives way.
    if (fall && scene.lineIndex >= 2) {
      const grow = falling ? 1 : Math.min(1, since / 1400);
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(240, 201);
        const steps = Math.floor(grow * 17);
        for (let i = 1; i <= steps; i++) ctx.lineTo(240 + dir * i * 14, 201 + (i % 2 ? 6 : 1) + (i % 3));
        ctx.strokeStyle = P.eye; ctx.globalAlpha = .5; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = P.ink; ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.stroke();
      }
      if (falling) for (let i = 0; i < 10; i++) {
        const fallY = 200 + drop * (1 + (i % 3) * .35);
        ctx.fillStyle = P.stoneShade; ctx.fillRect(i * 48, fallY, 46, 10); ctx.fillStyle = P.stone; ctx.fillRect(i * 48 + 1, fallY + 1, 44, 6);
        ctx.fillStyle = P.void; ctx.fillRect(i * 48, 200, 48, Math.max(0, fallY - 200));
      }
    }
  }
  ctx.restore();
  // Letterbox; the fall fades to black before play resumes in the dungeon.
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 480, 30); ctx.fillRect(0, 200, 480, 70);
  if (falling && k > .9) { ctx.globalAlpha = (k - .9) / .1; ctx.fillRect(0, 30, 480, 170); ctx.globalAlpha = 1; }
  if (reveal && scene.lineIndex >= 2 && !(falling && k > .2)) drawNameCard(ctx, scene.lineIndex === 2 ? since : 9999, reduced);
  if (!intro && d.flawless) { ctx.font = "bold 12px Cairo, sans-serif"; ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.fillStyle = P.candle; ctx.fillText("طور بلا ضربة!", 240, 20); }
  drawSceneLine(ctx, line, frame);
  ctx.restore();
}

/** The second fall: fire rushing past, basalt debris, both figures tumbling, then the Abyss floor rises. */
function drawFireShaft(ctx: CanvasRenderingContext2D, u: number, frame: number, reduced: boolean, original: HTMLCanvasElement) {
  const P = colors(); const scroll = reduced ? 0 : frame * 11;
  const g = ctx.createLinearGradient(0, 30, 0, 200); g.addColorStop(0, P.abyss); g.addColorStop(1, P.abyssLow);
  ctx.fillStyle = g; ctx.fillRect(0, 30, 480, 170);
  for (const side of [0, 400]) {
    ctx.fillStyle = P.basaltShade; ctx.fillRect(side, 30, 80, 170);
    ctx.fillStyle = P.crack; for (let i = 0; i < 9; i++) { const y = 30 + mod(i * 23 - scroll, 190); ctx.fillRect(side + 10 + (i * 17) % 60, y, 2, 14); }
  }
  // Flames streaking upward.
  for (let i = 0; i < 22; i++) {
    const x = 84 + rnd(i * 3.7) * 312, len = 18 + rnd(i * 5.1) * 30, y = 30 + mod(i * 29 - scroll * (1.1 + rnd(i) * .7), 210);
    ctx.fillStyle = i % 3 ? P.lava : P.lavaLight; ctx.globalAlpha = .55; ctx.fillRect(Math.round(x), y, 2, len);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 10; i++) {
    const x = 100 + rnd(i * 4.3) * 280, y = 40 + mod(i * 37 - (reduced ? 0 : frame * (.6 + rnd(i * 2.4))), 170), size = 3 + Math.floor(rnd(i * 8.7) * 6);
    ctx.fillStyle = i % 2 ? P.brick : P.basalt; ctx.fillRect(Math.round(x), Math.round(y), size, size);
  }
  const bob = (n: number, amp: number) => (reduced ? 0 : Math.sin(frame / n) * amp);
  ctx.save(); ctx.translate(196, 124 + bob(23, 4)); ctx.rotate(reduced ? .3 : .3 + Math.sin(frame / 16) * .2); ctx.scale(2, 2);
  ctx.drawImage(original, 0, 0, original.width, original.height, -original.width / 2, -original.height / 2, original.width, original.height); ctx.restore();
  const img = revealedSprite("air", reduced ? 0 : frame);
  ctx.save(); ctx.translate(292, 134 + bob(29, 3)); ctx.scale(-2, 2); ctx.drawImage(img, -VEILED_W / 2, -VEILED_H + 2); ctx.restore();
  if (u > .8) {
    const rise = (u - .8) / .2; const y = 200 - rise * 46;
    ctx.fillStyle = P.lava; ctx.fillRect(0, y + 8, 480, 60);
    ctx.fillStyle = P.basalt; ctx.fillRect(0, y, 480, 12); ctx.fillStyle = P.basaltLight; ctx.fillRect(0, y, 480, 2);
  }
}
/** Reveal: the veil is ripped away by a shockwave; torn cloth flies outward. */
function drawVeilTear(ctx: CanvasRenderingContext2D, x: number, y: number, since: number, reduced: boolean) {
  const P = colors(); const k = Math.min(1, since / 700);
  ctx.strokeStyle = P.pale; ctx.globalAlpha = (1 - k) * .8; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y - 34, 10 + k * 120, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; ctx.globalAlpha = 1;
  if (reduced) return;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + .3, dist = k * (60 + rnd(i) * 80);
    ctx.fillStyle = i % 2 ? P.cloak : P.trim; ctx.globalAlpha = 1 - k * .7;
    ctx.save(); ctx.translate(x + Math.cos(a) * dist, y - 34 + Math.sin(a) * dist * .6 + k * k * 30); ctx.rotate(a + k * 4); ctx.fillRect(-4, -2, 8, 4); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
/** The NAME CARD: letters shatter in, then the screen holds for a beat. */
function drawNameCard(ctx: CanvasRenderingContext2D, since: number, reduced: boolean) {
  const P = colors(); const k = Math.min(1, since / 450);
  const scale = reduced ? 1 : 1 + (1 - k) * 2.2;
  ctx.save(); ctx.translate(240, 92);
  ctx.fillStyle = P.void; ctx.globalAlpha = .72 * k; ctx.fillRect(-240, -26, 480, 50); ctx.globalAlpha = 1;
  ctx.fillStyle = P.eye; ctx.fillRect(-240, -26, 480 * k, 2); ctx.fillRect(240 - 480 * k, 22, 480 * k, 2);
  ctx.scale(scale, scale); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.direction = "rtl";
  ctx.font = "900 28px Cairo, sans-serif";
  if (!reduced && k < 1) { ctx.fillStyle = P.eye; ctx.globalAlpha = .6; ctx.fillText("اكس دريم الأسود", 3, 1); ctx.fillStyle = P.trim; ctx.fillText("اكس دريم الأسود", -3, -1); }
  ctx.globalAlpha = k; ctx.fillStyle = P.pale; ctx.fillText("اكس دريم الأسود", 0, 0);
  ctx.restore(); ctx.globalAlpha = 1;
  if (!reduced && k < 1) for (let i = 0; i < 18; i++) {
    const a = rnd(i * 3.3) * Math.PI * 2, dist = (1 - k) * (40 + rnd(i) * 120);
    ctx.fillStyle = i % 2 ? P.pale : P.eye; ctx.fillRect(Math.round(240 + Math.cos(a) * dist), Math.round(92 + Math.sin(a) * dist * .5), 3, 2);
  }
  ctx.font = "bold 9px Cairo, sans-serif"; ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.fillStyle = P.trimLight; ctx.globalAlpha = k;
  ctx.fillText("الطور الأخير · الهاوية", 240, 116); ctx.globalAlpha = 1;
}
/** Defeat: seams of light crack across the kneeling body. */
function drawLightSeams(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, frame: number, reduced: boolean) {
  const P = colors(); const n = reduced ? 4 : 4 + (Math.floor(frame / 20) % 4);
  ctx.strokeStyle = P.lavaLight; ctx.lineWidth = 1.5;
  for (let i = 0; i < n; i++) {
    const sx = x + (rnd(i * 4.1) - .5) * 14 * scale, sy = y - (6 + rnd(i * 2.9) * 24) * scale;
    ctx.globalAlpha = .6 + rnd(i + Math.floor(frame / 6)) * .4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (rnd(i) - .5) * 12, sy + 6); ctx.lineTo(sx + (rnd(i * 7) - .5) * 14, sy + 12); ctx.stroke();
  }
  ctx.globalAlpha = .12; ctx.fillStyle = P.lavaLight; ctx.beginPath(); ctx.arc(x, y - 20 * scale / 2, 26 * scale / 2, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1; ctx.lineWidth = 1;
}
