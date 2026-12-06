// Pure deterministic integer math & attack tables for Solatri (Boss #2, aerial shmup).
export const AIR_SUB = 256;

// 256-entry integer sine table scaled by 256 (angle 0..255 = 0..360 deg).
const SIN_TABLE: number[] = Array.from({ length: 256 }, (_, i) =>
  Math.round(Math.sin((i * Math.PI * 2) / 256) * 256),
);

export function iSin(angle256: number): number {
  return SIN_TABLE[((angle256 % 256) + 256) % 256] ?? 0;
}

export function iCos(angle256: number): number {
  return SIN_TABLE[(((angle256 + 64) % 256) + 256) % 256] ?? 0;
}

/** Integer approximation of atan2 returning 0..255 (256 = full circle). */
export function iAtan2(dy: number, dx: number): number {
  if (dx === 0 && dy === 0) return 0;
  const rad = Math.atan2(dy, dx);
  const scaled = Math.round((rad * 256) / (Math.PI * 2));
  return ((scaled % 256) + 256) % 256;
}

export function iDistSq(dx: number, dy: number): number {
  return dx * dx + dy * dy;
}

export function angleStep(current: number, target: number, maxDelta: number): number {
  let diff = ((target - current + 128) % 256 + 256) % 256 - 128;
  if (diff > maxDelta) diff = maxDelta;
  else if (diff < -maxDelta) diff = -maxDelta;
  return ((current + diff) % 256 + 256) % 256;
}

export const SOLATRI_TUNING = {
  width: 480,
  height: 270,
  margin: 4,
  planeSpeed: 614,         // 2.4 px/f * 256
  planeFocusSpeed: 307,    // 1.2 px/f * 256
  planeAccel: 90,          // ~0.35 px/f^2 * 256
  diagScale: 181,          // 181/256 ~= 1/sqrt(2)
  planeHitW: 7,
  planeHitH: 5,
  gunInterval: 6,
  gunSpeed: 1536,          // 6 px/f * 256
  gunDamage: 1,
  gunThicknessBase: 4,
  chargeFrames: 30,
  rocketCooldown: 180,
  rocketSpeedMin: 768,     // 3 px/f * 256
  rocketSpeedMax: 2304,    // 9 px/f * 256
  rocketAccel: 51,         // 0.2 px/f^2 * 256
  rocketLife: 120,
  rocketDamage: 10,
  rocketBlastBase: 28,
  dodgeSpeed: 922,         // 3.6 px/f * 256
  dodgeBonusFrames: 4,
  dodgeCooldown: 60,
  electricDashRadius: 24,
  electricDashDamage: 3,
  playerHearts: 3,
  invulnFrames: 72,
  secondWindInvuln: 120,
  crashFrames: 30,
  bossHp: 480,
  p2Hp: 320,
  p3Hp: 160,
  rageHp: 72,              // 15% of 480
  bossHitW: 56,
  bossHitH: 36,
  bossAnchorX: 374,        // ~78% of 480
  bossAnchorY: 135,
  bossBobAmp: 40,
  bossBobPeriod: 180,
  entranceFrames: 90,
  transitionFrames: 120,
  overheatFrames: 90,
  finalOverheatFrames: 120,
  maxEnemyBullets: 80,
  minSpawnDistPx: 40,
} as const;

export type AirBossPhase = "entrance" | "p1" | "t12" | "p2" | "t23" | "p3" | "defeated";

export type AirAttackId =
  | "none"
  | "a1_cannon"
  | "a2_pods"
  | "a3_drones"
  | "a4_overheat"
  | "b1_carpet"
  | "b2_homing"
  | "b3_mines"
  | "b4_spiral"
  | "b5_overheat"
  | "c1_laser"
  | "c2_megarocket"
  | "c3_curtain"
  | "c4_rage";

export const P1_CYCLE: readonly AirAttackId[] = ["a1_cannon", "a2_pods", "a3_drones", "a4_overheat"];
export const P2_CYCLE: readonly AirAttackId[] = ["b1_carpet", "b2_homing", "b3_mines", "b4_spiral", "b5_overheat"];
export const P3_CYCLE: readonly AirAttackId[] = ["c1_laser", "c2_megarocket", "c3_curtain", "a4_overheat"];

/** Fixed alternating burst altitudes for Carpet Bomb (always leaves a safe lane). */
export const CARPET_ALTITUDES: readonly number[] = [96, 174, 112, 188, 100, 168];

export interface AirEnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;           // radius in px (>= 3)
  shootable: boolean;  // yellow outline if true, red/orange deadly if false
  hp: number;
  life: number;
  homing: number;      // remaining homing frames (B2 missiles)
  angle: number;       // 0..255 for homing missiles
  kind: "slug" | "shrapnel" | "missile" | "pod";
  targetX: number;
  targetY: number;
}

export interface AirDrone {
  x: number;
  y: number;
  baseY: number;
  hp: number;
  life: number;
  fireTimer: number;
  phaseOffset: number;
  hitFlash: number;
}

export interface AirBomb {
  x: number;
  y: number;
  vy: number;
  fuse: number;
  burstY: number;
}

export interface AirMine {
  x: number;
  y: number;
  vx: number;
  hp: number;
  life: number;
}

export interface AirLaser {
  y: number;
  warnTimer: number;   // > 0 means warning line
  activeTimer: number; // > 0 means beam active (12 px tall)
}

export interface AirMegaRocket {
  x: number;
  y: number;
  angle: number;
  life: number;
  active: boolean;
}

export interface AirHazard {
  x: number;
  y: number;
  r: number;
  life: number;
}

export interface AirBossState {
  phase: AirBossPhase;
  checkpointPhase: "p1" | "p2" | "p3";
  hp: number;
  x: number;
  y: number;
  baseY: number;
  bobTick: number;
  phaseTimer: number;
  attackIndex: number;
  attack: AirAttackId;
  attackTimer: number;
  hitFlash: number;
  overheat: boolean;
  lockX: number;
  lockY: number;
  lockTimer: number;
  spiralAngle: number;
  sweepDir: number;
  tauntTimer: number;
  tauntId: number;
  bullets: AirEnemyBullet[];
  drones: AirDrone[];
  bombs: AirBomb[];
  mines: AirMine[];
  lasers: AirLaser[];
  megaRocket: AirMegaRocket | null;
  hazards: AirHazard[];
}

export function createAirBoss(): AirBossState {
  return {
    phase: "entrance",
    checkpointPhase: "p1",
    hp: SOLATRI_TUNING.bossHp,
    x: (SOLATRI_TUNING.width + 60) * AIR_SUB,
    y: SOLATRI_TUNING.bossAnchorY * AIR_SUB,
    baseY: SOLATRI_TUNING.bossAnchorY * AIR_SUB,
    bobTick: 0,
    phaseTimer: SOLATRI_TUNING.entranceFrames,
    attackIndex: 0,
    attack: "none",
    attackTimer: 0,
    hitFlash: 0,
    overheat: false,
    lockX: 0,
    lockY: 0,
    lockTimer: 0,
    spiralAngle: 0,
    sweepDir: -1,
    tauntTimer: 0,
    tauntId: 0,
    bullets: [],
    drones: [],
    bombs: [],
    mines: [],
    lasers: [],
    megaRocket: null,
    hazards: [],
  };
}

export function phaseEntryHp(phase: "p1" | "p2" | "p3"): number {
  if (phase === "p2") return SOLATRI_TUNING.p2Hp;
  if (phase === "p3") return SOLATRI_TUNING.p3Hp;
  return SOLATRI_TUNING.bossHp;
}

export function bossAirBox(b: AirBossState): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.floor(b.x / AIR_SUB) - Math.floor(SOLATRI_TUNING.bossHitW / 2),
    y: Math.floor(b.y / AIR_SUB) - Math.floor(SOLATRI_TUNING.bossHitH / 2),
    w: SOLATRI_TUNING.bossHitW,
    h: SOLATRI_TUNING.bossHitH,
  };
}

export function hashAirBoss(b: AirBossState): string {
  const bullets = b.bullets
    .map(u => `${u.x}:${u.y}:${u.vx}:${u.vy}:${u.r}:${u.shootable ? 1 : 0}:${u.hp}:${u.life}:${u.homing}:${u.angle}:${u.kind}`)
    .join(";");
  const drones = b.drones
    .map(d => `${d.x}:${d.y}:${d.hp}:${d.life}:${d.fireTimer}`)
    .join(";");
  const bombs = b.bombs.map(m => `${m.x}:${m.y}:${m.fuse}:${m.burstY}`).join(";");
  const mines = b.mines.map(m => `${m.x}:${m.y}:${m.hp}:${m.life}`).join(";");
  const lasers = b.lasers.map(l => `${l.y}:${l.warnTimer}:${l.activeTimer}`).join(";");
  const mega = b.megaRocket ? `${b.megaRocket.x}:${b.megaRocket.y}:${b.megaRocket.angle}:${b.megaRocket.life}` : "";
  const hazards = b.hazards.map(h => `${h.x}:${h.y}:${h.r}:${h.life}`).join(";");
  return [
    b.phase, b.checkpointPhase, b.hp, b.x, b.y, b.baseY, b.bobTick, b.phaseTimer,
    b.attackIndex, b.attack, b.attackTimer, b.hitFlash, b.overheat ? 1 : 0,
    b.lockX, b.lockY, b.lockTimer, b.spiralAngle, b.sweepDir,
    bullets, drones, bombs, mines, lasers, mega, hazards,
  ].join(",");
}