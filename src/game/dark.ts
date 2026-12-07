// Final boss "xdream_dark" (اكس دريم الأسود): replay-safe finale rules.
// Integer subpixels (1px = 256), fixed-step clocks, table-driven attacks. No RNG, no DOM.
import type { Box, Player } from "./sim";
import { EV_BOSS_DEFEAT, EV_BOSS_HIT, EV_BOSS_HURT } from "./boss";
import { platformPosition, type Platform, type StageMechanics } from "./stageMechanics";

const SUB = 256;
export const EV_DARK_REFLECT = 1 << 28;
export const EV_DARK_FLOOR = 1 << 29;
export const EV_DARK_CLEAR = 1 << 30;

/** Finale arena in pixels. The floor between segX0 and segX0 + segW * segCount is breakable. */
export interface FinaleArena { left: number; right: number; floor: number; startPhase: number }

export const DARK_TUNING = {
  phaseHp: [310, 215, 125] as readonly number[],
  phaseEnd: [215, 125, 0] as readonly number[],
  /** Phases implemented so far; clearing the last one finishes the practice run. */
  builtPhases: 3,
  dmgMelee: 1, dmgShot: 1, dmgCharged: 6, dmgReflect: 4, lazyMult: 2, stunMult: 3,
  lazy: [70, 60, 50] as readonly number[],
  playerHealth: 3, invuln: 72,
  activateX: 72, introIdle: 45,
  segCount: 8, segX0: 48, segW: 48, pitFrames: 360,
  maxShots: 64,
  body: { w: 16, h: 26 },
  slash: { vanish: 18, ripple: 24, active: 6, recovery: 30, offset: 30, w: 48, h: 30, doubleAtPct: 75 },
  fan: { telegraph: 24, recovery: 44, speed: 560, spread: 120, count: 3, life: 240 },
  pillars: { marker: 40, rise: 12, solid: 90, tiles: 4, gap: 5, end: 64, shardLife: 150, gravity: 14 },
  crows: { telegraph: 22, count: 5, lockAt: 100, diveAt: 120, diveSpeed: 640, life: 320, end: 70 },
  slam: { crouch: 30, air: 40, apex: 80, recovery: 44, waveSpeed: 1101, waveLife: 120 },
  reflectSpeed: 900,
  // ---- Phase 2: the dungeon ----
  /** Fixed 45-frame landing after a transition: invulnerable, input ignored, counted in time. */
  landing: 45,
  /** Floor segments left in the dungeon: two ledges around a four-segment pit. */
  pitMask: 0b11000011,
  platA: { x: 146, endX: 190, y: 224, w: 40, h: 6, period: 360, hold: 30 },
  platB: { x: 292, y: 224, endY: 144, w: 40, h: 6, period: 300, hold: 30 },
  island: { x: 224, y: 208, w: 48, h: 8, stable: 120, flicker: 30, gone: 180 },
  hover: { speed: 640, baseY: 104, ampX: 6, ampY: 16 },
  whip: { telegraph: 30, sweep: 60, second: 45, len: 72, thick: 6, heights: [2, 40, 80] as readonly number[], end: 150 },
  orbs: { count: 8, orbit: 60, gap: 14, speed: 512, radius: 22, life: 240, end: 190 },
  echo: { telegraph: 24, delays: [90, 180] as readonly number[], fade: 30, life: 420, max: 3, history: 240, end: 60 },
  cages: { marker: 36, fall: 12, solid: 120, cols: [7, 15, 22] as readonly number[], end: 80 },
  dash: { telegraph: 30, frames: 16, flame: 60, length: 240, recovery: 24, radius: 5 },
  nova: { travel: 40, second: 30, count: 12, speed: 400, life: 220, end: 100 },
  // ---- Phase 3: the Abyss (berserk) ----
  /** One-way basalt: two low steps, three high islands (the middle one drifts). Always reachable from the floor. */
  abyss: {
    low: [{ x: 104, y: 192, w: 40 }, { x: 336, y: 192, w: 40 }] as readonly { x: number; y: number; w: number }[],
    high: [{ x: 40, y: 160, w: 48 }, { x: 392, y: 160, w: 48 }] as readonly { x: number; y: number; w: number }[],
    mid: { x: 200, endX: 240, y: 144, w: 40, period: 420, hold: 40 },
    h: 8,
  },
  /** Lava cycle on phaseFrame: low 600, rumble 90 (warning), high 180, recede 30. `top` px above the floor. */
  tide: { low: 600, rumble: 90, high: 180, recede: 30, rise: 20, top: 44 },
  ground: { speed: 1600 },
  combo: { telegraph: 20, frames: 12, rep: 42, slamCrouch: 18, slamEnd: 56 },
  hellfire: { marker: 24, active: 20, step: 6, height: 64, first: 2, last: 27, end: 216 },
  storm: { telegraph: 24, delays: [60, 120, 180] as readonly number[], end: 60 },
  meteor: { marker: 40, impact: 6, radius: 16, waves: [1, 55, 110] as readonly number[], spread: 72, shardLife: 120, end: 176 },
  beam: { warn: 40, sweep: 90, speed: 563, w: 20, end: 146 },
  mirror: { frames: 120, end: 132 },
  blackSun: { atHp: 57, charge: 300, stun: 180, rings: [0, 40, 80] as readonly number[], ringEnd: 140, x: 240, y: 92,
    crystals: [[96, 128], [240, 52], [384, 128]] as readonly (readonly [number, number])[] },
} as const;

export type DarkAttack = "idle" | "slash" | "fan" | "pillars" | "crows" | "slam" | "lazy" | "whip" | "orbs" | "echo" | "cages" | "dash" | "nova"
  | "combo" | "hellfire" | "storm" | "meteor" | "beam" | "mirror" | "blacksun" | "stun";
export const DARK_CYCLES: readonly (readonly DarkAttack[])[] = [
  ["slash", "fan", "pillars", "crows", "slam", "lazy"],
  ["whip", "orbs", "echo", "cages", "dash", "nova", "lazy"],
  ["combo", "hellfire", "storm", "meteor", "beam", "mirror", "lazy"],
];
export type DarkShotKind = "dagger" | "paleDagger" | "shard" | "wave" | "crow" | "orb" | "ember" | "meteor" | "geyser" | "beam";
export interface DarkShot { kind: DarkShotKind; x: number; y: number; vx: number; vy: number; life: number; age: number; tx: number; ty: number; flags: number }
export const SHOT_REFLECTED = 1;
export interface DarkPillar { col: number; t: number }
/** Echo clone: replays the player's path from `delay` frames ago. */
export interface DarkClone { delay: number; age: number }
export interface DarkCage { col: number; t: number }
export interface DarkState {
  phase: number; started: boolean; cleared: boolean;
  x: number; y: number; facing: number; hp: number; playerHp: number; invuln: number; hitFlash: number;
  attack: DarkAttack; cyclePos: number; cycleIndex: number; t: number; rep: number;
  targetX: number; targetSeg: number; meleeLatch: boolean;
  segMask: number; segTimers: number[]; pillars: DarkPillar[]; shots: DarkShot[];
  phaseFrame: number; flawless: boolean;
  /** Landing frames left after a transition; -1/phase index of a halted transition; flawless bits of finished phases. */
  landing: number; transition: number; flawlessMask: number;
  /** Crumble island clock (0 = untouched), player position ring buffer, echo clones, cages. */
  crumble: number; hist: number[]; clones: DarkClone[]; cages: DarkCage[];
  dashX0: number; dashY0: number; dashX1: number; dashY1: number; flameT: number;
  /** Phase 3: unbroken Black Sun crystals (3 bits) and whether the Black Sun was already cast. */
  crystals: number; sunDone: boolean;
}

/** 16-step integer sine (amplitude 16) for authored hover paths. */
const SINE = [0, 6, 11, 15, 16, 15, 11, 6, 0, -6, -11, -15, -16, -15, -11, -6] as const;
const FULL_SEGMENTS = (1 << DARK_TUNING.segCount) - 1;

export function createDark(arena: FinaleArena, phase = arena.startPhase): DarkState {
  const dungeon = phase === 1;
  return {
    phase, started: phase > 0, cleared: false,
    x: (dungeon ? (arena.left + arena.right) / 2 : arena.right - 84) * SUB, y: (dungeon ? arena.floor - 40 : arena.floor) * SUB, facing: -1,
    hp: DARK_TUNING.phaseHp[phase] ?? 420, playerHp: DARK_TUNING.playerHealth, invuln: 0, hitFlash: 0,
    attack: "idle", cyclePos: -1, cycleIndex: 0, t: 0, rep: 0, targetX: 0, targetSeg: -1, meleeLatch: false,
    segMask: dungeon ? DARK_TUNING.pitMask : FULL_SEGMENTS, segTimers: Array<number>(DARK_TUNING.segCount).fill(0), pillars: [], shots: [],
    phaseFrame: 0, flawless: true,
    landing: 0, transition: -1, flawlessMask: 0,
    crumble: 0, hist: phase > 0 ? Array<number>(DARK_TUNING.echo.history * 2).fill(0) : [], clones: [], cages: [],
    dashX0: 0, dashY0: 0, dashX1: 0, dashY1: 0, flameT: 0,
    crystals: 0, sunDone: false,
  };
}

export function darkBody(d: DarkState): Box {
  const { w, h } = DARK_TUNING.body;
  return { x: Math.floor(d.x / SUB) - w / 2, y: Math.floor(d.y / SUB) - h, w, h };
}
/** True while the boss can be damaged. */
export function darkTangible(d: DarkState): boolean {
  if (!d.started || d.cleared || d.transition >= 0 || d.landing > 0 || d.attack === "idle") return false;
  if (d.attack === "slash" && d.t < DARK_TUNING.slash.vanish + DARK_TUNING.slash.ripple) return false;
  // The Black Sun shields him while it charges: only the crystals can stop it.
  if (d.attack === "blacksun" && d.t < DARK_TUNING.blackSun.charge) return false;
  return true;
}
export function darkSlashBox(d: DarkState, warning = false): Box | null {
  const S = DARK_TUNING.slash; const start = S.vanish + S.ripple;
  if (d.attack !== "slash") return null;
  if (!(warning ? d.t >= S.vanish && d.t < start + S.active : d.t >= start && d.t < start + S.active)) return null;
  const x = Math.floor((warning && d.t < start ? d.targetX : d.x) / SUB);
  return { x: d.facing > 0 ? x + 2 : x - 2 - S.w, y: Math.floor(d.y / SUB) - S.h, w: S.w, h: S.h };
}
export function segmentBounds(i: number): { x: number; w: number } {
  return { x: DARK_TUNING.segX0 + i * DARK_TUNING.segW, w: DARK_TUNING.segW };
}
function segmentAt(px: number): number {
  const i = Math.floor((px - DARK_TUNING.segX0) / DARK_TUNING.segW);
  return i >= 0 && i < DARK_TUNING.segCount ? i : -1;
}
/** Pillar columns that are currently solid collision. */
export function darkSolidColumns(d: DarkState): number[] {
  const P = DARK_TUNING.pillars;
  return d.pillars.filter(p => p.t >= P.marker + P.rise).map(p => p.col);
}
export function pillarHeight(p: DarkPillar): number {
  const P = DARK_TUNING.pillars; const full = P.tiles * 16;
  if (p.t < P.marker) return 0;
  return p.t < P.marker + P.rise ? Math.trunc(full * (p.t - P.marker + 1) / P.rise) : full;
}
export function damageMultiplier(d: DarkState): number {
  return d.attack === "lazy" ? DARK_TUNING.lazyMult : d.attack === "stun" ? DARK_TUNING.stunMult : 1;
}

/** Applies player damage. Returns sim events. */
export function damageDark(d: DarkState, base: number): number {
  if (!darkTangible(d)) return 0;
  d.hp = Math.max(0, d.hp - base * damageMultiplier(d)); d.hitFlash = 10;
  const end = DARK_TUNING.phaseEnd[d.phase] ?? 0;
  if (d.hp <= end) {
    d.hp = end;
    d.shots = []; d.pillars = []; d.clones = []; d.cages = []; d.flameT = 0; d.crystals = 0; d.attack = "idle"; d.t = 0;
    if (d.phase + 1 >= DARK_TUNING.builtPhases || end === 0) {
      d.cleared = true;
      return EV_BOSS_HIT | EV_BOSS_DEFEAT | EV_DARK_CLEAR;
    }
    // The sim halts on this until the untimed cinematic (or the verifier) completes the transition.
    d.transition = d.phase + 1;
  }
  return EV_BOSS_HIT;
}
function push(d: DarkShot[], shot: DarkShot) { if (d.length < DARK_TUNING.maxShots) d.push(shot); }
const shot = (kind: DarkShotKind, x: number, y: number, vx: number, vy: number, life: number): DarkShot =>
  ({ kind, x, y, vx, vy, life, age: 0, tx: 0, ty: 0, flags: 0 });
function aim(fromX: number, fromY: number, toX: number, toY: number, speed: number): [number, number] {
  const dx = toX - fromX, dy = toY - fromY;
  const len = Math.floor(Math.sqrt(dx * dx + dy * dy)) || 1;
  return [Math.trunc(dx * speed / len), Math.trunc(dy * speed / len)];
}
export function reflectDarkShot(d: DarkState, s: DarkShot): number {
  if (s.kind !== "paleDagger" || (s.flags & SHOT_REFLECTED)) return 0;
  s.flags |= SHOT_REFLECTED; s.life = 180;
  [s.vx, s.vy] = aim(s.x, s.y, d.x, d.y - 13 * SUB, DARK_TUNING.reflectSpeed);
  return EV_DARK_REFLECT;
}
export function killCrow(s: DarkShot, p: Player): boolean {
  if ((s.kind !== "crow" && s.kind !== "orb") || s.life <= 0) return false;
  s.life = 0; p.finisherCooldown = 0; // chain-style refund of the charged wave
  return true;
}
export function shotRadius(kind: DarkShotKind): number {
  if (kind === "meteor") return DARK_TUNING.meteor.radius;
  return kind === "wave" ? 5 : kind === "crow" ? 5 : kind === "orb" ? 4 : 3;
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const halted = (d: DarkState) => d.cleared || d.transition >= 0;
/** 24-step unit circle (x256) for the nova rings. */
const COS24 = [256, 247, 222, 181, 128, 66, 0, -66, -128, -181, -222, -247, -256, -247, -222, -181, -128, -66, 0, 66, 128, 181, 222, 247] as const;

// ---- Phase 2 arena: moving platforms, crumble island, chains, clones, cages ----
export function islandSolid(d: DarkState): boolean {
  return d.crumble < DARK_TUNING.island.stable + DARK_TUNING.island.flicker;
}
function dungeonPlatforms(offset: number, island: boolean): Platform[] {
  const { platA: A, platB: B, island: I } = DARK_TUNING;
  const list: Platform[] = [
    { x: A.x, y: A.y, w: A.w, h: A.h, path: { endX: A.endX, endY: A.y, period: A.period, hold: A.hold, offset } },
    { x: B.x, y: B.y, w: B.w, h: B.h, path: { endX: B.x, endY: B.endY, period: B.period, hold: B.hold, offset } },
  ];
  if (island) list.push({ x: I.x, y: I.y, w: I.w, h: I.h });
  return list;
}
const mechanicsCache = new Map<string, StageMechanics>();
/** One-way platforms for the sim's shared platform path. Their motion is a pure function of phaseFrame. */
export function darkMechanics(d: DarkState, frame: number): StageMechanics | null {
  if (d.phase !== 1 && d.phase !== 2) return null;
  const offset = d.phaseFrame + 1 - frame; const island = d.phase === 1 && islandSolid(d);
  const key = `${d.phase}|${offset}|${island ? 1 : 0}`;
  let m = mechanicsCache.get(key);
  if (!m) {
    if (mechanicsCache.size > 64) mechanicsCache.clear();
    m = { lasers: [], saws: [], switches: [], gates: [], platforms: d.phase === 2 ? abyssPlatforms(offset) : dungeonPlatforms(offset, island) };
    mechanicsCache.set(key, m);
  }
  return m;
}
/** Platform boxes at the state's own clock, for the renderer, the bot and tests. */
export function darkPlatformBoxes(d: DarkState): { a: Box; b: Box; island: Box; islandSolid: boolean } {
  const [a, b] = dungeonPlatforms(0, false); const I = DARK_TUNING.island;
  const pa = platformPosition(a!, d.phaseFrame), pb = platformPosition(b!, d.phaseFrame);
  return { a: { x: pa.x, y: pa.y, w: a!.w, h: a!.h }, b: { x: pb.x, y: pb.y, w: b!.w, h: b!.h }, island: { x: I.x, y: I.y, w: I.w, h: I.h }, islandSolid: islandSolid(d) };
}
export interface DarkChain { box: Box; active: boolean; dir: number }
/** B1: three chains at three heights; marked on the wall, then swept across the arena. */
export function darkChains(arena: FinaleArena, d: DarkState): DarkChain[] {
  if (d.attack !== "whip") return [];
  const W = DARK_TUNING.whip; const out: DarkChain[] = [];
  for (let k = 0; k < 3; k++) {
    const age = d.t - W.telegraph - (k === 1 ? W.second : 0);
    if (age >= W.sweep) continue;
    const dir = ((d.cycleIndex + k) & 1) ? 1 : -1;
    const span = arena.right - arena.left + W.len;
    const head = age < 0 ? 0 : Math.trunc(span * (age + 1) / W.sweep);
    out.push({ box: { x: dir > 0 ? arena.left + head - W.len : arena.right - head, y: arena.floor - (W.heights[k] ?? 0) - W.thick, w: W.len, h: W.thick }, active: age >= 0, dir });
  }
  return out;
}
/** Where a clone stands this frame (top-left, subpixels), or null before its history exists. */
export function clonePosition(d: DarkState, c: DarkClone): { x: number; y: number } | null {
  const f = d.phaseFrame - c.delay; const H = DARK_TUNING.echo.history;
  if (f < 1 || d.hist.length < H * 2) return null;
  return { x: d.hist[(f % H) * 2] ?? 0, y: d.hist[(f % H) * 2 + 1] ?? 0 };
}
export function cageBox(arena: FinaleArena, c: DarkCage): Box & { state: "marker" | "falling" | "solid" } {
  const G = DARK_TUNING.cages; const base = c.col === G.cols[1] ? DARK_TUNING.island.y : arena.floor;
  const drop = c.t <= G.marker ? 160 : c.t >= G.marker + G.fall ? 0 : Math.trunc((G.marker + G.fall - c.t) * 160 / G.fall);
  return { x: c.col * 16, y: base - 32 - drop, w: 16, h: 32, state: c.t <= G.marker ? "marker" : c.t < G.marker + G.fall ? "falling" : "solid" };
}
/** A charged wave shatters every solid cage it touches. */
export function breakCages(arena: FinaleArena, d: DarkState, box: Box): boolean {
  const before = d.cages.length;
  d.cages = d.cages.filter(c => { const b = cageBox(arena, c); return b.state !== "solid" || !overlaps({ x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, b); });
  return d.cages.length !== before;
}
/** Sample points (pixels) along the dash path: the dotted warning and the flame line share them. */
export function dashPoints(d: DarkState): { x: number; y: number }[] {
  const dx = d.dashX1 - d.dashX0, dy = d.dashY1 - d.dashY0;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (8 * SUB)));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= n; i++) out.push({ x: Math.floor((d.dashX0 + Math.trunc(dx * i / n)) / SUB), y: Math.floor((d.dashY0 + Math.trunc(dy * i / n)) / SUB) });
  return out;
}

// ---- Phase 3 arena: basalt islands, the lava tide, the Black Sun ----
export type TideStage = "low" | "rumble" | "high" | "recede";
/** Tide as a pure function of phaseFrame; `height` is the lava surface in px above the floor. */
export function darkTide(d: DarkState): { stage: TideStage; height: number; left: number } {
  const T = DARK_TUNING.tide; const period = T.low + T.rumble + T.high + T.recede;
  if (d.phase !== 2) return { stage: "low", height: 0, left: 0 };
  const f = d.phaseFrame % period;
  if (f < T.low) return { stage: "low", height: 0, left: T.low - f };
  if (f < T.low + T.rumble) return { stage: "rumble", height: 0, left: T.low + T.rumble - f };
  const h0 = f - T.low - T.rumble;
  if (h0 < T.high) return { stage: "high", height: Math.min(T.top, Math.trunc(T.top * (h0 + 1) / T.rise)), left: T.high - h0 };
  const r = f - T.low - T.rumble - T.high;
  return { stage: "recede", height: Math.trunc(T.top * (T.recede - r - 1) / T.recede), left: T.recede - r };
}
function abyssPlatforms(offset: number): Platform[] {
  const A = DARK_TUNING.abyss; const M = A.mid;
  return [
    ...A.low.map(b => ({ x: b.x, y: b.y, w: b.w, h: A.h })),
    ...A.high.map(b => ({ x: b.x, y: b.y, w: b.w, h: A.h })),
    { x: M.x, y: M.y, w: M.w, h: A.h, path: { endX: M.endX, endY: M.y, period: M.period, hold: M.hold, offset } },
  ];
}
/** Abyss platform boxes at the state's own clock (renderer, bot, tests). Last entry is the drifting island. */
export function darkAbyssBoxes(d: DarkState): Box[] {
  return abyssPlatforms(0).map(pl => { const at = platformPosition(pl, d.phaseFrame); return { x: at.x, y: at.y, w: pl.w, h: pl.h }; });
}
export function crystalBox(i: number): Box {
  const c = DARK_TUNING.blackSun.crystals[i] ?? [0, 0];
  return { x: c[0] - 6, y: c[1] - 8, w: 12, h: 16 };
}
/** A player shot breaks an armed Black Sun crystal; breaking the last one stuns him. Returns true on a break. */
export function breakCrystal(d: DarkState, box: Box): boolean {
  if (d.attack !== "blacksun" || d.t >= DARK_TUNING.blackSun.charge) return false;
  for (let i = 0; i < 3; i++) {
    if (!(d.crystals & (1 << i)) || !overlaps(box, crystalBox(i))) continue;
    d.crystals &= ~(1 << i);
    if (d.crystals === 0) { d.attack = "stun"; d.t = 0; d.shots = d.shots.filter(s => s.kind !== "wave"); }
    return true;
  }
  return false;
}
/** C6: while the guard is up, plain ranged shots bounce back as daggers. */
export function darkMirror(d: DarkState): boolean { return d.attack === "mirror" && d.t < DARK_TUNING.mirror.frames && darkTangible(d); }
export function mirrorShot(d: DarkState, p: Player): void {
  const ox = d.x + d.facing * 6 * SUB, oy = d.y - 14 * SUB;
  const [vx, vy] = aim(ox, oy, p.x + 5 * SUB, p.y + 9 * SUB, DARK_TUNING.fan.speed);
  push(d.shots, shot("dagger", ox, oy, vx, vy, 120));
}
export function beamBox(arena: FinaleArena, d: DarkState): Box & { active: boolean } | null {
  const B = DARK_TUNING.beam;
  if (d.attack !== "beam" || d.t >= B.warn + B.sweep) return null;
  const x = Math.floor(d.targetX / SUB);
  return { x: x - B.w / 2, y: arena.floor - 220, w: B.w, h: 220, active: d.t >= B.warn };
}
export function geyserBox(arena: FinaleArena, s: DarkShot): Box {
  const H = DARK_TUNING.hellfire;
  return { x: s.tx * 16, y: arena.floor - H.height, w: 16, h: H.height };
}

function startAttack(arena: FinaleArena, d: DarkState, p: Player) {
  const cycle = DARK_CYCLES[d.phase] ?? DARK_CYCLES[0]!;
  // C7: once, the Black Sun interrupts the cycle when his health runs low.
  if (d.phase === 2 && !d.sunDone && d.hp <= DARK_TUNING.blackSun.atHp) {
    d.sunDone = true; d.attack = "blacksun"; d.t = 0; d.rep = 0; d.crystals = 7; d.clones = [];
    return;
  }
  d.cyclePos++;
  if (d.cyclePos >= cycle.length) { d.cyclePos = 0; d.cycleIndex++; }
  d.attack = cycle[d.cyclePos] ?? "lazy"; d.t = 0; d.rep = 0;
  const pc = p.x + 5 * SUB;
  if (d.attack === "slam") {
    let seg = segmentAt(Math.floor(pc / SUB));
    if (seg < 0) seg = pc < (arena.left + arena.right) * SUB / 2 ? 0 : DARK_TUNING.segCount - 1;
    d.targetSeg = seg; const b = segmentBounds(seg); d.targetX = (b.x + b.w / 2) * SUB;
  }
}

export function updateFinale(arena: FinaleArena, d: DarkState, p: Player, hits: (box: Box) => boolean, absorbHit: () => boolean = () => false): { events: number; lethal: boolean } {
  let events = 0;
  if (halted(d)) return { events, lethal: false };
  if (!d.started) {
    if (p.x < (arena.left + DARK_TUNING.activateX) * SUB) return { events, lethal: false };
    d.started = true;
  }
  d.phaseFrame++;
  if (d.hist.length > 0) { const hi = (d.phaseFrame % DARK_TUNING.echo.history) * 2; d.hist[hi] = p.x; d.hist[hi + 1] = p.y; }
  // Landing after a transition: nothing attacks and nothing can be hit.
  if (d.landing > 0) { d.landing--; return { events, lethal: false }; }
  if (d.invuln > 0) d.invuln--;
  if (d.hitFlash > 0) d.hitFlash--;
  const pc = p.x + 5 * SUB, pcy = p.y + 9 * SUB;
  const meleeOn = p.attackTimer >= 3 && p.attackTimer <= 8;
  if (p.attackTimer <= 1) d.meleeLatch = false;
  if (meleeOn && !d.meleeLatch && darkTangible(d) && hits(darkBody(d))) {
    d.meleeLatch = true; events |= damageDark(d, DARK_TUNING.dmgMelee);
    if (halted(d)) return { events, lethal: false };
  }
  if (meleeOn) for (const s of d.shots) {
    if (s.life <= 0) continue;
    const r = shotRadius(s.kind); const box = { x: Math.floor(s.x / SUB) - r, y: Math.floor(s.y / SUB) - r, w: r * 2, h: r * 2 };
    if (s.kind === "paleDagger" && hits(box)) events |= reflectDarkShot(d, s);
    else if ((s.kind === "crow" || s.kind === "orb") && hits(box) && killCrow(s, p)) events |= EV_BOSS_HIT;
  }

  // Attack machine.
  if (d.attack !== "slash" && d.attack !== "slam" && d.attack !== "dash" && !(d.attack === "combo" && d.t % DARK_TUNING.combo.rep > DARK_TUNING.combo.telegraph)) d.facing = pc < d.x ? -1 : 1;
  d.t++;
  const T = DARK_TUNING;
  if (d.attack === "idle") {
    if (d.t >= T.introIdle) startAttack(arena, d, p);
  } else if (d.attack === "slash") {
    const S = T.slash; const appear = S.vanish + S.ripple;
    if (d.t === S.vanish) {
      const dest = Math.max((arena.left + 24) * SUB, Math.min((arena.right - 24) * SUB, pc - p.facing * S.offset * SUB));
      d.targetX = dest; d.facing = pc < dest ? -1 : 1;
    }
    if (d.t === appear) d.x = d.targetX;
    if (d.t >= appear + S.active + S.recovery) {
      const span = (T.phaseHp[d.phase] ?? 420) - (T.phaseEnd[d.phase] ?? 0);
      const doubled = d.hp <= (T.phaseEnd[d.phase] ?? 0) + Math.trunc(span * S.doubleAtPct / 100);
      if (doubled && d.rep === 0) { d.rep = 1; d.t = 0; } else startAttack(arena, d, p);
    }
  } else if (d.attack === "fan") {
    const F = T.fan;
    if (d.t === F.telegraph) {
      const ox = d.x + d.facing * 6 * SUB, oy = d.y - 16 * SUB;
      const [ux, uy] = aim(ox, oy, pc, pcy, F.speed);
      const half = (F.count - 1) / 2; const pale = (d.cycleIndex * 2 + 1) % F.count;
      for (let k = -half; k <= half; k++) {
        const vx = ux - Math.trunc(uy * k * F.spread / 256), vy = uy + Math.trunc(ux * k * F.spread / 256);
        push(d.shots, shot(k + half === pale ? "paleDagger" : "dagger", ox, oy, vx, vy, F.life));
      }
    }
    if (d.t >= F.telegraph + F.recovery) startAttack(arena, d, p);
  } else if (d.attack === "pillars") {
    const P = T.pillars;
    if (d.t === 1) {
      const c = Math.floor(pc / SUB / 16);
      const cols: number[] = [];
      for (const col of [c, c - P.gap, c + P.gap]) {
        const v = Math.max(2, Math.min(27, col));
        if (!cols.includes(v) && !d.pillars.some(pl => pl.col === v)) cols.push(v);
      }
      for (const col of cols) d.pillars.push({ col, t: 0 });
    }
    if (d.t >= P.end) startAttack(arena, d, p);
  } else if (d.attack === "crows") {
    const C = T.crows;
    if (d.t === C.telegraph) for (let i = 0; i < C.count; i++) {
      const c = shot("crow", d.x - d.facing * (8 + i * 10) * SUB, (arena.floor - 120 + i * 13) * SUB, d.facing * (140 + i * 28), 0, C.life);
      c.ty = c.y; c.tx = i; push(d.shots, c);
    }
    if (d.t >= C.end) startAttack(arena, d, p);
  } else if (d.attack === "slam") {
    const S = T.slam;
    if (d.t > S.crouch && d.t <= S.crouch + S.air) {
      const age = d.t - S.crouch; const left = S.crouch + S.air - d.t;
      d.x += Math.trunc((d.targetX - d.x) / (left + 1));
      d.y = arena.floor * SUB - Math.trunc(4 * S.apex * age * (S.air - age) * SUB / (S.air * S.air));
      if (age === 1) d.facing = d.targetX < d.x ? -1 : 1;
    }
    if (d.t === S.crouch + S.air) {
      d.x = d.targetX; d.y = arena.floor * SUB;
      for (const dir of [-1, 1]) push(d.shots, shot("wave", d.x, (arena.floor - 4) * SUB, dir * S.waveSpeed, 0, S.waveLife));
      if (d.targetSeg >= 0) { d.segMask &= ~(1 << d.targetSeg); d.segTimers[d.targetSeg] = T.pitFrames; events |= EV_DARK_FLOOR; }
    }
    if (d.t >= S.crouch + S.air + S.recovery) startAttack(arena, d, p);
  } else if (d.attack === "lazy") {
    if (d.t >= (T.lazy[d.phase] ?? 70)) startAttack(arena, d, p);
  } else if (d.attack === "whip") {
    if (d.t >= T.whip.end) startAttack(arena, d, p);
  } else if (d.attack === "orbs") {
    const O = T.orbs;
    if (d.t === 1) for (let i = 0; i < O.count; i++) {
      const o = shot("orb", d.x, d.y - 13 * SUB, 0, 0, O.orbit + i * O.gap + O.life); o.tx = i; push(d.shots, o);
    }
    if (d.t >= O.end) startAttack(arena, d, p);
  } else if (d.attack === "echo") {
    const E = T.echo;
    if (d.t === E.telegraph) for (const delay of E.delays) if (d.clones.length < E.max) d.clones.push({ delay, age: 0 });
    if (d.t >= E.end) startAttack(arena, d, p);
  } else if (d.attack === "cages") {
    const G = T.cages;
    if (d.t === 1) for (const col of G.cols) if (!d.cages.some(c => c.col === col)) d.cages.push({ col, t: 0 });
    if (d.t >= G.end) startAttack(arena, d, p);
  } else if (d.attack === "dash") {
    const D = T.dash;
    if (d.t === 1) {
      // Lock a straight path through the player; shorten it until it ends inside the arena.
      const ox = d.x, oy = d.y - 13 * SUB;
      const [ux, uy] = aim(ox, oy, pc, pcy, 256);
      let len = D.length, ex = ox, ey = oy;
      for (; len > 40; len -= 8) {
        ex = ox + ux * len; ey = oy + uy * len;
        if (ex > (arena.left + 14) * SUB && ex < (arena.right - 14) * SUB && ey < (arena.floor - 4) * SUB && ey > (arena.floor - 150) * SUB) break;
      }
      d.dashX0 = ox; d.dashY0 = oy; d.dashX1 = ex; d.dashY1 = ey; d.facing = ex < ox ? -1 : 1;
    }
    if (d.t > D.telegraph && d.t <= D.telegraph + D.frames) {
      const k = d.t - D.telegraph;
      d.x = d.dashX0 + Math.trunc((d.dashX1 - d.dashX0) * k / D.frames);
      d.y = d.dashY0 + Math.trunc((d.dashY1 - d.dashY0) * k / D.frames) + 13 * SUB;
    }
    if (d.t === D.telegraph + D.frames) d.flameT = D.flame;
    if (d.t >= D.telegraph + D.frames + D.recovery) startAttack(arena, d, p);
  } else if (d.attack === "nova") {
    const N = T.nova;
    if (d.t === N.travel || d.t === N.travel + N.second) {
      const rot = d.t === N.travel ? 0 : 1;
      for (let i = 0; i < N.count; i++) {
        const a = (i * 2 + rot) % 24;
        push(d.shots, shot("ember", d.x, d.y - 13 * SUB, Math.trunc((COS24[a] ?? 0) * N.speed / 256), Math.trunc((COS24[(a + 18) % 24] ?? 0) * N.speed / 256), N.life));
      }
    }
    if (d.t >= N.end) startAttack(arena, d, p);
  } else if (d.attack === "combo") {
    // C1: three telegraphed dashes along the ground, then a slam.
    const K = T.combo; const r = Math.floor((d.t - 1) / K.rep), lt = (d.t - 1) % K.rep + 1;
    if (r < 3) {
      if (lt === 1) { d.dashX0 = d.x; d.targetX = Math.max((arena.left + 20) * SUB, Math.min((arena.right - 20) * SUB, pc)); }
      if (lt === K.telegraph) d.facing = d.targetX < d.x ? -1 : 1;
      if (lt > K.telegraph && lt <= K.telegraph + K.frames) d.x = d.dashX0 + Math.trunc((d.targetX - d.dashX0) * (lt - K.telegraph) / K.frames);
    }
    if (d.t === 3 * K.rep + K.slamCrouch) for (const dir of [-1, 1]) push(d.shots, shot("wave", d.x, (arena.floor - 4) * SUB, dir * T.slam.waveSpeed, 0, T.slam.waveLife));
    if (d.t >= 3 * K.rep + K.slamEnd) startAttack(arena, d, p);
  } else if (d.attack === "hellfire") {
    // C2: eruptions march away from him, leaving two two-column gaps.
    const H = T.hellfire; const k = d.t - 1;
    if (k >= 0 && k % H.step === 0) {
      const i = k / H.step; const n = H.last - H.first + 1;
      if (i < n) {
        const fromRight = d.x > (arena.left + arena.right) * SUB / 2;
        const col = fromRight ? H.last - i : H.first + i;
        const ga = 7 + (d.cycleIndex * 3) % 5, gb = 18 + (d.cycleIndex * 2) % 5;
        if (col !== ga && col !== ga + 1 && col !== gb && col !== gb + 1) {
          const g = shot("geyser", (col * 16 + 8) * SUB, arena.floor * SUB, 0, 0, H.marker + H.active); g.tx = col; push(d.shots, g);
        }
      }
    }
    if (d.t >= H.end) startAttack(arena, d, p);
  } else if (d.attack === "storm") {
    const E = T.storm;
    if (d.t === E.telegraph) for (const delay of E.delays) if (d.clones.length < 3) d.clones.push({ delay, age: 0 });
    if (d.t >= E.end) startAttack(arena, d, p);
  } else if (d.attack === "meteor") {
    // C4: three waves of marked impacts; each meteor leaves slow shards.
    const M = T.meteor; const w = M.waves.indexOf(d.t);
    if (w >= 0) {
      const feet = p.y + 18 * SUB; const shift = (w % 2) * M.spread / 2;
      for (const dx of [0, -M.spread - shift, M.spread + shift]) {
        const tx = Math.max((arena.left + 16) * SUB, Math.min((arena.right - 16) * SUB, pc + dx * SUB));
        const m = shot("meteor", tx, 0, 0, 0, M.marker + M.impact); m.tx = tx; m.ty = dx === 0 ? feet : arena.floor * SUB; push(d.shots, m);
      }
    }
    if (d.t >= M.end) startAttack(arena, d, p);
  } else if (d.attack === "beam") {
    // C5: a warning line, then a 20 px beam sweeping from the player's side across the arena.
    const B = T.beam;
    if (d.t === 1) { const fromLeft = pc < (arena.left + arena.right) * SUB / 2; d.targetX = (fromLeft ? arena.left + 12 : arena.right - 12) * SUB; d.rep = fromLeft ? 1 : -1; }
    if (d.t > B.warn && d.t <= B.warn + B.sweep) d.targetX += d.rep * B.speed;
    if (d.t >= B.end) startAttack(arena, d, p);
  } else if (d.attack === "mirror") {
    if (d.t >= T.mirror.end) startAttack(arena, d, p);
  } else if (d.attack === "blacksun") {
    // C7: charge; on failure, three ground shock rings that can be jumped or dashed.
    const S = T.blackSun;
    if (d.t > S.charge && S.rings.includes(d.t - S.charge - 1)) for (const dir of [-1, 1]) push(d.shots, shot("wave", S.x * SUB, (arena.floor - 4) * SUB, dir * T.slam.waveSpeed, 0, T.slam.waveLife + 40));
    if (d.t >= S.charge + S.ringEnd) startAttack(arena, d, p);
  } else if (d.attack === "stun") {
    if (d.t >= T.blackSun.stun) startAttack(arena, d, p);
  }

  // Phase 2: he hovers over the pit, drifting between heights, and lands on the island for the nova and the lazy stance.
  if (d.phase === 1 && !(d.attack === "dash" && d.t <= T.dash.telegraph + T.dash.frames)) {
    const H = T.hover; const I = T.island; const pf = d.phaseFrame;
    const rest = d.attack === "nova" || d.attack === "lazy";
    const tx = rest ? (I.x + I.w / 2) * SUB : ((arena.left + arena.right) / 2 + (SINE[(pf >> 5) & 15] ?? 0) * H.ampX) * SUB;
    const ty = rest ? I.y * SUB : (arena.floor - H.baseY) * SUB + Math.trunc((SINE[((pf >> 4) + 5) & 15] ?? 0) * H.ampY * SUB / 16);
    d.x += Math.max(-H.speed, Math.min(H.speed, tx - d.x));
    d.y += Math.max(-H.speed, Math.min(H.speed, ty - d.y));
  }

  // Phase 3: grounded and fast; he rises for the meteors, the beam and the Black Sun.
  if (d.phase === 2) {
    const G = T.ground; const S = T.blackSun;
    const up = d.attack === "meteor" || d.attack === "beam" || (d.attack === "blacksun");
    const tx = up ? (d.attack === "blacksun" ? S.x * SUB : ((arena.left + arena.right) / 2) * SUB) : d.x;
    const ty = up ? (d.attack === "blacksun" ? (S.y + 26) * SUB : (arena.floor - 112) * SUB) : arena.floor * SUB;
    d.x += Math.max(-G.speed, Math.min(G.speed, tx - d.x));
    d.y += Math.max(-G.speed, Math.min(G.speed, ty - d.y));
  }

  // Floor segments re-form.
  for (let i = 0; i < d.segTimers.length; i++) {
    const timer = d.segTimers[i] ?? 0;
    if (timer > 0) { d.segTimers[i] = timer - 1; if (timer === 1) d.segMask |= 1 << i; }
  }

  // Player hurt.
  const pb = { x: Math.floor(p.x / SUB), y: Math.floor(p.y / SUB) + (p.crouched ? 8 : 0), w: 10, h: p.crouched ? 10 : 18 };
  const hurt = (fromX: number): boolean => {
    if (d.invuln > 0 || p.dashTimer > 0) return false;
    d.invuln = T.invuln; events |= EV_BOSS_HURT;
    if (absorbHit()) return true;
    d.playerHp--; d.flawless = false;
    p.vx = (pc < fromX ? -1 : 1) * 900; p.vy = -700;
    return true;
  };

  // Pillars: rising columns hurt, solid columns are collision, then they shatter.
  const P = T.pillars;
  for (const pl of d.pillars) {
    pl.t++;
    const top = arena.floor - pillarHeight(pl);
    const box = { x: pl.col * 16, y: top, w: 16, h: arena.floor - top };
    if (pl.t > P.marker && pl.t < P.marker + P.rise && box.h > 0 && overlaps(pb, box)) hurt(box.x * SUB + 8 * SUB);
    if (pl.t === P.marker + P.rise && overlaps(pb, box)) { p.y = (top - 18) * SUB; p.vy = 0; }
    if (pl.t >= P.marker + P.rise + P.solid) {
      const sx = (pl.col * 16 + 8) * SUB, sy = top * SUB;
      for (const [vx, vy] of [[-300, -500], [-120, -660], [120, -660], [300, -500]] as const) push(d.shots, shot("shard", sx, sy, vx, vy, P.shardLife));
      pl.t = -1;
    }
  }
  d.pillars = d.pillars.filter(pl => pl.t >= 0);

  if (d.phase === 1) {
    // Crumble island: stable after the first step, flickers, disappears, then returns.
    const I = T.island;
    if (d.crumble > 0) { d.crumble++; if (d.crumble >= I.stable + I.flicker + I.gone) d.crumble = 0; }
    else if (p.onGround && Math.floor(p.y / SUB) + 18 === I.y && pb.x + pb.w > I.x && pb.x < I.x + I.w) d.crumble = 1;
    for (const chain of darkChains(arena, d)) if (chain.active && overlaps(pb, chain.box)) hurt(chain.dir > 0 ? (arena.left - 8) * SUB : (arena.right + 8) * SUB);
    // Cages: a falling cage hurts, a landed cage is a wall.
    const G = T.cages;
    for (const c of d.cages) {
      c.t++;
      const box = cageBox(arena, c);
      if (box.state === "falling" && overlaps(pb, box)) hurt((box.x + 8) * SUB);
      if (c.t === G.marker + G.fall && overlaps(pb, box)) { p.y = (box.y - 18) * SUB; p.vy = 0; }
      if (c.t >= G.marker + G.fall + G.solid || (c.col === G.cols[1] && box.state === "solid" && !islandSolid(d))) c.t = -1;
    }
    d.cages = d.cages.filter(c => c.t >= 0);
    // Shadow dash: his body hurts while he crosses, then the path burns.
    const D = T.dash;
    const core = darkBody(d);
    if (d.attack === "dash" && d.t > D.telegraph && d.t <= D.telegraph + D.frames && overlaps(pb, { x: core.x + 3, y: core.y + 4, w: 10, h: 18 })) hurt(d.x);
    if (d.flameT > 0) {
      d.flameT--;
      for (const pt of dashPoints(d)) if (overlaps(pb, { x: pt.x - D.radius, y: pt.y - D.radius, w: D.radius * 2, h: D.radius * 2 })) { hurt(pt.x * SUB); break; }
    }
  }

  // Echo clones (phase 2 and the phase-3 storm) replay the player's own path.
  {
    const E = T.echo;
    for (const c of d.clones) {
      c.age++;
      const at = clonePosition(d, c);
      // The solid core is a little smaller than the drawn shadow, so grazing your echo is forgiven.
      if (at && c.age >= E.fade && overlaps(pb, { x: Math.floor(at.x / SUB) + 1, y: Math.floor(at.y / SUB) + 2, w: 8, h: 14 })) hurt(at.x - p.facing * SUB);
    }
    d.clones = d.clones.filter(c => c.age < E.life);
  }
  if (d.phase === 2) {
    // The tide: lava above your feet burns and throws you up.
    const tide = darkTide(d);
    if (tide.height > 0 && pb.y + pb.h > arena.floor - tide.height + 2 && hurt(pc)) { p.vy = -1300; p.vx = 0; }
    const K = T.combo; const lt = (d.t - 1) % K.rep + 1;
    const core = darkBody(d);
    if (d.attack === "combo" && d.t <= 3 * K.rep && lt > K.telegraph && lt <= K.telegraph + K.frames && overlaps(pb, { x: core.x + 2, y: core.y + 4, w: 12, h: 22 })) hurt(d.x);
    const beam = beamBox(arena, d);
    if (beam && beam.active && overlaps(pb, beam)) hurt(beam.x * SUB + 10 * SUB);
  }

  const slash = darkSlashBox(d);
  if (slash && overlaps(pb, slash)) hurt(d.x);
  if (d.attack === "slam" && d.t >= T.slam.crouch + T.slam.air - 8 && d.t <= T.slam.crouch + T.slam.air + 4 && overlaps(pb, darkBody(d))) hurt(d.x);

  for (const s of d.shots) {
    if (s.life <= 0) continue;
    const ox = s.x, oy = s.y;
    s.age++; s.life--;
    if (s.kind === "crow") {
      const C = T.crows;
      if (s.age < C.lockAt) {
        s.x += s.vx;
        if (s.x < (arena.left + 10) * SUB || s.x > (arena.right - 10) * SUB) s.vx = -s.vx;
        s.y = s.ty + (SINE[((s.age >> 2) + s.tx * 3) & 15] ?? 0) * SUB;
      } else if (s.age === C.lockAt) { s.tx = pc; s.ty = pcy; s.vx = 0; s.vy = 0; }
      else if (s.age === C.diveAt) { [s.vx, s.vy] = aim(s.x, s.y, s.tx, s.ty, C.diveSpeed); }
      else if (s.age > C.diveAt) { s.x += s.vx; s.y += s.vy; if (s.y >= arena.floor * SUB) s.life = 0; }
    } else if (s.kind === "orb") {
      // B2: orbit him, then fire one by one.
      const O = T.orbs; const fireAt = O.orbit + s.tx * O.gap;
      if (s.age < fireAt) {
        const a = (s.age >> 2) + s.tx * 2;
        s.x = d.x + Math.trunc((SINE[(a + 4) & 15] ?? 0) * O.radius * SUB / 16);
        s.y = d.y - 13 * SUB + Math.trunc((SINE[a & 15] ?? 0) * O.radius * SUB / 16);
      } else if (s.age === fireAt) [s.vx, s.vy] = aim(s.x, s.y, pc, pcy, O.speed);
      else { s.x += s.vx; s.y += s.vy; }
    } else if (s.kind === "geyser") {
      if (s.age > T.hellfire.marker && overlaps(pb, geyserBox(arena, s))) hurt(s.x);
      continue;
    } else if (s.kind === "meteor") {
      const M = T.meteor;
      s.x = s.tx; s.y = s.ty - Math.max(0, M.marker - s.age) * 6 * SUB;
      if (s.age >= M.marker) {
        const r = M.radius; const cx = Math.floor(s.tx / SUB), cy = Math.floor(s.ty / SUB);
        if (overlaps(pb, { x: cx - r, y: cy - r, w: r * 2, h: r })) hurt(s.tx);
        if (s.age === M.marker) for (const vx of [-220, 220]) push(d.shots, shot("shard", s.tx, s.ty - 4 * SUB, vx, -420, M.shardLife));
      }
      continue;
    } else if (s.kind === "paleDagger" && (s.flags & SHOT_REFLECTED)) {
      if (darkTangible(d)) [s.vx, s.vy] = aim(s.x, s.y, d.x, d.y - 13 * SUB, T.reflectSpeed);
      s.x += s.vx; s.y += s.vy;
      if (darkTangible(d) && overlaps({ x: Math.floor(s.x / SUB) - 3, y: Math.floor(s.y / SUB) - 3, w: 6, h: 6 }, darkBody(d))) {
        s.life = 0; events |= damageDark(d, T.dmgReflect) | EV_DARK_REFLECT;
        if (halted(d)) return { events, lethal: false };
      }
      continue;
    } else {
      if (s.kind === "shard") s.vy += P.gravity;
      s.x += s.vx; s.y += s.vy;
    }
    const harmful = s.kind === "crow" ? s.age > T.crows.diveAt : s.kind === "orb" ? s.age > T.orbs.orbit + s.tx * T.orbs.gap : true;
    const r = shotRadius(s.kind);
    const swept = { x: Math.floor(Math.min(ox, s.x) / SUB) - r, y: Math.floor(Math.min(oy, s.y) / SUB) - r, w: Math.ceil(Math.abs(ox - s.x) / SUB) + r * 2, h: Math.ceil(Math.abs(oy - s.y) / SUB) + r * 2 };
    if (harmful && overlaps(pb, swept)) { hurt(s.x); if (s.kind !== "wave") s.life = 0; }
    if (s.x < arena.left * SUB || s.x > arena.right * SUB || s.y > (arena.floor + 48) * SUB || s.y < -64 * SUB) s.life = 0;
  }
  d.shots = d.shots.filter(s => s.life > 0);
  return { events, lethal: d.playerHp <= 0 };
}

/** Breakable floor and risen pillars applied on top of the authored tiles. */
const collisionCache = new WeakMap<object, Map<string, { tiles: string[] }>>();
export function darkCollisionTiles(tiles: string[], arena: FinaleArena, d: DarkState): string[] {
  const cols = darkSolidColumns(d);
  const cages = d.cages.map(c => cageBox(arena, c)).filter(b => b.state === "solid");
  if (d.segMask === FULL_SEGMENTS && cols.length === 0 && cages.length === 0) return tiles;
  let cache = collisionCache.get(tiles);
  if (!cache) { cache = new Map(); collisionCache.set(tiles, cache); }
  const key = `${d.segMask}|${cols.join(".")}|${cages.map(b => `${b.x}.${b.y}`).join(",")}`;
  const prior = cache.get(key);
  if (prior) return prior.tiles;
  const rows = tiles.map(r => r.split(""));
  const floorRow = Math.floor(arena.floor / 16);
  for (let i = 0; i < DARK_TUNING.segCount; i++) {
    if (d.segMask & (1 << i)) continue;
    const b = segmentBounds(i);
    for (let x = b.x / 16; x < (b.x + b.w) / 16; x++) { const row = rows[floorRow]; if (row) row[x] = "."; }
  }
  for (const col of cols) for (let y = floorRow - DARK_TUNING.pillars.tiles; y < floorRow; y++) { const row = rows[y]; if (row) row[col] = "#"; }
  for (const b of cages) for (let y = b.y / 16; y < (b.y + b.h) / 16; y++) { const row = rows[y]; if (row) row[b.x / 16] = "#"; }
  const result = rows.map(r => r.join(""));
  cache.set(key, { tiles: result });
  if (cache.size > 64) cache.clear();
  return result;
}

export function hashDark(d: DarkState): string {
  return [d.phase, d.started ? 1 : 0, d.cleared ? 1 : 0, d.x, d.y, d.facing, d.hp, d.playerHp, d.invuln, d.hitFlash,
    d.attack, d.cyclePos, d.cycleIndex, d.t, d.rep, d.targetX, d.targetSeg, d.meleeLatch ? 1 : 0, d.segMask, d.segTimers.join("."),
    d.pillars.map(p => `${p.col}:${p.t}`).join(";"), d.phaseFrame, d.flawless ? 1 : 0,
    d.shots.map(s => `${s.kind}:${s.x}:${s.y}:${s.vx}:${s.vy}:${s.life}:${s.age}:${s.tx}:${s.ty}:${s.flags}`).join(";"),
    d.landing, d.transition, d.flawlessMask, d.crumble, d.dashX0, d.dashY0, d.dashX1, d.dashY1, d.flameT,
    d.clones.map(c => `${c.delay}.${c.age}`).join(";"), d.cages.map(c => `${c.col}.${c.t}`).join(";"), d.hist.join("."), d.crystals, d.sunDone ? 1 : 0].join(":");
}
