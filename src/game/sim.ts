// Deterministic fixed-step simulation (60 steps/s). Integer math only:
// positions and velocities are in subpixels (1px = 256). No clocks, no randomness.
import { IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "./input";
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
  };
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
  s.deaths += 1;
  s.deadTimer = C.respawnFrames;
  s.events |= EV_DIE;
  s.player.vx = 0;
  s.player.vy = 0;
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
    }
    return s;
  }

  const p = s.player;
  const dir = (input & IN_RIGHT ? 1 : 0) - (input & IN_LEFT ? 1 : 0);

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
    const maxSpeed = p.crouched && p.slideTimer === 0 ? C.crouchMax : C.runMax;
    if (p.slideTimer > 0) {
      p.slideTimer -= 1;
      p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), C.slideDecay);
    } else if (p.wallJumpLock > 0) {
      p.wallJumpLock -= 1;
    } else if (dir !== 0) {
      p.facing = dir;
      const accel = p.onGround ? C.accelGround : C.accelAir;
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
  }
  return s;
}

export function hashState(s: SimState): string {
  const p = s.player;
  return [s.frame, p.x, p.y, p.vx, p.vy, p.facing, s.deaths, s.finished ? 1 : 0, s.finishFrame, s.checkpointTile].join(",");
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
