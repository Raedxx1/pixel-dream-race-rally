// Replay-safe boss rules. Only integer positions, fixed-step clocks and authored attacks.
import type { Box, Player } from "./sim";

const SUB = 256;
export const BOSS_RULES = { health: 12, playerHealth: 3, invulnerability: 72, windup: 42, recovery: 66, rushSpeed: 1792 } as const;
export const EV_BOSS_HIT = 32768;
export const EV_BOSS_HURT = 65536;
export const EV_BOSS_DEFEAT = 131072;
export interface BossArena { left: number; right: number; floor: number }
export type BossPhase = "dormant" | "windup" | "rush" | "leap" | "slam" | "sneeze" | "recover" | "defeated";
export interface BossProjectile { x: number; y: number; vx: number; vy: number; life: number; kind: "wave" | "spark" }
export interface BossState {
  phase: BossPhase; x: number; y: number; facing: number; timer: number;
  hp: number; playerHp: number; invuln: number; hitFlash: number; cycle: number;
  attack: number; targetX: number; projectiles: BossProjectile[];
}
export function createBoss(arena: BossArena): BossState {
  return { phase: "dormant", x: (arena.right - 92) * SUB, y: (arena.floor - 64) * SUB,
    facing: -1, timer: 0, hp: 12, playerHp: 3, invuln: 0, hitFlash: 0, cycle: 0,
    attack: 0, targetX: 0, projectiles: [] };
}
export function bossBody(b: BossState): Box { return { x: Math.floor(b.x / SUB) - 16, y: Math.floor(b.y / SUB), w: 32, h: 64 }; }
export function bossNose(b: BossState, warning = false): Box | null {
  if (b.phase !== "rush" && !(warning && b.phase === "windup" && b.attack === 0)) return null;
  const x = Math.floor(b.x / SUB);
  return { x: b.facing > 0 ? x + 7 : x - 56, y: Math.floor(b.y / SUB) + 40, w: 49, h: 18 };
}
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export function damageBoss(b: BossState, damage: number, stagger = false): number {
  if (b.phase === "defeated" || b.phase === "dormant" || (b.hitFlash > 0 && !stagger)) return 0;
  b.hp = Math.max(0, b.hp - damage); b.hitFlash = 18;
  if (b.hp === 0) { b.phase = "defeated"; b.timer = 0; b.projectiles = []; return EV_BOSS_HIT | EV_BOSS_DEFEAT; }
  if (stagger) { b.phase = "recover"; b.timer = 90; }
  return EV_BOSS_HIT;
}
export function updateBoss(arena: BossArena, b: BossState, p: Player, hits: (box: Box) => boolean, absorbHit: (boss: BossState) => boolean = () => false): { events: number; lethal: boolean } {
  let events = 0;
  if (b.phase === "defeated") return { events, lethal: false };
  if (b.phase === "dormant") {
    if (p.x < (arena.left + 30) * SUB) return { events, lethal: false };
    b.phase = "recover"; b.timer = 30;
  }
  if (b.invuln > 0) b.invuln--;
  if (b.hitFlash > 0) b.hitFlash--;
  // Every slash connects once, including during the readable recovery windows.
  if (p.attackTimer >= 3 && p.attackTimer <= 8 && b.hitFlash === 0 && hits(bossBody(b))) {
    b.hp--; b.hitFlash = 18; events |= EV_BOSS_HIT;
    if (p.attackDirY > 0 && p.y + 18 * SUB <= b.y + 24 * SUB) p.vy = -900;
    if (b.hp === 0) { b.phase = "defeated"; b.timer = 0; b.projectiles = []; return { events: events | EV_BOSS_DEFEAT, lethal: false }; }
  }
  b.timer--;
  if (b.phase === "recover" && b.timer <= 0) {
    b.attack = b.cycle % 3; b.cycle++; b.phase = "windup";
    b.timer = b.hp <= 6 ? 32 : BOSS_RULES.windup;
    b.facing = p.x < b.x ? -1 : 1;
    b.targetX = Math.max((arena.left + 40) * SUB, Math.min((arena.right - 40) * SUB, p.x));
  } else if (b.phase === "windup" && b.timer <= 0) {
    b.phase = b.attack === 0 ? "rush" : b.attack === 1 ? "leap" : "sneeze";
    b.timer = b.attack === 0 ? 45 : b.attack === 1 ? 54 : 36;
  }
  const oldX = b.x;
  if (b.phase === "rush") {
    b.x += b.facing * BOSS_RULES.rushSpeed;
    if (b.x <= (arena.left + 55) * SUB || b.x >= (arena.right - 55) * SUB || b.timer <= 0) {
      b.x = Math.max((arena.left + 55) * SUB, Math.min((arena.right - 55) * SUB, b.x));
      b.phase = "recover"; b.timer = BOSS_RULES.recovery;
    }
  } else if (b.phase === "leap") {
    const age = 54 - b.timer;
    b.x += Math.trunc((b.targetX - b.x) / Math.max(1, b.timer + 1));
    b.y = (arena.floor - 64) * SUB - Math.trunc(age * (54 - age) * 100 * SUB / 729);
    if (b.timer <= 0) {
      b.y = (arena.floor - 64) * SUB; b.phase = "slam"; b.timer = 12;
      for (const facing of [-1, 1]) b.projectiles.push({ x: b.x, y: (arena.floor - 6) * SUB, vx: facing * 1100, vy: 0, life: 100, kind: "wave" });
    }
  } else if (b.phase === "sneeze") {
    if (b.timer === 35 || b.hp <= 6 && b.timer === 17) {
      for (const vy of [-420, -120, 180]) b.projectiles.push({ x: b.x + b.facing * 44 * SUB, y: b.y + 26 * SUB, vx: b.facing * 850, vy, life: 115, kind: "spark" });
    }
    if (b.timer <= 0) { b.phase = "recover"; b.timer = BOSS_RULES.recovery; }
  } else if (b.phase === "slam" && b.timer <= 0) { b.phase = "recover"; b.timer = BOSS_RULES.recovery; }
  const pb = { x: Math.floor(p.x / SUB), y: Math.floor(p.y / SUB) + (p.crouched ? 8 : 0), w: 10, h: p.crouched ? 10 : 18 };
  const hurt = () => {
    if (b.invuln > 0 || p.dashTimer > 0) return;
    if (absorbHit(b)) { b.invuln = BOSS_RULES.invulnerability; events |= EV_BOSS_HURT; return; }
    b.playerHp--; b.invuln = BOSS_RULES.invulnerability; events |= EV_BOSS_HURT;
    p.vx = (p.x < b.x ? -1 : 1) * 900; p.vy = -700;
  };
  const nose = bossNose(b);
  if (nose) {
    const dx = Math.floor((oldX - b.x) / SUB);
    if (overlaps(pb, { ...nose, x: nose.x + Math.min(0, dx), w: nose.w + Math.abs(dx) })) hurt();
  }
  if (b.phase === "leap" || b.phase === "slam") { if (overlaps(pb, bossBody(b))) hurt(); }
  for (const shot of b.projectiles) {
    const old = shot.x; const oldY = shot.y;
    shot.x += shot.vx; shot.y += shot.vy; shot.life--;
    const radius = shot.kind === "wave" ? 6 : 4;
    const box = { x: Math.floor(shot.x / SUB) - radius, y: Math.floor(shot.y / SUB) - radius, w: radius * 2, h: radius * 2 };
    if (shot.kind === "spark" && p.attackTimer >= 3 && p.attackTimer <= 8 && hits(box)) { shot.life = 0; events |= EV_BOSS_HIT; }
    else if (overlaps(pb, { x: Math.floor(Math.min(old, shot.x) / SUB) - radius, y: Math.floor(Math.min(oldY, shot.y) / SUB) - radius, w: Math.ceil(Math.abs(old - shot.x) / SUB) + radius * 2, h: Math.ceil(Math.abs(oldY - shot.y) / SUB) + radius * 2 })) hurt();
    if (shot.x < arena.left * SUB || shot.x > arena.right * SUB || shot.y > arena.floor * SUB) shot.life = 0;
  }
  b.projectiles = b.projectiles.filter(s => s.life > 0);
  p.x = Math.max((arena.left + 6) * SUB, Math.min((arena.right - 16) * SUB, p.x));
  return { events, lethal: b.playerHp <= 0 };
}
export function hashBoss(b: BossState): string {
  return [b.phase, b.x, b.y, b.facing, b.timer, b.hp, b.playerHp, b.invuln, b.hitFlash, b.cycle, b.attack, b.targetX,
    b.projectiles.map(s => `${s.x}:${s.y}:${s.vx}:${s.vy}:${s.life}:${s.kind}`).join(";")].join(":");
}