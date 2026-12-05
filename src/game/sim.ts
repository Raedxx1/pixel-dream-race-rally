// Deterministic fixed-step simulation (60 steps/s). Integer math only:
// positions and velocities are in subpixels (1px = 256). No clocks, no randomness.
import { IN_AIM_DOWN, IN_AIM_LEFT, IN_AIM_RIGHT, IN_AIM_UP, IN_ATTACK, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "./input";
import { TILE, tileAt, type Level } from "./level";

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
}

export interface EnemyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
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
  kills: number;
  boost: number;
  combatX: number;
  combatY: number;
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
      if (tile === "#" || tile === "^") return false;
    }
  }
  return true;
}

function spawnEnemies(level: Level): Enemy[] {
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
      if (tileAt(level, tx, ty) !== "#" || tileAt(level, tx, ty - 1) === "#" || tileAt(level, tx, ty - 1) === "^") continue;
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
      .filter((entry) => Math.abs(entry.run[0]!.ty - markerFloor) <= 2)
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
        minX: fx - 24 * SUB, maxX: fx, baseY, facing: -1, timer: enemies.length * 17, cooldown: 80,
      });
      continue;
    }

    const minX = (first.tx * TILE + 2) * SUB;
    const maxX = ((last.tx + 1) * TILE - 26) * SUB;
    enemies.push({
      kind: "brute", state: "patrol", x: (centerTx * TILE + TILE / 2 - 12) * SUB, y: (floorY - 26) * SUB,
      w: 24, h: 26, minX, maxX: Math.max(minX, maxX), baseY: floorY * SUB, facing: -1, timer: 0, cooldown: 0,
    });
  }
  return enemies;
}

export function createSim(level: Level): SimState {
  return {
    frame: 0,
    player: spawnPlayer(level.startX, level.startY),
    prevInput: 0,
    checkX: level.startX,
    checkY: level.startY,
    checkpointTile: -1,
    deaths: 0,
    deadTimer: 0,
    finished: false,
    finishFrame: 0,
    events: 0,
    enemies: spawnEnemies(level),
    shots: [],
    kills: 0,
    boost: 0,
    combatX: 0,
    combatY: 0,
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

function moveAxis(level: Level, p: Player, axis: "x" | "y"): boolean {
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
    cur += step;
  }
  if (axis === "x") p.x = target;
  else p.y = target;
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

function die(s: SimState) {
  if (s.deadTimer > 0) return;
  s.deaths += 1;
  s.deadTimer = C.respawnFrames;
  s.events |= EV_DIE;
  s.player.vx = 0;
  s.player.vy = 0;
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
  const b = enemyBox(e);
  s.combatX = b.x + Math.floor(b.w / 2);
  s.combatY = b.y + Math.floor(b.h / 2);
  s.events |= EV_KILL;
}

function updatePlayerAttack(s: SimState, input: number, pressed: number) {
  const p = s.player;
  if (p.attackCooldown > 0) p.attackCooldown--;
  if ((pressed & IN_ATTACK) !== 0 && p.attackCooldown === 0) {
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
    p.attackTimer = 1;
    p.attackCooldown = C.attackCooldown;
    p.attackHit = false;
    s.events |= EV_ATTACK;
  }
  if (p.attackTimer <= 0) return;
  p.attackTimer++;
  if (p.attackTimer >= 3 && p.attackTimer <= 8 && !p.attackHit) {
    for (const e of s.enemies) if (e.state !== "dead" && attackHitsBox(p, enemyBox(e))) killEnemy(s, e);
    for (const shot of s.shots) {
      if (shot.life > 0 && attackHitsBox(p, { x: Math.floor(shot.x / SUB) - 3, y: Math.floor(shot.y / SUB) - 3, w: 6, h: 6 })) shot.life = 0;
    }
    p.attackHit = true;
  }
  if (p.attackTimer >= C.attackFrames) p.attackTimer = 0;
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
        if (Math.abs(dx) < 48 && Math.abs(dy) < 30 && e.cooldown === 0) {
          e.state = "windup";
          e.timer = 0;
          e.facing = dx < 0 ? -1 : 1;
        }
      } else if (e.state === "windup" && e.timer >= 20) {
        e.state = "punch";
        e.timer = 0;
      } else if (e.state === "punch") {
        const punch = { x: e.facing > 0 ? eb.x + e.w : eb.x - 18, y: eb.y + 3, w: 18, h: 14 };
        if (e.timer <= 7 && overlaps(punch, pb)) {
          die(s);
          s.events |= EV_ENEMY_HIT;
        }
        if (e.timer >= 10) {
          e.state = "recover";
          e.timer = 0;
          e.cooldown = 44;
        }
      } else if (e.state === "recover" && e.timer >= 18) {
        e.state = "patrol";
        e.timer = 0;
      }
      if (overlaps(eb, pb) && e.state !== "windup" && e.state !== "punch") {
        const alive = s.deadTimer === 0;
        die(s);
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
      if (Math.abs(dx) < 142 && Math.abs(dy) < 96 && e.cooldown === 0) {
        e.state = "charge";
        e.timer = 0;
      }
    } else if (e.state === "charge" && e.timer >= 42) {
      const sx = e.x + (e.facing > 0 ? e.w * SUB : 0);
      const sy = e.y + 9 * SUB;
      const targetX = p.x + (PW * SUB) / 2;
      const targetY = p.y + (PH * SUB) / 2;
      s.shots.push({ x: sx, y: sy, vx: Math.sign(targetX - sx) * 260, vy: Math.max(-145, Math.min(145, Math.trunc((targetY - sy) / 15))), life: 210 });
      e.state = "throw";
      e.timer = 0;
    } else if (e.state === "throw" && e.timer >= 14) {
      e.state = "hover";
      e.timer = 0;
      e.cooldown = 120;
    }
    if (overlaps(eb, pb) && e.state !== "charge" && e.state !== "throw") {
      const alive = s.deadTimer === 0;
      die(s);
      if (alive) s.events |= EV_ENEMY_HIT;
    }
  }

  for (const shot of s.shots) {
    if (shot.life <= 0) continue;
    shot.x += shot.vx;
    shot.y += shot.vy;
    shot.life--;
    const box = { x: Math.floor(shot.x / SUB) - 3, y: Math.floor(shot.y / SUB) - 3, w: 6, h: 6 };
    if (overlaps(box, pb)) {
      die(s);
      s.events |= EV_ENEMY_HIT;
      shot.life = 0;
    } else if (solidIn(level, box)) shot.life = 0;
  }
  s.shots = s.shots.filter((shot) => shot.life > 0);
}

/** Advance one fixed step. Mutates and returns state. */
export function step(level: Level, s: SimState, input: number): SimState {
  s.events = 0;
  const pressed = input & ~s.prevInput;
  const released = s.prevInput & ~input;
  s.prevInput = input;
  if (s.finished) return s;
  s.frame += 1;

  if (s.deadTimer > 0) {
    s.deadTimer -= 1;
    if (s.deadTimer === 0) {
      const facing = s.player.facing;
      s.player = spawnPlayer(s.checkX, s.checkY);
      s.player.facing = facing;
      s.enemies = spawnEnemies(level);
      s.shots = [];
      s.boost = 0;
    }
    return s;
  }

  const p = s.player;
  const dir = (input & IN_RIGHT ? 1 : 0) - (input & IN_LEFT ? 1 : 0);
  if (dir !== 0) p.facing = dir;
  updatePlayerAttack(s, input, pressed);

  p.jumpBuffer = pressed & IN_JUMP ? C.buffer : Math.max(0, p.jumpBuffer - 1);
  p.onGround = solidIn(level, offset(playerBox(p), 0, 1));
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
    p.dashTimer = C.dashFrames;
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
      const cap = C.runMax + (C.runMax >> 1);
      if (Math.abs(p.vx) > cap) p.vx = Math.sign(p.vx) * cap;
      if (p.vy < 0) p.vy = Math.trunc(p.vy / 2);
    }
  } else {
    const boost = 100 + s.boost * 4;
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
      p.vy = Math.trunc(p.vy / 2);
      p.canCut = false;
    }

    const g = input & IN_JUMP && Math.abs(p.vy) < C.apexBand ? C.gravityApex : C.gravity;
    p.vy += g;
    const sliding = p.wallDir !== 0 && dir === p.wallDir && p.vy > 0;
    const maxFall = sliding ? C.wallSlideMax : C.maxFall;
    if (p.vy > maxFall) p.vy = maxFall;
  }

  const wasGround = p.onGround;
  moveAxis(level, p, "x");
  const hitY = moveAxis(level, p, "y");
  if (hitY && !wasGround && solidIn(level, offset(playerBox(p), 0, 1))) s.events |= EV_LAND;

  const b = playerBox(p);
  if (b.y > level.height * TILE) {
    die(s);
    return s;
  }
  if (overlapsTile(level, b, "^", true) >= 0) {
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
    s.events |= EV_CHECKPOINT;
  }
  if (overlapsTile(level, b, "G", false) >= 0) {
    s.finished = true;
    s.finishFrame = s.frame;
    s.events |= EV_FINISH;
    return s;
  }
  updateEnemies(level, s);
  return s;
}

export function hashState(s: SimState): string {
  const p = s.player;
  const enemies = s.enemies.map((e) => `${e.kind}:${e.state}:${e.x}:${e.y}:${e.facing}:${e.timer}:${e.cooldown}`).join(";");
  const shots = s.shots.map((shot) => `${shot.x}:${shot.y}:${shot.vx}:${shot.vy}:${shot.life}`).join(";");
  return [s.frame, p.x, p.y, p.vx, p.vy, p.facing, p.attackTimer, p.attackCooldown, p.attackHit ? 1 : 0, p.attackDirX, p.attackDirY, s.deadTimer, s.deaths, s.kills, s.boost, enemies, shots, s.finished ? 1 : 0, s.finishFrame, s.checkpointTile].join(",");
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
