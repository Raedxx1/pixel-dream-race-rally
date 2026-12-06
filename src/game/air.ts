// Pure deterministic 60 Hz aerial shoot-'em-up simulation for Solatri (Boss #2).
// Integer subpixels (1 px = 256), no Math.random, no Date, no DOM.
import { cardStats } from "./cards";
import { IN_ATTACK, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RANGED, IN_RIGHT, IN_UP } from "./input";
import { EV_BOSS_DEFEAT, EV_BOSS_HIT, EV_BOSS_HURT } from "./boss";
import {
  AIR_SUB,
  CARPET_ALTITUDES,
  P1_CYCLE,
  P2_CYCLE,
  P3_CYCLE,
  SOLATRI_TUNING,
  angleStep,
  bossAirBox,
  createAirBoss,
  hashAirBoss,
  iAtan2,
  iCos,
  iDistSq,
  iSin,
  phaseEntryHp,
  type AirAttackId,
  type AirBossState,
  type AirEnemyBullet,
} from "./airBoss";
import type { Level } from "./level";
import type { SimState } from "./sim";

export interface AerialArena {
  width: number;
  height: number;
  bossId: "solatri";
}

// Aerial-specific event bits (cosmetic audio/vfx only, cleared every step).
export const EV_AIR_GUN = 1;
export const EV_AIR_ROCKET = 2;
export const EV_AIR_BLAST_SM = 4;
export const EV_AIR_BLAST_MD = 8;
export const EV_AIR_BLAST_LG = 16;
export const EV_AIR_DODGE = 32;
export const EV_AIR_HURT = 64;
export const EV_AIR_SECOND_WIND = 128;
export const EV_AIR_BOSS_HURT = 256;
export const EV_AIR_PHASE = 512;
export const EV_AIR_OVERHEAT = 1024;
export const EV_AIR_MEGA_SIREN = 2048;
export const EV_AIR_LASER = 4096;
export const EV_AIR_DEFEAT = 8192;
export const EV_AIR_CHARGE_TICK = 16384;
export const EV_AIR_SHOCKWAVE = 32768;

const EV_DIE = 16;
const EV_FINISH = 128;
const EV_CHARGE_READY = 524288;
const EV_SHIELD_ABSORB = 2097152;
const EV_FALL_SAVE = 16777216;
const EV_EARTHQUAKE = 33554432;

export interface AirPlayerBullet {
  x: number;
  y: number;
  vx: number;
  r: number;
  life: number;
}

export interface AirRocket {
  x: number;
  y: number;
  vx: number;
  life: number;
  blastR: number;
}

export interface AirPlaneState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hearts: number;
  gunCooldown: number;
  barrel: number;
  charge: number;
  rocketCooldown: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirY: number;
  dodgeHitBoss: boolean;
  focus: boolean;
  killStacks: number;
  secondWindReady: boolean;
  secondWindFlash: number;
  hitFlash: number;
  fireFlash: number;
  rocketFlash: number;
  spawnTimer: number;
}

export interface AirState {
  plane: AirPlaneState;
  boss: AirBossState;
  playerBullets: AirPlayerBullet[];
  rockets: AirRocket[];
  events: number;
  shockwaveTimer: number;
}

function createPlane(fallSave: boolean): AirPlaneState {
  return {
    x: 68 * AIR_SUB,
    y: 135 * AIR_SUB,
    vx: 0,
    vy: 0,
    hearts: SOLATRI_TUNING.playerHearts,
    gunCooldown: 0,
    barrel: 0,
    charge: 0,
    rocketCooldown: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 1,
    dodgeDirY: 0,
    dodgeHitBoss: false,
    focus: false,
    killStacks: 0,
    secondWindReady: fallSave,
    secondWindFlash: 0,
    hitFlash: 0,
    fireFlash: 0,
    rocketFlash: 0,
    spawnTimer: 30,
  };
}

export function createAirState(fallSave: boolean): AirState {
  return {
    plane: createPlane(fallSave),
    boss: createAirBoss(),
    playerBullets: [],
    rockets: [],
    events: 0,
    shockwaveTimer: 0,
  };
}

export function planeHitbox(p: AirPlaneState): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.floor(p.x / AIR_SUB) - Math.floor(SOLATRI_TUNING.planeHitW / 2),
    y: Math.floor(p.y / AIR_SUB) - Math.floor(SOLATRI_TUNING.planeHitH / 2),
    w: SOLATRI_TUNING.planeHitW,
    h: SOLATRI_TUNING.planeHitH,
  };
}

function boxOverlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function circleHitsBox(cx: number, cy: number, r: number, b: { x: number; y: number; w: number; h: number }): boolean {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return iDistSq(cx - nx, cy - ny) <= r * r;
}

function spawnEnemyBullet(air: AirState, bullet: AirEnemyBullet): boolean {
  const b = air.boss;
  if (b.bullets.length >= SOLATRI_TUNING.maxEnemyBullets) return false;
  // Fairness rule: bullets never spawn closer than 40 px to the plane.
  const dx = Math.floor((bullet.x - air.plane.x) / AIR_SUB);
  const dy = Math.floor((bullet.y - air.plane.y) / AIR_SUB);
  if (iDistSq(dx, dy) < SOLATRI_TUNING.minSpawnDistPx * SOLATRI_TUNING.minSpawnDistPx) return false;
  b.bullets.push(bullet);
  return true;
}

function clearSmallBullets(air: AirState) {
  air.boss.bullets = [];
  air.boss.bombs = [];
  air.boss.hazards = [];
}

function clearAllProjectiles(air: AirState) {
  air.boss.bullets = [];
  air.boss.drones = [];
  air.boss.bombs = [];
  air.boss.mines = [];
  air.boss.lasers = [];
  air.boss.megaRocket = null;
  air.boss.hazards = [];
  air.playerBullets = [];
  air.rockets = [];
}

function damageSolatri(air: AirState, s: SimState, rawAmount: number): void {
  const b = air.boss;
  if (b.phase === "entrance" || b.phase === "t12" || b.phase === "t23" || b.phase === "defeated") return;
  const dmg = b.overheat ? rawAmount * 2 : rawAmount;
  b.hp = Math.max(0, b.hp - dmg);
  b.hitFlash = 3;
  air.events |= EV_AIR_BOSS_HURT;
  s.events |= EV_BOSS_HIT;

  if (b.hp === 0) {
    b.phase = "defeated";
    b.attack = "none";
    b.overheat = false;
    clearAllProjectiles(air);
    air.events |= EV_AIR_DEFEAT | EV_AIR_BLAST_LG;
    s.events |= EV_BOSS_DEFEAT | EV_FINISH;
    s.finished = true;
    s.finishFrame = s.frame;
    return;
  }
  if (b.phase === "p1" && b.hp <= SOLATRI_TUNING.p2Hp) {
    b.phase = "t12";
    b.phaseTimer = SOLATRI_TUNING.transitionFrames;
    b.attack = "none";
    b.overheat = false;
    b.tauntTimer = 95;
    b.tauntId = 1;
    clearAllProjectiles(air);
    air.events |= EV_AIR_PHASE;
  } else if (b.phase === "p2" && b.hp <= SOLATRI_TUNING.p3Hp) {
    b.phase = "t23";
    b.phaseTimer = SOLATRI_TUNING.transitionFrames;
    b.attack = "none";
    b.overheat = false;
    b.tauntTimer = 95;
    b.tauntId = 2;
    clearAllProjectiles(air);
    air.events |= EV_AIR_PHASE;
  }
}

function hurtPlane(air: AirState, s: SimState): void {
  const p = air.plane;
  if (s.invuln > 0 || p.dodgeTimer > 0 || s.deadTimer > 0 || s.finished) return;
  const stats = cardStats(s.loadout);
  s.bossHits++;
  if (stats.bossBarrier && s.bossHits % 2 === 0) {
    s.invuln = SOLATRI_TUNING.invulnFrames;
    s.events |= EV_SHIELD_ABSORB;
    return;
  }
  if (s.shields > 0) {
    s.shields--;
    s.invuln = SOLATRI_TUNING.invulnFrames;
    s.events |= EV_SHIELD_ABSORB;
    return;
  }
  if (p.hearts === 1 && p.secondWindReady) {
    p.secondWindReady = false;
    p.secondWindFlash = 36;
    s.invuln = SOLATRI_TUNING.secondWindInvuln;
    air.events |= EV_AIR_SECOND_WIND;
    s.events |= EV_FALL_SAVE;
    return;
  }
  p.hearts = Math.max(0, p.hearts - 1);
  p.hitFlash = 14;
  air.events |= EV_AIR_HURT;
  s.events |= EV_BOSS_HURT;
  if (p.hearts === 0) {
    s.deadTimer = SOLATRI_TUNING.crashFrames;
    s.deaths++;
    p.charge = 0;
    air.events |= EV_AIR_BLAST_LG;
    s.events |= EV_DIE;
  } else {
    s.invuln = SOLATRI_TUNING.invulnFrames;
  }
}

function respawnAtPhaseCheckpoint(air: AirState, s: SimState): void {
  const stats = cardStats(s.loadout);
  const cp = air.boss.checkpointPhase;
  air.plane = createPlane(stats.fallSave);
  s.shields = stats.shieldCapacity;
  s.invuln = 45;
  s.bossHits = 0;
  clearAllProjectiles(air);
  const b = air.boss;
  b.phase = cp;
  b.hp = phaseEntryHp(cp);
  b.x = SOLATRI_TUNING.bossAnchorX * AIR_SUB;
  b.y = SOLATRI_TUNING.bossAnchorY * AIR_SUB;
  b.baseY = SOLATRI_TUNING.bossAnchorY * AIR_SUB;
  b.attackIndex = 0;
  b.attack = "none";
  b.attackTimer = 24;
  b.overheat = false;
  b.hitFlash = 0;
  b.lockTimer = 0;
}

function onEnemyDestroyed(air: AirState, s: SimState): void {
  const stats = cardStats(s.loadout);
  s.kills++;
  if (stats.killBoostPct > 0) air.plane.killStacks = Math.min(5, air.plane.killStacks + 1);
  if (stats.chain) air.plane.rocketCooldown = Math.max(0, air.plane.rocketCooldown - 60);
}

function explodeMine(air: AirState, s: SimState, index: number): void {
  const mine = air.boss.mines[index];
  if (!mine || mine.hp <= 0) return;
  mine.hp = 0;
  mine.life = 0;
  air.events |= EV_AIR_BLAST_MD;
  const mx = Math.floor(mine.x / AIR_SUB);
  const my = Math.floor(mine.y / AIR_SUB);
  // Chain to neighbouring mines within 28 px.
  for (let j = 0; j < air.boss.mines.length; j++) {
    const other = air.boss.mines[j];
    if (!other || other.hp <= 0) continue;
    const ox = Math.floor(other.x / AIR_SUB);
    const oy = Math.floor(other.y / AIR_SUB);
    if (iDistSq(mx - ox, my - oy) <= 28 * 28) explodeMine(air, s, j);
  }
  // Mine detonated within 40 px of boss deals 5 damage.
  const bx = Math.floor(air.boss.x / AIR_SUB);
  const by = Math.floor(air.boss.y / AIR_SUB);
  if (iDistSq(mx - bx, my - by) <= 40 * 40) {
    damageSolatri(air, s, 5);
  }
}

function detonateRocket(air: AirState, s: SimState, rxPx: number, ryPx: number, blastR: number, hitBoss: boolean): void {
  const stats = cardStats(s.loadout);
  air.events |= EV_AIR_BLAST_LG;
  const r2 = blastR * blastR;
  // Destroy every SHOOTABLE enemy bullet in the blast radius.
  air.boss.bullets = air.boss.bullets.filter(u => {
    if (!u.shootable) return true;
    const dx = Math.floor(u.x / AIR_SUB) - rxPx;
    const dy = Math.floor(u.y / AIR_SUB) - ryPx;
    if (iDistSq(dx, dy) <= r2) {
      onEnemyDestroyed(air, s);
      return false;
    }
    return true;
  });
  // Damage drones in blast radius.
  for (const d of air.boss.drones) {
    const dx = Math.floor(d.x / AIR_SUB) - rxPx;
    const dy = Math.floor(d.y / AIR_SUB) - ryPx;
    if (iDistSq(dx, dy) <= r2) {
      d.hp = 0;
      d.life = 0;
      onEnemyDestroyed(air, s);
    }
  }
  // Detonate mines in blast radius.
  for (let i = 0; i < air.boss.mines.length; i++) {
    const m = air.boss.mines[i];
    if (!m || m.hp <= 0) continue;
    const dx = Math.floor(m.x / AIR_SUB) - rxPx;
    const dy = Math.floor(m.y / AIR_SUB) - ryPx;
    if (iDistSq(dx, dy) <= r2) explodeMine(air, s, i);
  }
  // Mega-Rocket: only damaged by charged rocket!
  if (air.boss.megaRocket && air.boss.megaRocket.active) {
    const dx = Math.floor(air.boss.megaRocket.x / AIR_SUB) - rxPx;
    const dy = Math.floor(air.boss.megaRocket.y / AIR_SUB) - ryPx;
    if (iDistSq(dx, dy) <= (blastR + 18) * (blastR + 18)) {
      air.boss.megaRocket = null;
      clearSmallBullets(air);
      air.shockwaveTimer = 24;
      air.events |= EV_AIR_SHOCKWAVE | EV_AIR_BLAST_LG;
      onEnemyDestroyed(air, s);
    }
  }
  if (hitBoss) {
    damageSolatri(air, s, SOLATRI_TUNING.rocketDamage);
    if (stats.earthquake) {
      clearSmallBullets(air);
      air.shockwaveTimer = 24;
      air.events |= EV_AIR_SHOCKWAVE;
      s.events |= EV_EARTHQUAKE;
    }
  }
}

function nextBossAttack(b: AirBossState): void {
  b.overheat = false;
  b.lockTimer = 0;
  if (b.phase === "p3" && b.hp <= SOLATRI_TUNING.rageHp) {
    b.attack = "c4_rage";
    b.attackTimer = 0;
    return;
  }
  const cycle = b.phase === "p1" ? P1_CYCLE : b.phase === "p2" ? P2_CYCLE : P3_CYCLE;
  const attack: AirAttackId = cycle[b.attackIndex % cycle.length] ?? "a4_overheat";
  b.attackIndex = (b.attackIndex + 1) % cycle.length;
  b.attack = attack;
  b.attackTimer = 0;
}

function stepBossBehavior(air: AirState, s: SimState): void {
  const b = air.boss;
  const p = air.plane;
  if (b.hitFlash > 0) b.hitFlash--;
  if (b.tauntTimer > 0) b.tauntTimer--;
  if (b.lockTimer > 0) b.lockTimer--;

  const anchorX = SOLATRI_TUNING.bossAnchorX * AIR_SUB;
  const anchorY = SOLATRI_TUNING.bossAnchorY * AIR_SUB;

  if (b.phase === "entrance") {
    b.phaseTimer--;
    const progress = SOLATRI_TUNING.entranceFrames - b.phaseTimer;
    const startX = (SOLATRI_TUNING.width + 60) * AIR_SUB;
    b.x = startX + Math.trunc(((anchorX - startX) * progress) / SOLATRI_TUNING.entranceFrames);
    b.y = anchorY;
    if (b.phaseTimer <= 0) {
      b.phase = "p1";
      b.x = anchorX;
      b.tauntTimer = 95;
      b.tauntId = 0;
      nextBossAttack(b);
    }
    return;
  }

  if (b.phase === "t12" || b.phase === "t23") {
    b.phaseTimer--;
    b.x += Math.trunc((anchorX - b.x) / 8);
    b.y += Math.trunc((anchorY - b.y) / 8);
    if (b.phaseTimer <= 0) {
      const nextP = b.phase === "t12" ? "p2" : "p3";
      b.phase = nextP;
      b.checkpointPhase = nextP;
      b.attackIndex = 0;
      // Re-arm Second Wind on new phase.
      air.plane.secondWindReady = cardStats(s.loadout).fallSave;
      nextBossAttack(b);
    }
    return;
  }

  if (b.phase === "defeated") return;

  // Idle / attack movement: smooth integer sine bob unless carpet-bombing or overheating.
  const isRage = b.phase === "p3" && b.hp <= SOLATRI_TUNING.rageHp;
  if (b.attack === "a4_overheat" || b.attack === "b5_overheat") {
    b.x += Math.trunc((anchorX - b.x) / 8);
  } else if (b.attack === "b1_carpet") {
    const topY = 44 * AIR_SUB;
    b.y += Math.trunc((topY - b.y) / 6);
    b.x += b.sweepDir * 384; // 1.5 px/frame
    if (b.x < 130 * AIR_SUB) b.sweepDir = 1;
    if (b.x > 410 * AIR_SUB) b.sweepDir = -1;
  } else {
    b.bobTick += isRage ? 2 : 1;
    const angle = Math.trunc((b.bobTick * 256) / SOLATRI_TUNING.bossBobPeriod);
    const targetY = b.baseY + Math.trunc((iSin(angle) * SOLATRI_TUNING.bossBobAmp * AIR_SUB) / 256);
    b.x += Math.trunc((anchorX - b.x) / 10);
    b.y += Math.trunc((targetY - b.y) / 6);
  }

  if (b.attack === "none") {
    b.attackTimer--;
    if (b.attackTimer <= 0) nextBossAttack(b);
    return;
  }

  b.attackTimer++;
  const t = b.attackTimer;

  switch (b.attack) {
    case "a1_cannon": {
      // 18-frame telegraph, then 3 volleys 36 frames apart (at 18, 54, 90).
      if (t === 18 || t === 54 || t === 90) {
        const aim = iAtan2(p.y - b.y, p.x - b.x);
        const spd = 563; // 2.2 px/f
        for (const offset of [-10, 0, 10]) { // ~14 deg = 10/256
          const ang = (aim + offset + 256) % 256;
          spawnEnemyBullet(air, {
            x: b.x - 24 * AIR_SUB, y: b.y,
            vx: Math.trunc((iCos(ang) * spd) / 256),
            vy: Math.trunc((iSin(ang) * spd) / 256),
            r: 4, shootable: false, hp: 1, life: 220, homing: 0, angle: ang, kind: "slug", targetX: 0, targetY: 0,
          });
        }
        b.baseY = (t === 18 ? 95 : t === 54 ? 175 : 135) * AIR_SUB;
      }
      if (t >= 126) { b.baseY = anchorY; nextBossAttack(b); }
      break;
    }

    case "a2_pods": {
      // Crosshair locks player for 40 frames, then 4 pods launch 20 frames apart.
      if (t <= 40) {
        b.lockX = p.x;
        b.lockY = p.y;
        b.lockTimer = 2;
      }
      if (t === 40 || t === 60 || t === 80 || t === 100) {
        const tx = t === 40 ? b.lockX : p.x;
        const ty = t === 40 ? b.lockY : p.y;
        b.lockX = tx; b.lockY = ty; b.lockTimer = 18;
        const ang = iAtan2(ty - (b.y - 20 * AIR_SUB), tx - b.x);
        const spd = 614; // 2.4 px/f
        spawnEnemyBullet(air, {
          x: b.x, y: b.y - 20 * AIR_SUB,
          vx: Math.trunc((iCos(ang) * spd) / 256),
          vy: Math.trunc((iSin(ang) * spd) / 256),
          r: 5, shootable: false, hp: 1, life: 90, homing: 0, angle: ang, kind: "pod", targetX: tx, targetY: ty,
        });
      }
      if (t >= 140) nextBossAttack(b);
      break;
    }

    case "a3_drones": {
      if (t === 20) {
        for (let i = 0; i < 2; i++) {
          b.drones.push({
            x: (SOLATRI_TUNING.width + 16) * AIR_SUB,
            y: (80 + i * 110) * AIR_SUB,
            baseY: (80 + i * 110) * AIR_SUB,
            hp: 3, life: 360, fireTimer: 60 + i * 30, phaseOffset: i * 128, hitFlash: 0,
          });
        }
      }
      if (t >= 110) nextBossAttack(b);
      break;
    }

    case "a4_overheat":
    case "b5_overheat": {
      if (t === 1) { b.overheat = true; air.events |= EV_AIR_OVERHEAT; }
      const dur = b.phase === "p3" && b.hp <= SOLATRI_TUNING.rageHp
        ? SOLATRI_TUNING.finalOverheatFrames
        : SOLATRI_TUNING.overheatFrames;
      if (t >= dur) { b.overheat = false; nextBossAttack(b); }
      break;
    }

    case "b1_carpet": {
      // Sweep top edge dropping a bomb every 18 frames (6 bombs).
      if (t >= 20 && t <= 110 && (t - 20) % 18 === 0) {
        const idx = Math.trunc((t - 20) / 18) % CARPET_ALTITUDES.length;
        b.bombs.push({
          x: b.x, y: b.y + 16 * AIR_SUB, vy: 320, fuse: 30,
          burstY: (CARPET_ALTITUDES[idx] ?? 135) * AIR_SUB,
        });
      }
      if (t >= 150) nextBossAttack(b);
      break;
    }

    case "b2_homing": {
      if (t === 24 || t === 56) {
        const ang = iAtan2(p.y - b.y, p.x - b.x);
        const spd = 460; // 1.8 px/f
        spawnEnemyBullet(air, {
          x: b.x - 20 * AIR_SUB, y: b.y + (t === 24 ? -14 : 14) * AIR_SUB,
          vx: Math.trunc((iCos(ang) * spd) / 256),
          vy: Math.trunc((iSin(ang) * spd) / 256),
          r: 5, shootable: true, hp: 2, life: 240, homing: 90, angle: ang, kind: "missile", targetX: 0, targetY: 0,
        });
      }
      if (t >= 120) nextBossAttack(b);
      break;
    }

    case "b3_mines": {
      if (t === 24) {
        // 7 mines in two staggered columns drifting left at 0.9 px/f (230 subpx).
        const col1 = [46, 106, 166, 226];
        const col2 = [76, 136, 196];
        for (const my of col1) b.mines.push({ x: (SOLATRI_TUNING.width - 14) * AIR_SUB, y: my * AIR_SUB, vx: -230, hp: 2, life: 520 });
        for (const my of col2) b.mines.push({ x: (SOLATRI_TUNING.width + 26) * AIR_SUB, y: my * AIR_SUB, vx: -230, hp: 2, life: 520 });
      }
      if (t >= 130) nextBossAttack(b);
      break;
    }

    case "b4_spiral": {
      // 3-arm spiral for 120 frames after 20-frame telegraph, speed 1.8 px/f (460 subpx).
      if (t >= 20 && t < 140 && (t - 20) % 10 === 0) {
        b.spiralAngle = (b.spiralAngle + 18) % 256; // ~2.5 deg/f * 10 = ~25 deg = 18/256
        for (let arm = 0; arm < 3; arm++) {
          const ang = (b.spiralAngle + Math.trunc((arm * 256) / 3)) % 256;
          spawnEnemyBullet(air, {
            x: b.x - 16 * AIR_SUB, y: b.y + 8 * AIR_SUB,
            vx: Math.trunc((iCos(ang) * 460) / 256),
            vy: Math.trunc((iSin(ang) * 460) / 256),
            r: 3, shootable: false, hp: 1, life: 240, homing: 0, angle: ang, kind: "slug", targetX: 0, targetY: 0,
          });
        }
      }
      if (t >= 156) nextBossAttack(b);
      break;
    }

    case "c1_laser": {
      // Two beams: 36-frame warning, 40-frame beam, second beam 30 frames later, >= 40 px corridor.
      if (t === 1) {
        const y1 = Math.max(44, Math.min(226, Math.floor(p.y / AIR_SUB)));
        b.lasers.push({ y: y1, warnTimer: 36, activeTimer: 40 });
      }
      if (t === 31) {
        const firstY = b.lasers[0]?.y ?? 135;
        const y2 = firstY > 135 ? Math.max(44, firstY - 72) : Math.min(226, firstY + 72);
        b.lasers.push({ y: y2, warnTimer: 36, activeTimer: 40 });
      }
      if (t >= 120) nextBossAttack(b);
      break;
    }

    case "c2_megarocket": {
      if (t === 24 && !b.megaRocket) {
        b.megaRocket = {
          x: (SOLATRI_TUNING.width - 36) * AIR_SUB,
          y: b.y,
          angle: 128, // left
          life: 440,
          active: true,
        };
        air.events |= EV_AIR_MEGA_SIREN;
      }
      if (t >= 130) nextBossAttack(b);
      break;
    }

    case "c3_curtain": {
      if (t === 18) {
        for (let i = 0; i < 3; i++) {
          b.drones.push({
            x: (SOLATRI_TUNING.width + 16) * AIR_SUB,
            y: (56 + i * 78) * AIR_SUB,
            baseY: (56 + i * 78) * AIR_SUB,
            hp: 3, life: 360, fireTimer: 55 + i * 25, phaseOffset: i * 85, hitFlash: 0,
          });
        }
      }
      // Curtain with moving gap (120-frame triangle wave, gap width 56 px).
      if (t >= 24 && t <= 144 && (t - 24) % 24 === 0) {
        const phase = (t - 24) % 120;
        const tri = phase < 60 ? phase : 120 - phase;
        const gapCenter = 66 + Math.trunc((tri * 138) / 60);
        for (let py = 24; py <= 246; py += 26) {
          if (Math.abs(py - gapCenter) < 28) continue;
          spawnEnemyBullet(air, {
            x: b.x - 20 * AIR_SUB, y: py * AIR_SUB,
            vx: -486, vy: 0, // 1.9 px/f
            r: 4, shootable: false, hp: 1, life: 260, homing: 0, angle: 128, kind: "slug", targetX: 0, targetY: 0,
          });
        }
      }
      if (t >= 168) nextBossAttack(b);
      break;
    }

    case "c4_rage": {
      // Alternate laser and slug fan every 50 frames, ending with 120-frame overheat.
      if (t === 1 || t === 101) {
        const ly = Math.max(44, Math.min(226, Math.floor(p.y / AIR_SUB)));
        b.lasers.push({ y: ly, warnTimer: 36, activeTimer: 36 });
      }
      if (t === 51 || t === 151) {
        const aim = iAtan2(p.y - b.y, p.x - b.x);
        for (const offset of [-14, -7, 0, 7, 14]) {
          const ang = (aim + offset + 256) % 256;
          spawnEnemyBullet(air, {
            x: b.x - 24 * AIR_SUB, y: b.y,
            vx: Math.trunc((iCos(ang) * 588) / 256),
            vy: Math.trunc((iSin(ang) * 588) / 256),
            r: 4, shootable: false, hp: 1, life: 220, homing: 0, angle: ang, kind: "slug", targetX: 0, targetY: 0,
          });
        }
      }
      if (t >= 200) {
        b.attack = "a4_overheat";
        b.attackTimer = 0;
      }
      break;
    }
  }
}

export function stepAir(_level: Level, s: SimState, input: number): SimState {
  const air = s.air;
  if (!air) return s;
  air.events = 0;
  if (air.shockwaveTimer > 0) air.shockwaveTimer--;

  // Handle crash timer & phase checkpoint respawn.
  if (s.deadTimer > 0) {
    s.deadTimer--;
    if (s.deadTimer === 0) respawnAtPhaseCheckpoint(air, s);
    return s;
  }

  const p = air.plane;
  const b = air.boss;
  const stats = cardStats(s.loadout);
  const prevInput = s.prevInput; // already updated in sim.ts prelude; track press via timers
  void prevInput;

  if (p.spawnTimer > 0) p.spawnTimer--;
  if (p.hitFlash > 0) p.hitFlash--;
  if (p.fireFlash > 0) p.fireFlash--;
  if (p.rocketFlash > 0) p.rocketFlash--;
  if (p.secondWindFlash > 0) p.secondWindFlash--;
  if (p.gunCooldown > 0) p.gunCooldown--;
  if (p.rocketCooldown > 0) p.rocketCooldown--;
  if (p.dodgeCooldown > 0) p.dodgeCooldown--;

  // 1. Movement & Focus & Dodge Roll
  let mx = (input & IN_RIGHT ? 1 : 0) - (input & IN_LEFT ? 1 : 0);
  let my = (input & IN_DOWN ? 1 : 0) - (input & IN_UP ? 1 : 0);
  p.focus = (input & IN_JUMP) !== 0 && p.dodgeTimer === 0;

  if ((input & IN_DASH) !== 0 && p.dodgeTimer === 0 && p.dodgeCooldown === 0) {
    p.dodgeTimer = stats.dashFrames + SOLATRI_TUNING.dodgeBonusFrames;
    p.dodgeCooldown = SOLATRI_TUNING.dodgeCooldown;
    p.dodgeDirX = mx === 0 && my === 0 ? 1 : mx;
    p.dodgeDirY = mx === 0 && my === 0 ? 0 : my;
    p.dodgeHitBoss = false;
    air.events |= EV_AIR_DODGE;
  }

  if (p.dodgeTimer > 0) {
    p.dodgeTimer--;
    let dx = p.dodgeDirX * SOLATRI_TUNING.dodgeSpeed;
    let dy = p.dodgeDirY * SOLATRI_TUNING.dodgeSpeed;
    if (p.dodgeDirX !== 0 && p.dodgeDirY !== 0) {
      dx = Math.trunc((dx * SOLATRI_TUNING.diagScale) / 256);
      dy = Math.trunc((dy * SOLATRI_TUNING.diagScale) / 256);
    }
    p.vx = dx;
    p.vy = dy;
  } else {
    const speedPct = 100 + stats.runPct + p.killStacks * stats.killBoostPct;
    const baseSpd = p.focus ? SOLATRI_TUNING.planeFocusSpeed : SOLATRI_TUNING.planeSpeed;
    const maxSpd = Math.trunc((baseSpd * speedPct) / 100);
    let tvx = mx * maxSpd;
    let tvy = my * maxSpd;
    if (mx !== 0 && my !== 0) {
      tvx = Math.trunc((tvx * SOLATRI_TUNING.diagScale) / 256);
      tvy = Math.trunc((tvy * SOLATRI_TUNING.diagScale) / 256);
    }
    const acc = SOLATRI_TUNING.planeAccel;
    if (p.vx < tvx) p.vx = Math.min(tvx, p.vx + acc);
    else if (p.vx > tvx) p.vx = Math.max(tvx, p.vx - acc);
    if (p.vy < tvy) p.vy = Math.min(tvy, p.vy + acc);
    else if (p.vy > tvy) p.vy = Math.max(tvy, p.vy - acc);
  }

  p.x += p.vx;
  p.y += p.vy;
  const minX = (SOLATRI_TUNING.margin + 18) * AIR_SUB;
  const maxX = (SOLATRI_TUNING.width - SOLATRI_TUNING.margin - 18) * AIR_SUB;
  const minY = (SOLATRI_TUNING.margin + 10) * AIR_SUB;
  const maxY = (SOLATRI_TUNING.height - SOLATRI_TUNING.margin - 10) * AIR_SUB;
  if (p.x < minX) { p.x = minX; p.vx = 0; }
  if (p.x > maxX) { p.x = maxX; p.vx = 0; }
  if (p.y < minY) { p.y = minY; p.vy = 0; }
  if (p.y > maxY) { p.y = maxY; p.vy = 0; }

  // Sync player x/y for any shared UI/effects
  s.player.x = p.x;
  s.player.y = p.y;

  // 2. Guns (hold IN_RANGED) & Rocket charge (hold IN_ATTACK, release at full charge)
  if (p.dodgeTimer === 0) {
    if ((input & IN_RANGED) !== 0 && p.gunCooldown === 0) {
      const interval = Math.max(4, SOLATRI_TUNING.gunInterval - Math.floor((24 - stats.attackCooldown) / 2));
      p.gunCooldown = interval;
      p.barrel = 1 - p.barrel;
      p.fireFlash = 3;
      const thickness = SOLATRI_TUNING.gunThicknessBase + (stats.halfWidthPx - 10);
      const r = Math.max(2, Math.floor(thickness / 2));
      air.playerBullets.push({
        x: p.x + 16 * AIR_SUB,
        y: p.y + (p.barrel === 0 ? -3 : 3) * AIR_SUB,
        vx: SOLATRI_TUNING.gunSpeed,
        r,
        life: 90,
      });
      air.events |= EV_AIR_GUN;
    }

    if ((input & IN_ATTACK) !== 0) {
      if (p.charge < SOLATRI_TUNING.chargeFrames) {
        p.charge++;
        if (p.charge === 10 || p.charge === 20) air.events |= EV_AIR_CHARGE_TICK;
        if (p.charge === SOLATRI_TUNING.chargeFrames) s.events |= EV_CHARGE_READY;
      }
    } else if (p.charge > 0) {
      if (p.charge >= SOLATRI_TUNING.chargeFrames && p.rocketCooldown === 0) {
        p.rocketCooldown = SOLATRI_TUNING.rocketCooldown;
        p.rocketFlash = 8;
        air.rockets.push({
          x: p.x + 18 * AIR_SUB,
          y: p.y,
          vx: SOLATRI_TUNING.rocketSpeedMin,
          life: SOLATRI_TUNING.rocketLife,
          blastR: SOLATRI_TUNING.rocketBlastBase + (stats.reachPx - 44),
        });
        air.events |= EV_AIR_ROCKET;
      }
      p.charge = 0;
    }
  } else if (stats.electricDash) {
    // Electric dash breaks every enemy bullet it touches and deals 3 dmg once per roll to boss/drone within 24 px.
    const px = Math.floor(p.x / AIR_SUB);
    const py = Math.floor(p.y / AIR_SUB);
    const r2 = SOLATRI_TUNING.electricDashRadius * SOLATRI_TUNING.electricDashRadius;
    b.bullets = b.bullets.filter(u => iDistSq(Math.floor(u.x / AIR_SUB) - px, Math.floor(u.y / AIR_SUB) - py) > r2);
    if (!p.dodgeHitBoss) {
      const bx = Math.floor(b.x / AIR_SUB);
      const by = Math.floor(b.y / AIR_SUB);
      if (iDistSq(bx - px, by - py) <= (SOLATRI_TUNING.electricDashRadius + 28) * (SOLATRI_TUNING.electricDashRadius + 28)) {
        p.dodgeHitBoss = true;
        damageSolatri(air, s, SOLATRI_TUNING.electricDashDamage);
      }
      for (const d of b.drones) {
        if (d.hp > 0 && iDistSq(Math.floor(d.x / AIR_SUB) - px, Math.floor(d.y / AIR_SUB) - py) <= r2) {
          p.dodgeHitBoss = true;
          d.hp = Math.max(0, d.hp - SOLATRI_TUNING.electricDashDamage);
          if (d.hp === 0) { d.life = 0; onEnemyDestroyed(air, s); }
        }
      }
    }
  }

  // 3. Boss AI
  stepBossBehavior(air, s);

  // 4. Update player bullets
  const bossBox = bossAirBox(b);
  const nextPlayerBullets: AirPlayerBullet[] = [];
  for (const pb of air.playerBullets) {
    pb.x += pb.vx;
    pb.life--;
    if (pb.life <= 0 || pb.x > (SOLATRI_TUNING.width + 16) * AIR_SUB) continue;
    const bx = Math.floor(pb.x / AIR_SUB);
    const by = Math.floor(pb.y / AIR_SUB);
    let hit = false;
    // Hit shootable enemy bullets
    for (let i = b.bullets.length - 1; i >= 0; i--) {
      const eb = b.bullets[i]!;
      if (!eb.shootable) continue;
      const rr = pb.r + eb.r;
      if (iDistSq(bx - Math.floor(eb.x / AIR_SUB), by - Math.floor(eb.y / AIR_SUB)) <= rr * rr) {
        eb.hp--;
        hit = true;
        if (eb.hp <= 0) {
          b.bullets.splice(i, 1);
          air.events |= EV_AIR_BLAST_SM;
          onEnemyDestroyed(air, s);
        }
        break;
      }
    }
    if (hit) continue;
    // Hit drones
    for (const d of b.drones) {
      if (d.hp <= 0) continue;
      if (iDistSq(bx - Math.floor(d.x / AIR_SUB), by - Math.floor(d.y / AIR_SUB)) <= (pb.r + 10) * (pb.r + 10)) {
        d.hp--;
        d.hitFlash = 3;
        hit = true;
        if (d.hp <= 0) { d.life = 0; air.events |= EV_AIR_BLAST_MD; onEnemyDestroyed(air, s); }
        break;
      }
    }
    if (hit) continue;
    // Hit mines
    for (let i = 0; i < b.mines.length; i++) {
      const m = b.mines[i]!;
      if (m.hp <= 0) continue;
      if (iDistSq(bx - Math.floor(m.x / AIR_SUB), by - Math.floor(m.y / AIR_SUB)) <= (pb.r + 9) * (pb.r + 9)) {
        m.hp--;
        hit = true;
        if (m.hp <= 0) explodeMine(air, s, i);
        break;
      }
    }
    if (hit) continue;
    // Hit boss
    if (b.phase !== "entrance" && b.phase !== "t12" && b.phase !== "t23" && b.phase !== "defeated") {
      if (circleHitsBox(bx, by, pb.r, bossBox)) {
        damageSolatri(air, s, SOLATRI_TUNING.gunDamage);
        continue;
      }
    }
    nextPlayerBullets.push(pb);
  }
  air.playerBullets = nextPlayerBullets;

  // 5. Update player rockets
  const nextRockets: AirRocket[] = [];
  for (const r of air.rockets) {
    r.vx = Math.min(SOLATRI_TUNING.rocketSpeedMax, r.vx + SOLATRI_TUNING.rocketAccel);
    r.x += r.vx;
    r.life--;
    const rx = Math.floor(r.x / AIR_SUB);
    const ry = Math.floor(r.y / AIR_SUB);
    let exploded = false;
    if (b.megaRocket && b.megaRocket.active) {
      if (iDistSq(rx - Math.floor(b.megaRocket.x / AIR_SUB), ry - Math.floor(b.megaRocket.y / AIR_SUB)) <= 24 * 24) {
        detonateRocket(air, s, rx, ry, r.blastR, false);
        exploded = true;
      }
    }
    if (!exploded && b.phase !== "entrance" && b.phase !== "t12" && b.phase !== "t23" && b.phase !== "defeated") {
      if (circleHitsBox(rx, ry, 7, bossBox)) {
        detonateRocket(air, s, rx, ry, r.blastR, true);
        exploded = true;
      }
    }
    if (!exploded && r.life > 0 && r.x < (SOLATRI_TUNING.width + 24) * AIR_SUB) {
      nextRockets.push(r);
    }
  }
  air.rockets = nextRockets;

  // 6. Update enemy entities & player collisions
  const pBox = planeHitbox(p);

  // Boss body contact
  if (b.phase !== "entrance" && b.phase !== "defeated" && boxOverlaps(pBox, bossBox)) {
    hurtPlane(air, s);
  }

  // Enemy bullets (including homing missiles & pod rockets)
  const nextBullets: AirEnemyBullet[] = [];
  for (const eb of b.bullets) {
    if (eb.homing > 0) {
      eb.homing--;
      const desired = iAtan2(p.y - eb.y, p.x - eb.x);
      eb.angle = angleStep(eb.angle, desired, 1); // <= 2 deg/f (1/256 = 1.4 deg/f)
      eb.vx = Math.trunc((iCos(eb.angle) * 460) / 256);
      eb.vy = Math.trunc((iSin(eb.angle) * 460) / 256);
    }
    eb.x += eb.vx;
    eb.y += eb.vy;
    eb.life--;
    const ex = Math.floor(eb.x / AIR_SUB);
    const ey = Math.floor(eb.y / AIR_SUB);
    if (eb.kind === "pod" && (eb.life <= 0 || iDistSq(ex - Math.floor(eb.targetX / AIR_SUB), ey - Math.floor(eb.targetY / AIR_SUB)) <= 12 * 12)) {
      b.hazards.push({ x: eb.x, y: eb.y, r: 14, life: 20 });
      air.events |= EV_AIR_BLAST_SM;
      for (let k = 0; k < 6; k++) {
        const ang = Math.trunc((k * 256) / 6);
        spawnEnemyBullet(air, {
          x: eb.x, y: eb.y,
          vx: Math.trunc((iCos(ang) * 410) / 256), // 1.6 px/f
          vy: Math.trunc((iSin(ang) * 410) / 256),
          r: 3, shootable: false, hp: 1, life: 160, homing: 0, angle: ang, kind: "shrapnel", targetX: 0, targetY: 0,
        });
      }
      continue;
    }
    if (eb.life <= 0 || ex < -24 || ex > SOLATRI_TUNING.width + 24 || ey < -24 || ey > SOLATRI_TUNING.height + 24) continue;
    if (circleHitsBox(ex, ey, eb.r, pBox)) {
      hurtPlane(air, s);
      continue;
    }
    nextBullets.push(eb);
  }
  b.bullets = nextBullets;

  // Drones
  b.drones = b.drones.filter(d => {
    if (d.hp <= 0 || d.life <= 0) return false;
    d.life--;
    if (d.hitFlash > 0) d.hitFlash--;
    const targetX = 310 * AIR_SUB;
    if (d.life > 40) d.x += Math.trunc((targetX - d.x) / 14);
    else d.x += 512;
    d.y = d.baseY + Math.trunc((iSin((d.life * 3 + d.phaseOffset) % 256) * 24 * AIR_SUB) / 256);
    d.fireTimer--;
    if (d.fireTimer <= 0 && d.life > 40) {
      d.fireTimer = 90;
      const ang = iAtan2(p.y - d.y, p.x - d.x);
      spawnEnemyBullet(air, {
        x: d.x - 10 * AIR_SUB, y: d.y,
        vx: Math.trunc((iCos(ang) * 486) / 256),
        vy: Math.trunc((iSin(ang) * 486) / 256),
        r: 3, shootable: false, hp: 1, life: 220, homing: 0, angle: ang, kind: "slug", targetX: 0, targetY: 0,
      });
    }
    if (circleHitsBox(Math.floor(d.x / AIR_SUB), Math.floor(d.y / AIR_SUB), 9, pBox)) hurtPlane(air, s);
    return true;
  });

  // Bombs (B1 Carpet Bomb)
  b.bombs = b.bombs.filter(m => {
    m.y += m.vy;
    m.fuse--;
    if (m.fuse <= 0 || m.y >= m.burstY) {
      air.events |= EV_AIR_BLAST_SM;
      for (let k = 0; k < 8; k++) {
        const ang = Math.trunc((k * 256) / 8);
        spawnEnemyBullet(air, {
          x: m.x, y: m.y,
          vx: Math.trunc((iCos(ang) * 410) / 256),
          vy: Math.trunc((iSin(ang) * 410) / 256),
          r: 3, shootable: false, hp: 1, life: 180, homing: 0, angle: ang, kind: "shrapnel", targetX: 0, targetY: 0,
        });
      }
      return false;
    }
    if (circleHitsBox(Math.floor(m.x / AIR_SUB), Math.floor(m.y / AIR_SUB), 6, pBox)) {
      hurtPlane(air, s);
      return false;
    }
    return true;
  });

  // Mines (B3 Mine Field)
  b.mines = b.mines.filter(m => {
    if (m.hp <= 0 || m.life <= 0) return false;
    m.x += m.vx;
    m.life--;
    if (m.x < -20 * AIR_SUB) return false;
    if (circleHitsBox(Math.floor(m.x / AIR_SUB), Math.floor(m.y / AIR_SUB), 8, pBox)) {
      hurtPlane(air, s);
      return false;
    }
    return true;
  });

  // Lasers (C1 / C4)
  b.lasers = b.lasers.filter(l => {
    if (l.warnTimer > 0) {
      l.warnTimer--;
      if (l.warnTimer === 0) air.events |= EV_AIR_LASER;
      return true;
    }
    if (l.activeTimer > 0) {
      l.activeTimer--;
      const beamBox = { x: 0, y: l.y - 6, w: Math.floor(b.x / AIR_SUB), h: 12 };
      if (boxOverlaps(pBox, beamBox)) hurtPlane(air, s);
      return l.activeTimer > 0;
    }
    return false;
  });

  // Mega-Rocket (C2)
  if (b.megaRocket && b.megaRocket.active) {
    const mr = b.megaRocket;
    mr.life--;
    // Gently homing <= 1 deg/f: adjust 1/256 every 2 frames (~0.7 deg/f).
    if (s.frame % 2 === 0) {
      const desired = iAtan2(p.y - mr.y, p.x - mr.x);
      mr.angle = angleStep(mr.angle, desired, 1);
    }
    mr.x += Math.trunc((iCos(mr.angle) * 282) / 256); // 1.1 px/f
    mr.y += Math.trunc((iSin(mr.angle) * 282) / 256);
    const mx = Math.floor(mr.x / AIR_SUB);
    const my = Math.floor(mr.y / AIR_SUB);
    if (circleHitsBox(mx, my, 16, pBox)) {
      hurtPlane(air, s);
      b.megaRocket = null;
      air.events |= EV_AIR_BLAST_LG;
    } else if (mr.life <= 0 || mx < -32) {
      b.megaRocket = null;
    }
  }

  // Explosion hazards
  b.hazards = b.hazards.filter(h => {
    h.life--;
    if (circleHitsBox(Math.floor(h.x / AIR_SUB), Math.floor(h.y / AIR_SUB), h.r, pBox)) {
      hurtPlane(air, s);
    }
    return h.life > 0;
  });

  return s;
}

export function hashAir(air: AirState): string {
  const p = air.plane;
  const pb = air.playerBullets.map(u => `${u.x}:${u.y}:${u.vx}:${u.r}:${u.life}`).join(";");
  const rk = air.rockets.map(r => `${r.x}:${r.y}:${r.vx}:${r.life}:${r.blastR}`).join(";");
  return [
    p.x, p.y, p.vx, p.vy, p.hearts, p.gunCooldown, p.barrel, p.charge, p.rocketCooldown,
    p.dodgeTimer, p.dodgeCooldown, p.dodgeDirX, p.dodgeDirY, p.dodgeHitBoss ? 1 : 0,
    p.focus ? 1 : 0, p.killStacks, p.secondWindReady ? 1 : 0,
    pb, rk, air.shockwaveTimer,
    hashAirBoss(air.boss),
  ].join(",");
}