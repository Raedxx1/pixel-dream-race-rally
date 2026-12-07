// Deterministic fixed-step simulation (60 steps/s). Integer math only:
// positions and velocities are in subpixels (1px = 256). No clocks, no randomness.
import { IN_AIM_DOWN, IN_AIM_LEFT, IN_AIM_RIGHT, IN_AIM_UP, IN_ATTACK, IN_RANGED, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "./input";
import { TILE, tileAt, type Level } from "./level";
import { activePlatformMask, collisionLevel, gateOpen, platformPosition, platformSolid, pressStageSwitches, stageHits, ziplinePoint } from "./stageMechanics";
import { breakCages, breakCrystal, darkMirror, mirrorShot, createDark, damageDark, darkBody, darkCollisionTiles, darkMechanics, darkTangible, hashDark, killCrow, reflectDarkShot, shotRadius, updateFinale, DARK_TUNING, type DarkState } from "./dark";
import { bossBody, damageBoss, createBoss, hashBoss, updateBoss, type BossState } from "./boss";
import { createAirState, hashAir, stepAir, type AirState } from "./air";
import { CAMPAIGN_LEVELS } from "./level";
import { CARD_SEASON_SEED, addCard, cardStats, chestPickCount, emptyLoadout, normalizeLoadout, rollOffer, type Loadout } from "./cards";

export const SUB = 256;
export const STEP_HZ = 60;

export const PW = 10;
export const PH = 18;
export const PH_CROUCH = 10;

export const C = {
  runMax: 666,
  crouchMax: 300,
  accelGround: 70,
  accelAir: 45,
  frictionGround: 90,
  frictionAir: 30,
  overspeedDecay: 18,
  gravity: 64,
  gravityApex: 34,
  apexBand: 220,
  maxFall: 1536,
  wallSlideMax: 384,
  jumpV: 1100,
  wallJumpVX: 800,
  wallJumpVY: 1000,
  wallJumpLock: 8,
  coyote: 6,
  buffer: 6,
  dashFrames: 10,
  dashSpeed: 1400,
  dashDiag: 1000,
  bombV: 1300,
  bombPush: 250,
  slideFrames: 22,
  slideSpeed: 1000,
  slideDecay: 18,
  springV: 2500,
  respawnFrames: 30,
  attackCooldown: 24,
  attackFrames: 10,
  chargeFrames: 30,
  finisherCooldown: 180,
  shotSpeed: 1536,
  chargedSpeed: 2048,
  shotLife: 45,
  chargedLife: 12,
  rangedCooldown: 24,
  rangedFrames: 12,
} as const;

// Shared attack timings and geometry: renderer and replay use the same values.
export const ENEMY_COMBAT = {
  guardWindup: 30, guardLock: 10, guardActive: 8, guardPunch: 12,
  guardRecovery: 30, guardCooldown: 42, guardReach: 24,
  droneCharge: 48, droneLock: 12, droneRecovery: 22, droneCooldown: 105,
  shotSpeed: 480, shotLife: 180, shotRadius: 3,
} as const;

// Cosmetic event flags emitted per step; renderer reads them, sim never does.
export const EV_JUMP = 1;
export const EV_WALLJUMP = 2;
export const EV_DASH = 4;
export const EV_BOMB = 8;
export const EV_DIE = 16;
export const EV_SPRING = 32;
export const EV_CHECKPOINT = 64;
export const EV_FINISH = 128;
export const EV_LAND = 256;
export const EV_SLIDE = 512;
export const EV_ATTACK = 1024;
export const EV_KILL = 2048;
export const EV_ENEMY_HIT = 4096;
export const EV_SHOT_BREAK = 8192;
export const EV_SWITCH = 16384;
export const EV_PLAYER_SHOT = 262144;
export const EV_CHARGE_READY = 524288;
export const EV_FINISHER = 1048576;
export const EV_SHIELD_ABSORB = 2097152;
export const EV_CHEST_OPEN = 4194304;
export const EV_CARD_PICK = 8388608;
export const EV_FALL_SAVE = 16777216;
export const EV_EARTHQUAKE = 33554432;
export const EV_PHASE = 134217728;
export const EV_PLATFORM_RIDE = 67108864;

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  onGround: boolean;
  wallDir: number;
  coyote: number;
  jumpBuffer: number;
  canCut: boolean;
  dashTimer: number;
  dashAvailable: boolean;
  bombAvailable: boolean;
  slideTimer: number;
  crouched: boolean;
  wallJumpLock: number;
  attackTimer: number;
  attackCooldown: number;
  attackHit: boolean;
  attackDirX: number;
  attackDirY: number;
  charge: number;
  finisherCooldown: number;
  recoil: number;
  rangedTimer: number;
  rangedCooldown: number;
}

export type EnemyKind = "brute" | "flyer";
export type EnemyState = "patrol" | "windup" | "punch" | "recover" | "hover" | "charge" | "throw" | "dead";

export interface Enemy {
  kind: EnemyKind;
  state: EnemyState;
  x: number;
  y: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  baseY: number;
  facing: number;
  timer: number;
  cooldown: number;
  aimX: number;
  aimY: number;
  hp?: number;
  hurt?: number;
  arenaId?: number;
}

export interface EnemyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface PlayerShot extends EnemyShot {
  charged: boolean;
  hitEnemies: number[];
}

export interface SimState {
  frame: number;
  player: Player;
  prevInput: number;
  checkX: number;
  checkY: number;
  checkpointTile: number;
  deaths: number;
  deadTimer: number;
  finished: boolean;
  finishFrame: number;
  events: number;
  enemies: Enemy[];
  shots: EnemyShot[];
  playerShots: PlayerShot[];
  kills: number;
  boost: number;
  combatX: number;
  combatY: number;
  switchMask: number;
  checkpointSwitchMask: number;
  combatMask: number;
  checkpointCombatMask: number;
  zipline: number;
  zipProgress: number;
  zipCooldown: number;
  platform: number;
  phaseMask: number;
  boss: BossState | null;
  dark: DarkState | null;
  air: AirState | null;
  loadout: Loadout;
  lootSeed: number;
  shields: number;
  invuln: number;
  claimedChestMask: number;
  lastSafeX: number;
  lastSafeY: number;
  pendingChest: number;
  /** Finale only: the phase a halted transition leads to, or -1. Completed by the untimed cinematic or the verifier. */
  pendingTransition: number;
  pendingOffer: number[];
  pendingPicks: number[];
  chestX: number;
  chestY: number;
  fallSaveReady: boolean;
  quakeArmed: boolean;
  bossHits: number;
}

function spawnPlayer(tx: number, ty: number): Player {
  return {
    x: (tx * TILE + (TILE - PW) / 2) * SUB,
    y: ((ty + 1) * TILE - PH) * SUB,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    wallDir: 0,
    coyote: 0,
    jumpBuffer: 0,
    canCut: false,
    dashTimer: 0,
    dashAvailable: true,
    bombAvailable: true,
    slideTimer: 0,
    crouched: false,
    wallJumpLock: 0,
    attackTimer: 0,
    attackCooldown: 0,
    attackHit: false,
    attackDirX: 1,
    attackDirY: 0,
    charge: 0, finisherCooldown: 0, recoil: 0, rangedTimer: 0, rangedCooldown: 0,
  };
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function enemyBox(e: Enemy): Box {
  return { x: Math.floor(e.x / SUB), y: Math.floor(e.y / SUB), w: e.w, h: e.h };
}

function clearSpawnArea(level: Level, x: number, y: number, w: number, h: number): boolean {
  const left = Math.floor(x / TILE);
  const right = Math.floor((x + w - 1) / TILE);
  const top = Math.max(0, Math.floor(y / TILE));
  const bottom = Math.min(level.height - 1, Math.floor((y + h - 1) / TILE));
  for (let tx = left; tx <= right; tx++) {
    for (let ty = top; ty <= bottom; ty++) {
      const tile = tileAt(level, tx, ty);
      if (tile === "#" || tile === "^" || tile === "L") return false;
    }
  }
  return true;
}

function spawnEnemies(level: Level): Enemy[] {
  if (level.difficulty !== undefined) {
    // Authored world encounters are validated in place, not discarded near checkpoints.
    return level.enemies.flatMap(marker => {
      const flyer = marker.kind !== "brute";
      const floor = (flyer ? marker.ty + 4 : marker.ty + 1) * TILE;
      const x = marker.tx * TILE + 8 - 12;
      const y = floor - (flyer ? 76 : 26);
      if (!clearSpawnArea(level, x, y, 24, flyer ? 20 : 26)) return [];
      const enemy: Enemy = { kind: flyer ? "flyer" : "brute", state: flyer ? "hover" : "patrol", x: x * SUB, y: y * SUB,
        w: 24, h: flyer ? 20 : 26, minX: (x - 18) * SUB, maxX: (x + 18) * SUB,
        baseY: flyer ? y * SUB : floor * SUB, facing: -1, timer: 0, cooldown: flyer ? 80 : 0, aimX: 0, aimY: 0,
        ...(marker.arenaId === undefined ? {} : { arenaId: marker.arenaId }), };
      return [enemy];
    });
  }
  const checkpointXs: number[] = [];
  let goalX = level.width - 1;
  for (let tx = 0; tx < level.width; tx++) {
    for (let ty = 0; ty < level.height; ty++) {
      const tile = tileAt(level, tx, ty);
      if (tile === "C") checkpointXs.push(tx);
      else if (tile === "G") goalX = tx;
    }
  }

  // Keep the opening, each checkpoint, and the goal approach calm and readable.
  const protectedTile = (tx: number) =>
    tx <= level.startX + 6 ||
    tx >= goalX - 6 ||
    checkpointXs.some((checkpointX) => Math.abs(tx - checkpointX) <= 4);

  const surfaces: { tx: number; ty: number }[] = [];
  for (let tx = 2; tx < level.width - 2; tx++) {
    if (protectedTile(tx)) continue;
    for (let ty = 1; ty < level.height; ty++) {
      if (tileAt(level, tx, ty) !== "#" || tileAt(level, tx, ty - 1) === "#" || tileAt(level, tx, ty - 1) === "^" || tileAt(level, tx, ty - 1) === "L") continue;
      if (tileAt(level, tx, ty - 2) === "#") continue;
      surfaces.push({ tx, ty });
      break;
    }
  }

  // Enemies patrol only level platforms, not stepped slopes where they would float or clip.
  const runs: { tx: number; ty: number }[][] = [];
  for (const surface of surfaces) {
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (run && last && surface.tx === last.tx + 1 && surface.ty === last.ty) run.push(surface);
    else runs.push([surface]);
  }

  const candidates: { run: { tx: number; ty: number }[]; centerTx: number; floorY: number; canFly: boolean; score: number }[] = [];
  for (const run of runs) {
    // Three tiles leave a small but usable patrol lane after accounting for the enemy's body.
    if (run.length < 3) continue;
    const middle = run[Math.floor(run.length / 2)];
    if (!middle) continue;
    const floorY = middle.ty * TILE;
    const centerX = middle.tx * TILE + TILE / 2;
    const groundClear = clearSpawnArea(level, centerX - 22, floorY - 42, 44, 40);
    if (!groundClear) continue;
    const canFly = clearSpawnArea(level, centerX - 22, floorY - 108, 44, 84);
    candidates.push({ run, centerTx: middle.tx, floorY, canFly, score: run.length + (canFly ? 2 : 0) });
  }

  // Keep authored encounters from each level, while validating their platform,
  // headroom, and distance from the start, checkpoints, and goal above.
  const selected: { candidate: (typeof candidates)[number]; kind: "brute" | "flyer" }[] = [];
  const available = new Set(candidates);
  for (const marker of level.enemies) {
    const kind = marker.kind === "brute" ? "brute" : "flyer";
    const markerFloor = marker.kind === "flyer" ? marker.ty + 4 : marker.ty + 1;
    const candidate = candidates
      .filter((entry) => available.has(entry))
      .filter((entry) => kind === "brute" || entry.canFly)
      .filter((entry) => { const first = entry.run[0]; return first && Math.abs(first.ty - markerFloor) <= 2; })
      .sort((a, b) =>
        Math.abs(a.centerTx - marker.tx) - Math.abs(b.centerTx - marker.tx) || b.score - a.score,
      )[0];
    if (!candidate || Math.abs(candidate.centerTx - marker.tx) > 6) continue;
    if (selected.some(({ candidate: prior }) => Math.abs(prior.centerTx - candidate.centerTx) < 8)) continue;
    available.delete(candidate);
    selected.push({ candidate, kind });
  }
  selected.sort((a, b) => a.candidate.centerTx - b.candidate.centerTx);

  const enemies: Enemy[] = [];
  for (const { candidate, kind } of selected) {
    const { run, centerTx, floorY, canFly } = candidate;
    const first = run[0];
    const last = run[run.length - 1];
    if (!first || !last) continue;

    if (kind === "flyer" && canFly) {
      const fx = (centerTx * TILE + TILE / 2) * SUB;
      const baseY = (floorY - 76) * SUB;
      enemies.push({
        kind: "flyer", state: "hover", x: fx - 12 * SUB, y: baseY, w: 24, h: 20,
        minX: fx - 24 * SUB, maxX: fx, baseY, facing: -1, timer: enemies.length * 17, cooldown: 80, aimX: fx, aimY: baseY,
      });
      continue;
    }

    const minX = (first.tx * TILE + 2) * SUB;
    const maxX = ((last.tx + 1) * TILE - 26) * SUB;
    enemies.push({
      kind: "brute", state: "patrol", x: (centerTx * TILE + TILE / 2 - 12) * SUB, y: (floorY - 26) * SUB,
      w: 24, h: 26, minX, maxX: Math.max(minX, maxX), baseY: floorY * SUB, facing: -1, timer: 0, cooldown: 0, aimX: 0, aimY: 0,
    });
  }
  return enemies;
}

export function createSim(level: Level, loadout: readonly number[] = emptyLoadout(), lootSeed = CARD_SEASON_SEED): SimState {
  const cards = normalizeLoadout(loadout);
  const stats = cardStats(cards);
  const start = spawnPlayer(level.startX, level.startY);
  return {
    frame: 0,
    player: start,
    prevInput: 0,
    checkX: level.startX,
    checkY: level.startY,
    checkpointTile: -1,
    deaths: 0,
    deadTimer: 0,
    finished: false,
    finishFrame: 0,
    events: 0,
    enemies: spawnEnemies(collisionLevel(level, 0)),
    shots: [],
    playerShots: [],
    kills: 0,
    boost: 0,
    combatX: 0,
    combatY: 0,
    switchMask: 0,
    checkpointSwitchMask: 0,
    combatMask: 0,
    checkpointCombatMask: 0,
    zipline: -1,
    zipProgress: 0,
    zipCooldown: 0,
    platform: -1,
    phaseMask: activePlatformMask(level, 0),
    boss: level.boss ? createBoss(level.boss) : null,
    dark: level.finale ? createDark(level.finale) : null,
    air: level.aerial ? createAirState(stats.fallSave) : null,
    loadout: cards,
    lootSeed: lootSeed >>> 0,
    shields: stats.shieldCapacity,
    invuln: 0,
    claimedChestMask: 0,
    lastSafeX: start.x,
    lastSafeY: start.y,
    pendingChest: -1,
    pendingTransition: -1,
    pendingOffer: [],
    pendingPicks: [],
    chestX: 0,
    chestY: 0,
    fallSaveReady: stats.fallSave,
    quakeArmed: false,
    bossHits: 0,
  };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function playerBox(p: Player, crouched = p.crouched): Box {
  const px = Math.floor(p.x / SUB);
  const py = Math.floor(p.y / SUB);
  return crouched ? { x: px, y: py + PH - PH_CROUCH, w: PW, h: PH_CROUCH } : { x: px, y: py, w: PW, h: PH };
}

function solidIn(level: Level, b: Box): boolean {
  const x0 = Math.floor(b.x / TILE);
  const x1 = Math.floor((b.x + b.w - 1) / TILE);
  const y0 = Math.floor(b.y / TILE);
  const y1 = Math.floor((b.y + b.h - 1) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(level, tx, ty) === "#") return true;
  return false;
}

function offset(b: Box, dx: number, dy: number): Box {
  return { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h };
}

function moveAxis(level: Level, s: SimState, axis: "x" | "y"): boolean {
  const p = s.player;
  const v = axis === "x" ? p.vx : p.vy;
  const pos = axis === "x" ? p.x : p.y;
  const target = pos + v;
  let cur = Math.floor(pos / SUB);
  const next = Math.floor(target / SUB);
  const step = next > cur ? 1 : -1;
  const base = playerBox(p);
  const startPx = cur;
  while (cur !== next) {
    const d = cur + step - startPx;
    const test = axis === "x" ? offset(base, d, 0) : offset(base, 0, d);
    if (solidIn(level, test)) {
      const snapped = cur * SUB + (step > 0 ? SUB - 1 : 0);
      if (axis === "x") {
        p.x = snapped;
        p.vx = 0;
      } else {
        p.y = snapped;
        p.vy = 0;
      }
      return true;
    }
    if (stageHits(level, test, s.frame)) {
      if (axis === "x") p.x += d * SUB;
      else p.y += d * SUB;
      die(s);
      return false;
    }
    cur += step;
  }
  if (axis === "x") p.x = target;
  else p.y = target;
  return false;
}

function supportingPlatform(level: Level, s: SimState, frame = s.frame): number {
  const box = playerBox(s.player);
  const feet = box.y + box.h;
  for (const [index, platform] of (level.mechanics?.platforms ?? []).entries()) {
    if (!platformSolid(platform, frame)) continue;
    const point = platformPosition(platform, frame);
    if (box.x + box.w <= point.x || box.x >= point.x + platform.w) continue;
    if (feet >= point.y - 1 && feet <= point.y + 1) return index;
  }
  return -1;
}

function carryPlatformRider(level: Level, s: SimState): boolean {
  const index = supportingPlatform(level, s);
  if (index !== s.platform) {
    s.platform = index;
    if (index >= 0) s.events |= EV_PLATFORM_RIDE;
  }
  if (index < 0) return false;
  const platform = level.mechanics?.platforms?.[index];
  if (!platform?.path) return true;
  const current = platformPosition(platform, s.frame);
  const previous = platformPosition(platform, s.frame - 1);
  const dx = (current.x - previous.x) * SUB;
  const dy = (current.y - previous.y) * SUB;
  if (dx === 0 && dy === 0) return true;
  const vx = s.player.vx;
  const vy = s.player.vy;
  s.player.vx = dx;
  moveAxis(level, s, "x");
  s.player.vy = dy;
  moveAxis(level, s, "y");
  s.player.vx = vx;
  s.player.vy = vy;
  return s.deadTimer === 0;
}

function landOnPlatform(level: Level, s: SimState, previousY: number): boolean {
  const p = s.player;
  if (p.vy < 0) return false;
  const box = playerBox(p);
  const previousFeet = Math.floor(previousY / SUB) + PH;
  const nextFeet = box.y + box.h;
  for (const [index, platform] of (level.mechanics?.platforms ?? []).entries()) {
    if (!platformSolid(platform, s.frame)) continue;
    const current = platformPosition(platform, s.frame);
    const previous = platformPosition(platform, s.frame - 1);
    if (box.x + box.w <= current.x || box.x >= current.x + platform.w) continue;
    if (previousFeet > previous.y + 1 || nextFeet < current.y) continue;
    p.y = (current.y - PH) * SUB;
    p.vy = 0;
    p.onGround = true;
    if (s.platform !== index) {
      s.platform = index;
      s.events |= EV_PLATFORM_RIDE;
    }
    return true;
  }
  return false;
}

function overlapsTile(level: Level, b: Box, ch: string, lowerHalf: boolean): number {
  const x0 = Math.floor(b.x / TILE);
  const x1 = Math.floor((b.x + b.w - 1) / TILE);
  const y0 = Math.floor(b.y / TILE);
  const y1 = Math.floor((b.y + b.h - 1) / TILE);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(level, tx, ty) !== ch) continue;
      const top = ty * TILE + (lowerHalf ? TILE / 2 : 0);
      if (b.y + b.h > top && b.y < (ty + 1) * TILE) return ty * level.width + tx;
    }
  return -1;
}

function hurtPlayer(s: SimState): boolean {
  if (s.deadTimer > 0 || s.invuln > 0) return false;
  if (s.shields > 0) {
    s.shields--;
    s.invuln = 72;
    s.events |= EV_SHIELD_ABSORB;
    return false;
  }
  die(s);
  return true;
}

function die(s: SimState) {
  if (s.deadTimer > 0) return;
  s.deaths += 1;
  s.deadTimer = C.respawnFrames;
  s.events |= EV_DIE;
  s.player.vx = 0;
  s.player.vy = 0;
  s.player.charge = 0;
  s.playerShots = [];
}

function attackHitsBox(p: Player, box: Box, reach = 44, halfWidth = 10): boolean {
  const b = playerBox(p);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const length = Math.hypot(p.attackDirX, p.attackDirY) || 1;
  const ux = p.attackDirX / length;
  const uy = p.attackDirY / length;
  const dx = box.x + box.w / 2 - cx;
  const dy = box.y + box.h / 2 - cy;
  const forward = dx * ux + dy * uy;
  const side = Math.abs(dx * uy - dy * ux);
  const forwardRadius = (Math.abs(ux) * box.w + Math.abs(uy) * box.h) / 2;
  const sideRadius = (Math.abs(uy) * box.w + Math.abs(ux) * box.h) / 2;
  return forward + forwardRadius > 0 && forward - forwardRadius < reach && side < halfWidth + sideRadius;
}

function killEnemy(s: SimState, e: Enemy) {
  if (e.state === "dead") return;
  e.state = "dead";
  e.timer = 24;
  s.kills += 1;
  s.boost = Math.min(5, s.boost + 1);
  if (cardStats(s.loadout).chain) s.player.attackCooldown = 0;
  const b = enemyBox(e);
  s.combatX = b.x + Math.floor(b.w / 2);
  s.combatY = b.y + Math.floor(b.h / 2);
  s.events |= EV_KILL;
}

export function enemyMuzzle(e: Enemy): { x: number; y: number } {
  return { x: e.x + (e.w / 2 + e.facing * 10) * SUB, y: e.y + (e.h - 5) * SUB };
}

/** Telegraph uses full reach; active punch grows out from the shoulder. */
export function enemyPunchBox(e: Enemy, telegraph = false): Box | null {
  if (!telegraph && (e.state !== "punch" || e.timer < 1 || e.timer > ENEMY_COMBAT.guardActive)) return null;
  const b = enemyBox(e);
  const reach = telegraph ? ENEMY_COMBAT.guardReach : Math.min(ENEMY_COMBAT.guardReach, 8 + e.timer * 4);
  return { x: e.facing > 0 ? b.x + b.w - 3 : b.x + 3 - reach, y: b.y + 8, w: reach, h: 8 };
}

/** Pixel-stepped visibility also stops attacks/projectiles passing through terrain. */
export function enemyLineClear(level: Level, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / SUB));
  for (let i = 0; i <= steps; i++) {
    const x = Math.floor((x0 + Math.trunc(dx * i / steps)) / SUB);
    const y = Math.floor((y0 + Math.trunc(dy * i / steps)) / SUB);
    if (tileAt(level, Math.floor(x / TILE), Math.floor(y / TILE)) === "#") return false;
  }
  return true;
}

function breakShot(s: SimState, shot: EnemyShot) {
  shot.life = 0;
  s.combatX = Math.floor(shot.x / SUB);
  s.combatY = Math.floor(shot.y / SUB);
  s.events |= EV_SHOT_BREAK;
}

function updatePlayerAttack(level: Level, s: SimState, input: number, pressed: number) {
  const p = s.player;
  if (p.rangedTimer > 0) p.rangedTimer--;
  if (p.rangedCooldown > 0) p.rangedCooldown--;
  if (p.finisherCooldown > 0) p.finisherCooldown--;
  if (p.recoil > 0) p.recoil--;
  if ((input & IN_ATTACK) && p.finisherCooldown === 0) {
    const previousCharge = p.charge;
    p.charge = Math.min(C.chargeFrames, p.charge + 1);
    if (previousCharge < C.chargeFrames && p.charge === C.chargeFrames) s.events |= EV_CHARGE_READY;
  } else if (!(input & IN_ATTACK)) {
    if (p.charge >= C.chargeFrames && p.finisherCooldown === 0) {
      lockPlayerAim(p, input);
      firePlayerShot(s, true);
      p.finisherCooldown = C.finisherCooldown;
      p.recoil = 16;
      s.events |= EV_FINISHER;
    }
    p.charge = 0;
  }
  if (p.attackCooldown > 0) p.attackCooldown--;
  if ((pressed & IN_ATTACK) !== 0 && p.attackCooldown === 0) {
    lockPlayerAim(p, input);
    p.attackTimer = 1;
    p.attackCooldown = cardStats(s.loadout).attackCooldown;
    p.attackHit = false;
    s.events |= EV_ATTACK;
  }
  if ((pressed & IN_RANGED) !== 0 && p.rangedCooldown === 0) {
    lockPlayerAim(p, input);
    firePlayerShot(s, false);
    p.rangedTimer = C.rangedFrames;
    p.rangedCooldown = C.rangedCooldown;
  }
  if (p.attackTimer <= 0) return;
  p.attackTimer++;
  if (p.attackTimer >= 3 && p.attackTimer <= 8 && !p.attackHit) {
    const stats = cardStats(s.loadout);
    for (const e of s.enemies) if (e.state !== "dead" && attackHitsBox(p, enemyBox(e), stats.reachPx, stats.halfWidthPx) && enemyLineClear(level, p.x + 5 * SUB, p.y + 9 * SUB, e.x + e.w * SUB / 2, e.y + e.h * SUB / 2)) killEnemy(s, e);
    p.attackHit = true;
  }
  if (p.attackTimer >= 3 && p.attackTimer <= 8) {
    for (const shot of s.shots) {
      const stats = cardStats(s.loadout);
      if (shot.life > 0 && attackHitsBox(p, { x: Math.floor(shot.x / SUB) - 3, y: Math.floor(shot.y / SUB) - 3, w: 6, h: 6 }, stats.reachPx, stats.halfWidthPx) && enemyLineClear(level, p.x + 5 * SUB, p.y + 9 * SUB, shot.x, shot.y)) breakShot(s, shot);
    }
  }
  if (p.attackTimer >= C.attackFrames) p.attackTimer = 0;
}

function lockPlayerAim(p: Player, input: number) {
    const mouseAimX = Number((input & IN_AIM_RIGHT) !== 0) - Number((input & IN_AIM_LEFT) !== 0);
    const mouseAimY = Number((input & IN_AIM_DOWN) !== 0) - Number((input & IN_AIM_UP) !== 0);
    const aimX = mouseAimX || mouseAimY
      ? mouseAimX
      : Number((input & IN_RIGHT) !== 0) - Number((input & IN_LEFT) !== 0);
    const aimY = mouseAimX || mouseAimY
      ? mouseAimY
      : Number((input & IN_DOWN) !== 0) - Number((input & IN_UP) !== 0);
    p.attackDirX = aimX === 0 && aimY === 0 ? p.facing : aimX;
    p.attackDirY = aimY;
}

function firePlayerShot(s: SimState, charged: boolean) {
  const p = s.player;
  const speed = charged ? C.chargedSpeed : C.shotSpeed;
  const diagonal = p.attackDirX !== 0 && p.attackDirY !== 0;
  const component = diagonal ? Math.trunc(speed * 181 / 256) : speed;
  s.playerShots.push({ x: p.x + 5 * SUB, y: p.y + 9 * SUB,
    vx: p.attackDirX * component, vy: p.attackDirY * component,
    life: charged ? C.chargedLife : C.shotLife, charged, hitEnemies: [] });
  s.events |= EV_PLAYER_SHOT;
}

function updatePlayerShots(level: Level, s: SimState) {
  for (const shot of s.playerShots) {
    shot.life--;
    const x = shot.x, y = shot.y;
    const count = Math.max(1, Math.ceil(Math.max(Math.abs(shot.vx), Math.abs(shot.vy)) / SUB));
    for (let i = 1; i <= count && shot.life > 0; i++) {
      shot.x = x + Math.trunc(shot.vx * i / count);
      shot.y = y + Math.trunc(shot.vy * i / count);
      const r = shot.charged ? 9 : 3;
      const box = { x: Math.floor(shot.x / SUB) - r, y: Math.floor(shot.y / SUB) - r, w: r * 2, h: r * 2 };
      if (shot.charged && s.dark && level.finale && breakCages(level.finale, s.dark, box)) s.events |= EV_KILL;
      if (solidIn(level, box)) { breakShot(s, shot); break; }
      for (const [index, enemy] of s.enemies.entries()) {
        if (enemy.state === "dead" || shot.hitEnemies.includes(index) || !overlaps(box, enemyBox(enemy))) continue;
        shot.hitEnemies.push(index);
        enemy.hp = Math.max(0, (enemy.hp ?? (enemy.kind === "brute" ? 2 : 1)) - (shot.charged ? 99 : 1));
        if (enemy.hp === 0) killEnemy(s, enemy);
        else { enemy.hurt = 12; enemy.state = enemy.kind === "brute" ? "recover" : "throw"; enemy.timer = 0; enemy.cooldown = 30; s.combatX = box.x; s.combatY = box.y; s.events |= EV_SHOT_BREAK; }
        if (!shot.charged) { shot.life = 0; break; }
      }
      for (const enemyShot of s.shots) {
        if (enemyShot.life > 0 && overlaps(box, { x: Math.floor(enemyShot.x / SUB) - 3, y: Math.floor(enemyShot.y / SUB) - 3, w: 6, h: 6 })) breakShot(s, enemyShot);
      }
      const boss = s.boss;
      if (shot.life > 0 && boss && boss.phase !== "dormant" && boss.phase !== "defeated") {
        for (const enemyShot of boss.projectiles) {
          if (enemyShot.life > 0 && overlaps(box, { x: Math.floor(enemyShot.x / SUB) - 6, y: Math.floor(enemyShot.y / SUB) - 6, w: 12, h: 12 })) breakShot(s, enemyShot);
        }
        if (overlaps(box, bossBody(boss))) {
          s.events |= damageBoss(boss, shot.charged ? 4 : 1, shot.charged);
          breakShot(s, shot);
        }
      }
      const dark = s.dark;
      if (shot.life > 0 && dark && dark.started && !dark.cleared) {
        for (const ds of dark.shots) {
          if (ds.life <= 0) continue;
          const r = shotRadius(ds.kind);
          if (!overlaps(box, { x: Math.floor(ds.x / SUB) - r, y: Math.floor(ds.y / SUB) - r, w: r * 2, h: r * 2 })) continue;
          if ((ds.kind === "crow" || ds.kind === "orb") && killCrow(ds, s.player)) { s.events |= EV_KILL; if (!shot.charged) { breakShot(s, shot); break; } }
          else if (shot.charged && ds.kind === "paleDagger") s.events |= reflectDarkShot(dark, ds);
        }
        if (shot.life > 0 && breakCrystal(dark, box)) { s.events |= EV_KILL; if (!shot.charged) { breakShot(s, shot); continue; } }
        if (shot.life > 0 && !shot.charged && darkMirror(dark) && overlaps(box, darkBody(dark))) {
          // C6 mirror guard: plain shots come back as daggers; melee and the charged wave still land.
          mirrorShot(dark, s.player); breakShot(s, shot); continue;
        }
        if (shot.life > 0 && darkTangible(dark) && !shot.hitEnemies.includes(-1) && overlaps(box, darkBody(dark))) {
          shot.hitEnemies.push(-1);
          s.events |= damageDark(dark, shot.charged ? DARK_TUNING.dmgCharged : DARK_TUNING.dmgShot);
          if (!shot.charged) breakShot(s, shot);
        }
      }
    }
  }
  s.playerShots = s.playerShots.filter(shot => shot.life > 0);
}

function updateEnemies(level: Level, s: SimState) {
  const p = s.player;
  const pb = playerBox(p);
  for (const e of s.enemies) {
    if (e.state === "dead") {
      if (e.timer > 0) e.timer--;
      continue;
    }
    const eb = enemyBox(e);
    const dx = pb.x + Math.floor(pb.w / 2) - (eb.x + Math.floor(eb.w / 2));
    const dy = pb.y + Math.floor(pb.h / 2) - (eb.y + Math.floor(eb.h / 2));
    if (e.cooldown > 0) e.cooldown--;
    if ((e.hurt ?? 0) > 0) e.hurt = (e.hurt ?? 0) - 1;
    e.timer++;

    if (e.kind === "brute") {
      if (e.state === "patrol") {
        const speed = e.facing * 96;
        const nextX = e.x + speed;
        const nextBox = { ...enemyBox(e), x: Math.floor(nextX / SUB) };
        const supportX = nextBox.x + (e.facing > 0 ? e.w : -1);
        const support = { x: supportX, y: nextBox.y + e.h, w: 1, h: 1 };
        if (nextX < e.minX || nextX > e.maxX || solidIn(level, nextBox) || !solidIn(level, support)) e.facing *= -1;
        else e.x = nextX;
        if (Math.abs(dx) < 52 && Math.abs(dy) < 30 && e.cooldown === 0 && enemyLineClear(level, e.x + 12 * SUB, e.y + 12 * SUB, p.x + 5 * SUB, p.y + 9 * SUB)) {
          e.state = "windup";
          e.timer = 0;
          e.facing = dx < 0 ? -1 : 1;
        }
      } else if (e.state === "windup") {
        if (e.timer < ENEMY_COMBAT.guardWindup - ENEMY_COMBAT.guardLock) e.facing = dx < 0 ? -1 : 1;
        if (e.timer >= ENEMY_COMBAT.guardWindup) {
          e.state = "punch";
          e.timer = 0;
        }
      } else if (e.state === "punch") {
        const punch = enemyPunchBox(e);
        if (punch && overlaps(punch, pb) && enemyLineClear(level, e.x + 12 * SUB, e.y + 12 * SUB, (pb.x + pb.w / 2) * SUB, (punch.y + punch.h / 2) * SUB)) {
          hurtPlayer(s);
          s.events |= EV_ENEMY_HIT;
        }
        if (e.timer >= ENEMY_COMBAT.guardPunch) {
          e.state = "recover";
          e.timer = 0;
          e.cooldown = ENEMY_COMBAT.guardCooldown;
        }
      } else if (e.state === "recover" && e.timer >= ENEMY_COMBAT.guardRecovery) {
        e.state = "patrol";
        e.timer = 0;
      }
      if (overlaps(eb, pb) && e.state === "patrol") {
        const alive = s.deadTimer === 0;
        hurtPlayer(s);
        if (alive) s.events |= EV_ENEMY_HIT;
      }
      continue;
    }

    if (e.state === "hover") {
      const range = e.maxX - e.minX;
      const phase = e.timer % 120;
      const offset = phase <= 60 ? Math.floor((phase * range) / 60) : Math.floor(((120 - phase) * range) / 60);
      e.x = e.minX + offset;
      e.y = e.baseY + (phase < 30 ? phase : phase < 90 ? 60 - phase : phase - 120) * SUB;
      e.facing = dx < 0 ? -1 : 1;
      const muzzle = enemyMuzzle(e);
      if (Math.abs(dx) < 160 && Math.abs(dy) < 112 && e.cooldown === 0 && enemyLineClear(level, muzzle.x, muzzle.y, p.x + 5 * SUB, p.y + 9 * SUB)) {
        e.state = "charge";
        e.timer = 0;
        e.aimX = p.x + 5 * SUB;
        e.aimY = p.y + 9 * SUB;
      }
    } else if (e.state === "charge") {
      if (e.timer < ENEMY_COMBAT.droneCharge - ENEMY_COMBAT.droneLock) {
        e.aimX = p.x + 5 * SUB;
        e.aimY = p.y + 9 * SUB;
        e.facing = dx < 0 ? -1 : 1;
      }
      if (e.timer >= ENEMY_COMBAT.droneCharge) {
        const muzzle = enemyMuzzle(e);
        if (enemyLineClear(level, muzzle.x, muzzle.y, e.aimX, e.aimY)) {
          const ax = e.aimX - muzzle.x;
          const ay = e.aimY - muzzle.y;
          const length = Math.max(1, Math.ceil(Math.sqrt(ax * ax + ay * ay)));
          s.shots.push({ x: muzzle.x, y: muzzle.y, vx: ax === 0 && ay === 0 ? e.facing * ENEMY_COMBAT.shotSpeed : Math.trunc(ax * ENEMY_COMBAT.shotSpeed / length), vy: Math.trunc(ay * ENEMY_COMBAT.shotSpeed / length), life: ENEMY_COMBAT.shotLife });
        }
        e.state = "throw";
        e.timer = 0;
      }
    } else if (e.state === "throw" && e.timer >= ENEMY_COMBAT.droneRecovery) {
      e.state = "hover";
      e.timer = 0;
      e.cooldown = ENEMY_COMBAT.droneCooldown;
    }
    if (overlaps(eb, pb) && e.state !== "charge" && e.state !== "throw") {
      const alive = s.deadTimer === 0;
      die(s);
      if (alive) s.events |= EV_ENEMY_HIT;
    }
  }

  for (const shot of s.shots) {
    if (shot.life <= 0) continue;
    shot.life--;
    const startX = shot.x;
    const startY = shot.y;
    const substeps = Math.max(1, Math.ceil(Math.max(Math.abs(shot.vx), Math.abs(shot.vy)) / SUB));
    for (let i = 1; i <= substeps && shot.life > 0; i++) {
      shot.x = startX + Math.trunc(shot.vx * i / substeps);
      shot.y = startY + Math.trunc(shot.vy * i / substeps);
      const r = ENEMY_COMBAT.shotRadius;
      const box = { x: Math.floor(shot.x / SUB) - r, y: Math.floor(shot.y / SUB) - r, w: r * 2, h: r * 2 };
      if (solidIn(level, box)) breakShot(s, shot);
      else if (p.attackTimer >= 3 && p.attackTimer <= 8 && attackHitsBox(p, box, cardStats(s.loadout).reachPx, cardStats(s.loadout).halfWidthPx) && enemyLineClear(level, p.x + 5 * SUB, p.y + 9 * SUB, shot.x, shot.y)) breakShot(s, shot);
      else if (overlaps(box, pb)) {
        hurtPlayer(s);
        s.events |= EV_ENEMY_HIT;
        shot.life = 0;
      }
    }
  }
  s.shots = s.shots.filter((shot) => shot.life > 0);
}

function rideZipline(level: Level, s: SimState, pressed: number, input: number): boolean {
  const p = s.player;
  if (s.zipCooldown > 0) s.zipCooldown--;
  if (s.zipline >= 0 && (pressed & IN_JUMP)) {
    s.zipline = -1; s.zipCooldown = 20; s.platform = -1;
    p.vy = -C.jumpV; p.bombAvailable = true; p.dashAvailable = true;
    p.canCut = true; p.coyote = 0; s.events |= EV_JUMP;
    return false;
  }
  const lines = level.mechanics?.ziplines ?? [];
  if (s.zipline < 0 && s.zipCooldown === 0 && !p.onGround && !(input & IN_DOWN)) {
    for (const [index, line] of lines.entries()) {
      const progress = p.x + PW * SUB / 2 - line.x * SUB;
      if (progress < 0 || progress >= (line.endX - line.x) * SUB) continue;
      const point = ziplinePoint(line, progress);
      if (Math.abs(p.y - point.y - 6 * SUB) > 12 * SUB) continue;
      s.zipline = index; s.zipProgress = progress; s.platform = -1; p.dashTimer = 0; p.slideTimer = 0;
      p.crouched = false; p.canCut = false; p.vy = 0; break;
    }
  }
  const line = lines[s.zipline];
  if (!line) return false;
  s.zipProgress = Math.min((line.endX - line.x) * SUB, s.zipProgress + line.speed);
  const point = ziplinePoint(line, s.zipProgress);
  p.vx = point.x - PW * SUB / 2 - p.x;
  p.vy = point.y + 6 * SUB - p.y;
  p.facing = 1; p.onGround = false;
  const hitX = moveAxis(level, s, "x");
  const hitY = moveAxis(level, s, "y");
  p.vx = line.speed;
  if (hitX || hitY || s.zipProgress >= (line.endX - line.x) * SUB) {
    s.zipline = -1; s.zipCooldown = 20; p.vy = 0; p.dashAvailable = true; p.bombAvailable = true;
  }
  return true;
}

function hasExitChest(level: Level): boolean {
  return level.id === "khashmrita" || ["w1", "w2", "w3", "w4"].includes(level.id);
}

function openChest(level: Level, s: SimState, chestId: number) {
  if (s.pendingChest >= 0 || (s.claimedChestMask & (1 << chestId)) !== 0) return;
  const levelIndex = Math.max(0, CAMPAIGN_LEVELS.findIndex(entry => entry.id === level.id));
  const bossReward = level.id === "khashmrita" || level.id === "solatri";
  const count = bossReward ? 5 : 3;
  const offer = rollOffer(s.lootSeed, levelIndex, chestId, count, s.loadout, level.id === "solatri" ? "solatri" : bossReward);
  s.claimedChestMask |= 1 << chestId;
  s.chestX = Math.floor(s.player.x / SUB) + 5;
  s.chestY = Math.floor(s.player.y / SUB) + PH;
  s.events |= EV_CHEST_OPEN;
  if (offer.length === 0) return;
  s.pendingChest = chestId;
  s.pendingOffer = offer;
  s.pendingPicks = [];
}

export function chooseChest(s: SimState, offerIndex: number) {
  if (s.pendingChest < 0) throw new Error("لا يوجد صندوق مفتوح");
  const card = s.pendingOffer[offerIndex];
  if (card === undefined || s.pendingPicks.includes(offerIndex)) throw new Error("اختيار البطاقة غير معروض");
  const beforeCapacity = cardStats(s.loadout).shieldCapacity;
  const hadFallSave = cardStats(s.loadout).fallSave;
  s.loadout = addCard(s.loadout, card);
  const afterCapacity = cardStats(s.loadout).shieldCapacity;
  s.shields = Math.min(afterCapacity, s.shields + Math.max(0, afterCapacity - beforeCapacity));
  if (!hadFallSave && cardStats(s.loadout).fallSave) s.fallSaveReady = true;
  s.pendingPicks.push(offerIndex);
  s.events |= EV_CARD_PICK;
  const levelId = s.air ? "solatri" : s.boss ? "khashmrita" : "";
  const wanted = Math.min(chestPickCount(levelId, s.pendingChest), s.pendingOffer.length);
  if (s.pendingPicks.length >= wanted) {
    s.pendingChest = -1;
    s.pendingOffer = [];
    s.pendingPicks = [];
  }
  s.prevInput = 0;
}

/**
 * Finishes a halted finale transition: swaps the arena to the next phase and starts the fixed landing.
 * Takes no input and no picks, so the client (after its untimed cinematic) and the verifier agree.
 */
export function completeTransition(level: Level, s: SimState) {
  if (s.pendingTransition < 0 || !level.finale || !s.dark) throw new Error("لا يوجد انتقال طور معلّق");
  const prior = s.dark;
  s.dark = createDark(level.finale, s.pendingTransition);
  s.dark.landing = DARK_TUNING.landing;
  s.dark.flawlessMask = prior.flawlessMask | (prior.flawless ? 1 << prior.phase : 0);
  s.pendingTransition = -1;
  s.player = spawnPlayer(s.checkX, s.checkY);
  s.player.y -= 48 * SUB;
  s.playerShots = [];
  s.platform = -1;
  s.invuln = 0;
  s.quakeArmed = false;
  s.lastSafeX = s.player.x;
  s.lastSafeY = s.player.y + 48 * SUB;
  s.prevInput = 0;
}

/** Shared boss-hit absorption: invulnerability, the barrier card, then shields. */
function absorbBossHit(s: SimState): boolean {
  if (s.invuln > 0) return true;
  s.bossHits++;
  if (cardStats(s.loadout).bossBarrier && s.bossHits % 2 === 0) {
    s.invuln = 72;
    s.events |= EV_SHIELD_ABSORB;
    return true;
  }
  if (s.shields > 0) {
    s.shields--;
    s.invuln = 72;
    s.events |= EV_SHIELD_ABSORB;
    return true;
  }
  return false;
}

function tryFallSave(s: SimState): boolean {
  if (!s.fallSaveReady || !cardStats(s.loadout).fallSave) return false;
  s.fallSaveReady = false;
  s.player.x = s.lastSafeX;
  s.player.y = s.lastSafeY;
  s.player.vx = 0;
  s.player.vy = 0;
  s.player.charge = 0;
  s.quakeArmed = false;
  s.invuln = 72;
  s.events |= EV_FALL_SAVE;
  return true;
}

function applyElectricDash(s: SimState) {
  if (s.player.dashTimer <= 0 || !cardStats(s.loadout).electricDash) return;
  const box = playerBox(s.player);
  for (const enemy of s.enemies) if (enemy.state !== "dead" && overlaps(box, enemyBox(enemy))) killEnemy(s, enemy);
  for (const shot of s.shots) {
    const r = ENEMY_COMBAT.shotRadius;
    if (shot.life > 0 && overlaps(box, { x: Math.floor(shot.x / SUB) - r, y: Math.floor(shot.y / SUB) - r, w: r * 2, h: r * 2 })) breakShot(s, shot);
  }
  if (s.boss) for (const shot of s.boss.projectiles) {
    const r = shot.kind === "wave" ? 6 : 4;
    if (shot.life > 0 && overlaps(box, { x: Math.floor(shot.x / SUB) - r, y: Math.floor(shot.y / SUB) - r, w: r * 2, h: r * 2 })) breakShot(s, shot);
  }
}

function earthquake(level: Level, s: SimState) {
  if (!s.quakeArmed || !cardStats(s.loadout).earthquake) return;
  s.quakeArmed = false;
  const p = playerBox(s.player);
  const centerX = p.x + 5;
  const centerY = p.y + PH;
  s.combatX = centerX;
  s.combatY = centerY;
  for (const enemy of s.enemies) {
    const box = enemyBox(enemy);
    if (enemy.state !== "dead" && Math.abs(box.x + box.w / 2 - centerX) <= 64 && Math.abs(box.y + box.h - centerY) <= 48 && enemyLineClear(level, s.player.x + 5 * SUB, s.player.y + 9 * SUB, enemy.x + enemy.w * SUB / 2, enemy.y + enemy.h * SUB / 2)) killEnemy(s, enemy);
  }
  for (const shot of s.shots) if (shot.life > 0 && Math.abs(Math.floor(shot.x / SUB) - centerX) <= 64) breakShot(s, shot);
  s.events |= EV_EARTHQUAKE;
}

/** Advance one fixed step. Mutates and returns state. */
export function step(level: Level, s: SimState, input: number): SimState {
  s.events = 0;
  if (s.pendingChest >= 0 || s.pendingTransition >= 0) return s;
  if (s.dark && s.dark.landing > 0) input = 0;
  const pressed = input & ~s.prevInput;
  const released = s.prevInput & ~input;
  s.prevInput = input;
  if (s.finished) return s;
  s.frame += 1;
  const phaseMask = activePlatformMask(level, s.frame);
  if (phaseMask !== s.phaseMask) {
    s.phaseMask = phaseMask;
    s.events |= EV_PHASE;
  }
  if (s.invuln > 0) s.invuln--;
  if (level.aerial && s.air) {
    stepAir(level, s, input);
    if (s.finished && s.air.boss.phase === "defeated") openChest(level, s, 1);
    return s;
  }

  if (s.deadTimer > 0) {
    s.deadTimer -= 1;
    if (s.deadTimer === 0) {
      const facing = s.player.facing;
      s.player = spawnPlayer(s.checkX, s.checkY);
      s.player.facing = facing;
      s.switchMask = s.checkpointSwitchMask;
      s.combatMask = s.checkpointCombatMask;
      s.zipline = -1; s.zipProgress = 0; s.zipCooldown = 0; s.platform = -1;
      s.enemies = spawnEnemies(collisionLevel(level, s.switchMask, s.combatMask));
      for (const enemy of s.enemies) if (enemy.arenaId !== undefined && (s.combatMask & (1 << enemy.arenaId))) enemy.state = "dead";
      s.shots = [];
      s.playerShots = [];
      s.boost = 0;
      s.shields = cardStats(s.loadout).shieldCapacity;
      s.invuln = 0;
      s.quakeArmed = false;
      s.bossHits = 0;
      s.lastSafeX = s.player.x;
      s.lastSafeY = s.player.y;
      if (level.boss && s.boss?.phase !== "defeated") s.boss = createBoss(level.boss);
      // Phase checkpoint: the finale restarts the current phase with full hearts and a whole arena.
      if (level.finale && s.dark) {
        const flawlessMask = s.dark.flawlessMask;
        s.dark = createDark(level.finale, s.dark.phase);
        s.dark.flawlessMask = flawlessMask;
      }
    }
    return s;
  }

  const p = s.player;
  if (stageHits(level, playerBox(p), s.frame)) { die(s); return s; }
  if (pressed & (IN_UP | IN_ATTACK)) {
    const mask = pressStageSwitches(level, playerBox(p), s.switchMask);
    if (mask !== s.switchMask) {
      s.switchMask = mask;
      s.events |= EV_SWITCH;
    }
  }
  level = collisionLevel(level, s.switchMask, s.combatMask);
  if (level.finale && s.dark) {
    const tiles = darkCollisionTiles(level.tiles, level.finale, s.dark);
    const mechanics = darkMechanics(s.dark, s.frame);
    if (mechanics) level = { ...level, tiles, mechanics };
    else if (tiles !== level.tiles) level = { ...level, tiles };
  }
  const dir = (input & IN_RIGHT ? 1 : 0) - (input & IN_LEFT ? 1 : 0);
  if (dir !== 0) p.facing = dir;
  updatePlayerAttack(level, s, input, pressed);
  if (cardStats(s.loadout).earthquake && (pressed & IN_ATTACK) && p.attackDirY > 0 && !p.onGround) s.quakeArmed = true;

  const detached = s.zipline >= 0 && (pressed & IN_JUMP) !== 0;
  const riding = rideZipline(level, s, pressed, input);
  if (!riding) {
  p.jumpBuffer = detached ? 0 : pressed & IN_JUMP ? C.buffer : Math.max(0, p.jumpBuffer - 1);
  const carried = carryPlatformRider(level, s);
  if (!carried && s.deadTimer > 0) return s;
  p.onGround = solidIn(level, offset(playerBox(p), 0, 1)) || supportingPlatform(level, s) >= 0;
  if (p.onGround) {
    p.coyote = C.coyote;
    p.dashAvailable = true;
    p.bombAvailable = true;
  } else p.coyote = Math.max(0, p.coyote - 1);

  // slide / crouch
  if (pressed & IN_DOWN && p.onGround && Math.abs(p.vx) > 300 && p.slideTimer === 0) {
    p.slideTimer = C.slideFrames;
    p.vx = p.facing * Math.max(C.slideSpeed, Math.abs(p.vx));
    s.events |= EV_SLIDE;
  }
  const blockedStanding = solidIn(level, playerBox(p, false));
  p.crouched = (p.onGround && (input & IN_DOWN) !== 0) || p.slideTimer > 0 || blockedStanding;

  // dash
  if (pressed & IN_DASH && p.dashAvailable && p.dashTimer === 0) {
    const dx = dir !== 0 ? dir : p.facing;
    const dy = input & IN_UP ? -1 : input & IN_DOWN && !p.onGround ? 1 : 0;
    p.dashTimer = cardStats(s.loadout).dashFrames;
    p.dashAvailable = false;
    p.slideTimer = 0;
    p.vx = dy !== 0 ? dx * C.dashDiag : dx * C.dashSpeed;
    p.vy = dy * (dy !== 0 ? C.dashDiag : 0);
    p.facing = dx;
    s.events |= EV_DASH;
  }

  if (p.dashTimer > 0) {
    p.dashTimer -= 1;
    if (p.dashTimer === 0) {
      const runCap = Math.trunc(C.runMax * (100 + cardStats(s.loadout).runPct) / 100);
      const cap = runCap + (runCap >> 1);
      if (Math.abs(p.vx) > cap) p.vx = Math.sign(p.vx) * cap;
      if (p.vy < 0) p.vy = Math.trunc(p.vy / 2);
    }
  } else {
    const stats = cardStats(s.loadout);
    const boost = 100 + Math.min(35, stats.runPct + s.boost * stats.killBoostPct);
    const maxSpeed = Math.trunc((p.crouched && p.slideTimer === 0 ? C.crouchMax : C.runMax) * boost / 100);
    if (p.slideTimer > 0) {
      p.slideTimer -= 1;
      p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), C.slideDecay);
    } else if (p.wallJumpLock > 0) {
      p.wallJumpLock -= 1;
    } else if (dir !== 0) {
      p.facing = dir;
      const accel = Math.trunc((p.onGround ? C.accelGround : C.accelAir) * boost / 100);
      if (p.vx * dir < maxSpeed) p.vx = dir * Math.min(maxSpeed, p.vx * dir + accel);
      else p.vx = dir * Math.max(maxSpeed, p.vx * dir - C.overspeedDecay);
    } else {
      const f = p.onGround ? C.frictionGround : C.frictionAir;
      p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), f);
    }

    const box = playerBox(p);
    p.wallDir = p.onGround ? 0 : solidIn(level, offset(box, 1, 0)) ? 1 : solidIn(level, offset(box, -1, 0)) ? -1 : 0;

    if (p.jumpBuffer > 0) {
      if (p.coyote > 0 && !blockedStanding) {
        p.vy = -C.jumpV;
        p.jumpBuffer = 0;
        p.coyote = 0;
        p.canCut = true;
        p.slideTimer = 0;
        s.events |= EV_JUMP;
      } else if (p.wallDir !== 0) {
        p.vy = -C.wallJumpVY;
        p.vx = -p.wallDir * C.wallJumpVX;
        p.facing = -p.wallDir;
        p.wallJumpLock = C.wallJumpLock;
        p.jumpBuffer = 0;
        p.canCut = true;
        s.events |= EV_WALLJUMP;
      } else if (p.bombAvailable) {
        // double jump: a mid-air fuse blast (one per airtime, refilled on ground/spring)
        p.bombAvailable = false;
        p.slideTimer = 0;
        p.vy = Math.min(p.vy, -C.bombV);
        p.vx += p.facing * C.bombPush;
        p.jumpBuffer = 0;
        p.canCut = false;
        s.events |= EV_BOMB;
      }
    }

    if (released & IN_JUMP && p.canCut && p.vy < 0) {
      p.vy = Math.trunc(p.vy * 3 / 4);
      p.canCut = false;
    }

    const g = input & IN_JUMP && Math.abs(p.vy) < C.apexBand ? C.gravityApex : C.gravity;
    p.vy += g;
    const sliding = p.wallDir !== 0 && dir === p.wallDir && p.vy > 0;
    const maxFall = sliding ? C.wallSlideMax : C.maxFall;
    if (p.vy > maxFall) p.vy = maxFall;
  }

  const wasGround = p.onGround;
  const previousY = p.y;
  moveAxis(level, s, "x");
  if (s.deadTimer > 0) return s;
  const hitY = moveAxis(level, s, "y");
  if (s.deadTimer > 0) return s;
  const platformLanding = !hitY && landOnPlatform(level, s, previousY);
  if ((hitY || platformLanding) && !wasGround && (platformLanding || solidIn(level, offset(playerBox(p), 0, 1)))) {
    s.events |= EV_LAND;
    earthquake(level, s);
  }
  if (hitY || platformLanding) s.quakeArmed = false;
  applyElectricDash(s);
  }
  if (s.deadTimer > 0) return s;

  const b = playerBox(p);
  if (b.y > level.height * TILE) {
    if (!tryFallSave(s)) die(s);
    return s;
  }
  if (overlapsTile(level, b, "^", true) >= 0 || overlapsTile(level, b, "L", true) >= 0) {
    if (!tryFallSave(s)) die(s);
    return s;
  }
  if (stageHits(level, b, s.frame)) {
    die(s);
    return s;
  }
  if (p.vy >= 0 && overlapsTile(level, b, "S", true) >= 0) {
    p.vy = -C.springV;
    p.dashAvailable = true;
    p.bombAvailable = true;
    p.dashTimer = 0;
    p.canCut = false;
    s.events |= EV_SPRING;
  }
  const cp = overlapsTile(level, b, "C", false);
  if (cp >= 0 && cp !== s.checkpointTile) {
    s.checkpointTile = cp;
    s.checkX = cp % level.width;
    s.checkY = Math.floor(cp / level.width);
    s.checkpointSwitchMask = s.switchMask;
    s.checkpointCombatMask = s.combatMask;
    s.shields = cardStats(s.loadout).shieldCapacity;
    s.fallSaveReady = cardStats(s.loadout).fallSave;
    s.lastSafeX = p.x;
    s.lastSafeY = p.y;
    s.events |= EV_CHECKPOINT;
  }
  const required = (level.mechanics?.switches ?? []).reduce((mask, button) => mask | (1 << button.id), 0);
  if (level.boss && s.boss) {
    updatePlayerShots(level, s);
    const stats = cardStats(s.loadout);
    const result = updateBoss(level.boss, s.boss, p, box => attackHitsBox(p, box, stats.reachPx, stats.halfWidthPx), () => absorbBossHit(s));
    s.events |= result.events;
    if (result.lethal) { die(s); return s; }
  }
  if (level.finale && s.dark) {
    updatePlayerShots(level, s);
    const stats = cardStats(s.loadout);
    const result = updateFinale(level.finale, s.dark, p, box => attackHitsBox(p, box, stats.reachPx, stats.halfWidthPx), () => absorbBossHit(s));
    s.events |= result.events;
    if (s.dark.transition >= 0) {
      // Phase threshold crossed: halt like a chest until the transition is completed.
      s.pendingTransition = s.dark.transition;
      s.playerShots = [];
      return s;
    }
    if (s.dark.cleared) {
      // The final boss has no chest: the killing blow finishes the run.
      s.finished = true;
      s.finishFrame = s.frame;
      s.events |= EV_FINISH;
      return s;
    }
    if (result.lethal) { die(s); return s; }
  }
  if ((!s.boss || s.boss.phase === "defeated") && overlapsTile(level, b, "G", false) >= 0 && (s.switchMask & required) === required && (level.mechanics?.gates ?? []).every(gate => gateOpen(gate, s.switchMask, s.combatMask))) {
    s.finished = true;
    s.finishFrame = s.frame;
    s.events |= EV_FINISH;
    if (hasExitChest(level)) openChest(level, s, 1);
    return s;
  }
  if (!level.boss && !level.finale) updatePlayerShots(level, s);
  updateEnemies(level, s);
  const priorCombatMask = s.combatMask;
  for (const gate of level.mechanics?.gates ?? []) {
    if (gate.arenaId === undefined) continue;
    const members = s.enemies.filter(enemy => enemy.arenaId === gate.arenaId);
    if (members.length > 0 && members.every(enemy => enemy.state === "dead")) s.combatMask |= 1 << gate.arenaId;
  }
  const newlyCleared = s.combatMask & ~priorCombatMask;
  if (level.id === "w2" && (newlyCleared & (1 << 2)) !== 0) openChest(level, s, 0);
  if (level.id === "w2" && (newlyCleared & (1 << 4)) !== 0) openChest(level, s, 2);
  if (s.pendingChest < 0 && p.onGround && !stageHits(level, playerBox(p), s.frame) && overlapsTile(level, playerBox(p), "^", true) < 0 && overlapsTile(level, playerBox(p), "L", true) < 0 && (!level.finale || s.platform < 0)) {
    s.lastSafeX = p.x;
    s.lastSafeY = p.y;
  }
  return s;
}

export function hashState(s: SimState): string {
  const p = s.player;
  const enemies = s.enemies.map((e) => `${e.kind}:${e.state}:${e.x}:${e.y}:${e.facing}:${e.timer}:${e.cooldown}:${e.aimX}:${e.aimY}:${e.hp ?? (e.kind === "brute" ? 2 : 1)}:${e.hurt ?? 0}`).join(";");
  const shots = s.shots.map((shot) => `${shot.x}:${shot.y}:${shot.vx}:${shot.vy}:${shot.life}`).join(";");
  const playerShots = s.playerShots.map(shot => `${shot.x}:${shot.y}:${shot.vx}:${shot.vy}:${shot.life}:${Number(shot.charged)}:${shot.hitEnemies.join(".")}`).join(";");
  const hash = [p.charge, p.finisherCooldown, p.recoil, p.rangedTimer, p.rangedCooldown, playerShots, s.frame, p.x, p.y, p.vx, p.vy, p.facing, p.attackTimer, p.attackCooldown, p.attackHit ? 1 : 0, p.attackDirX, p.attackDirY, s.deadTimer, s.deaths, s.kills, s.boost, enemies, shots, s.finished ? 1 : 0, s.finishFrame, s.checkpointTile, s.switchMask, s.checkpointSwitchMask, s.combatMask, s.checkpointCombatMask, s.zipline, s.zipProgress, s.zipCooldown, s.platform, s.phaseMask, s.loadout.join("."), s.lootSeed, s.shields, s.invuln, s.claimedChestMask, s.lastSafeX, s.lastSafeY, s.pendingChest, s.pendingOffer.join("."), s.pendingPicks.join("."), s.chestX, s.chestY, s.fallSaveReady ? 1 : 0, s.quakeArmed ? 1 : 0, s.bossHits].join(",");
  const withBoss = (s.boss ? `${hash},${hashBoss(s.boss)}` : hash) + (s.dark ? `,${hashDark(s.dark)},${s.pendingTransition}` : "");
  return s.air ? `${withBoss},${hashAir(s.air)}` : withBoss;
}

/** Number of whole fixed steps to run for an accumulated real-time budget (ms). */
export function consumeSteps(accMs: number, maxSteps = 5): { steps: number; rest: number } {
  const dt = 1000 / STEP_HZ;
  let steps = Math.floor(accMs / dt);
  let rest = accMs - steps * dt;
  if (steps > maxSteps) {
    steps = maxSteps;
    rest = 0;
  }
  return { steps, rest };
}

export function formatTime(frames: number): string {
  const cs = Math.floor((frames * 100) / STEP_HZ);
  const m = Math.floor(cs / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return `${m}:${String(sec).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
}
