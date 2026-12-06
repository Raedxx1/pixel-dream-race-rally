// Levels are built from feasible segments so every gap, wall and spring stays within movement limits.
// Tiles: '.' empty, '#' solid, '^' spike, 'S' spring, 'C' checkpoint, 'G' goal.
import type { StageMechanics } from "./stageMechanics";
import type { BossArena } from "./boss";
export const TILE = 16;

export type ThemeId = "desert" | "arcade" | "forest" | "factory" | "sky";

export interface Sign {
  tx: number;
  ty: number;
  text: string;
}

export type EnemyKind = "flyer" | "thrower" | "brute";

export interface EnemySpawn {
  kind: EnemyKind;
  /** tile the enemy stands on top of (flyers hover around it) */
  tx: number;
  ty: number;
  arenaId?: number;
}

export interface Level {
  id: string;
  name: string;
  theme: ThemeId;
  width: number;
  height: number;
  tiles: string[];
  startX: number;
  startY: number;
  signs: Sign[];
  enemies: EnemySpawn[];
  mechanics?: StageMechanics;
  difficulty?: number;
  difficultyName?: string;
  playStyle?: string;
  boss?: BossArena;
}

const MAXW = 1024;

class Builder {
  H: number;
  g: string[][];
  x = 1;
  gy: number;
  signs: Sign[] = [];
  enemies: EnemySpawn[] = [];
  mechanics: StageMechanics = { lasers: [], saws: [], switches: [], gates: [] };
  boss: BossArena | undefined;
  constructor(H = 18, gy = 15) {
    this.H = H;
    this.gy = gy;
    this.g = Array.from({ length: H }, () => Array.from({ length: MAXW }, () => "."));
    this.col(0, 0, "#");
  }
  set(x: number, y: number, c: string) {
    if (x >= MAXW) throw new Error("Level exceeds builder capacity");
    const row = this.g[y];
    if (row && x >= 0 && x < MAXW) row[x] = c;
  }
  col(x: number, from: number, c: string) {
    for (let y = Math.max(0, from); y < this.H; y++) this.set(x, y, c);
  }
  ground(n: number) {
    for (let i = 0; i < n; i++) this.col(this.x++, this.gy, "#");
    return this;
  }
  /** Normal-jump pit, n ≤ 4. */
  gap(n: number) {
    if (n < 1 || n > 4) throw new Error("Gap exceeds movement limits");
    for (let i = 0; i < n; i++) this.set(this.x++, this.H - 1, "^");
    return this;
  }
  /** Jump + dash pit, n ≤ 7. */
  dashGap(n: number) {
    if (n < 1 || n > 7) throw new Error("Dash gap exceeds movement limits");
    for (let i = 0; i < n; i++) this.set(this.x++, this.H - 1, "^");
    return this;
  }
  step(dh: number) {
    if (dh > 2) throw new Error("Step exceeds jump limits");
    this.gy -= dh; // ≤ 2 for a plain jump
    return this;
  }
  bombWall(h: number) {
    if (h > 4) throw new Error("Double-jump wall exceeds movement limits");
    this.gy -= h; // ≤ 4 needs jump + double jump
    return this;
  }
  down(h: number) {
    this.gy += h;
    return this;
  }
  spikes(n: number) {
    for (let i = 0; i < n; i++) {
      this.col(this.x, this.gy, "#");
      this.set(this.x++, this.gy - 1, "^");
    }
    return this;
  }
  chimney(h: number) {
    this.col(this.x, this.gy, "#");
    for (let r = this.gy - h; r <= this.gy - 3; r++) this.set(this.x, r, "#");
    this.x++;
    this.ground(3);
    this.gy -= h;
    return this;
  }
  tunnel(n: number) {
    for (let i = 0; i < n; i++) {
      this.col(this.x, this.gy, "#");
      for (let r = 0; r <= this.gy - 2; r++) this.set(this.x, r, "#");
      this.x++;
    }
    return this;
  }
  spring(h: number) {
    if (h > 9) throw new Error("Spring exceeds movement limits");
    this.col(this.x, this.gy, "#");
    this.set(this.x++, this.gy - 1, "S");
    this.ground(2);
    this.gy -= h; // ≤ 9
    return this;
  }
  checkpoint() {
    this.set(this.x, this.gy - 1, "C");
    return this;
  }
  sign(text: string, dy = -4) {
    this.signs.push({ tx: this.x, ty: this.gy + dy, text });
    return this;
  }
  /** Enemy on the next ground column (place on flat stretches of ≥4 tiles). Flyers hover 4 tiles up. */
  enemy(kind: EnemyKind) {
    this.enemies.push({ kind, tx: this.x + 1, ty: kind === "flyer" ? this.gy - 4 : this.gy - 1 });
    return this;
  }
  goal() {
    this.ground(2);
    this.set(this.x, this.gy - 1, "G");
    this.ground(5);
    return this;
  }
  bossArena() {
    this.checkpoint().ground(4);
    const start = this.x;
    this.ground(28);
    this.boss = { left: start * TILE, right: (start + 28) * TILE, floor: this.gy * TILE };
    return this;
  }
  /** Low entry into a three-tile shaft: repeated wall jumps reach the high switch. */
  relay(tier: number) {
    const start = this.x;
    const id = this.mechanics.switches.length;
    this.ground(30);
    for (let y = 0; y <= this.gy - 3; y++) this.set(start + 4, y, "#");
    this.col(start + 8, this.gy - 11, "#");
    for (let x = start + 9; x < start + 13; x++) this.set(x, this.gy - 11, "#");
    const button = { id, x: (start + 10) * TILE + 8, y: (this.gy - 11) * TILE - 8 };
    this.mechanics.switches.push(button);
    this.mechanics.gates.push({ x: (start + 25) * TILE, y: 0, w: TILE, h: this.gy * TILE, requires: 1 << id });
    if (tier >= 2) {
      this.mechanics.lasers.push({ x: (start + 14) * TILE + 6, y: (this.gy - 9) * TILE, w: 4, h: 8 * TILE, period: 168 - tier * 6, on: 60 + tier * 6, warning: 18, offset: 48 });
    }
    if (tier >= 3) {
      this.mechanics.saws.push({ x: (start + 19) * TILE, y: (this.gy - 3) * TILE, endX: (start + 23) * TILE, endY: (this.gy - 3) * TILE, radius: 7, period: 180 - tier * 12, offset: 30 });
    }
    this.checkpoint().ground(3);
    return this;
  }
  /** No floor shortcut: small landings above a continuous spike bed. */
  parkour(tier: number, platforms = 4 + tier) {
    this.checkpoint().ground(4);
    const start = this.x;
    const count = platforms;
    const length = count * 6;
    for (let x = start; x < start + length; x++) this.set(x, this.H - 1, "^");
    for (let i = 0; i < count; i++) {
      const tx = start + 2 + i * 6;
      const rise = tier === 0 ? (i % 2 === 0 ? 1 : 2) : tier === 4 ? (i % 2 === 0 ? 2 : 3) : tier === 1 ? 2 : (i % 2 === 0 ? 2 : 4);
      const ty = this.gy - rise;
      for (let dx = 0; dx < (tier <= 1 ? 3 : 2); dx++) this.set(tx + dx, ty, "#");
      if ((tier === 2 || tier === 3) && i % 3 === 1) {
        this.mechanics.lasers.push({ x: (tx + 3) * TILE + 6, y: 0, w: 4, h: (this.H - 1) * TILE, period: 180 - tier * 6, on: 70 + tier * 7, warning: 18, offset: i * 31 });
      }
    }
    if (tier === 3) this.mechanics.saws.push({ x: (start + 8) * TILE, y: (this.gy - 1) * TILE, endX: (start + length - 4) * TILE, endY: (this.gy - 1) * TILE, radius: 7, period: 240 - tier * 12, offset: 55 });
    this.x += length;
    this.ground(5).checkpoint().ground(3);
    return this;
  }
  encounter(kind: EnemyKind = "brute") {
    this.ground(4).enemy(kind).ground(8);
    return this;
  }
  arena() {
    this.checkpoint().ground(5);
    const start = this.x;
    const arenaId = this.mechanics.gates.filter(gate => gate.arenaId !== undefined).length;
    this.ground(22);
    this.enemies.push({ kind: "brute", tx: start + 4, ty: this.gy - 1, arenaId });
    this.enemies.push({ kind: "brute", tx: start + 13, ty: this.gy - 1, arenaId });
    this.mechanics.gates.push({ x: (start + 20) * TILE, y: 0, w: TILE, h: this.gy * TILE, requires: 0, arenaId });
    this.checkpoint().ground(4);
    return this;
  }
  zipline(length = 22) {
    this.checkpoint().ground(4);
    const start = this.x;
    this.ground(3);
    for (let x = this.x; x < start + length; x++) this.set(x, this.H - 1, "^");
    this.x = start + length;
    this.ground(6).checkpoint().ground(3);
    const lines = this.mechanics.ziplines ?? (this.mechanics.ziplines = []);
    lines.push({ x: (start + 1) * TILE, y: (this.gy - 3) * TILE, endX: (start + length + 2) * TILE, endY: (this.gy - 2) * TILE, speed: 1536 });
    return this;
  }
  /** Safe pockets separate each full-height, fixed-cycle beam. */
  laserHall(tier: number, count = 2) {
    const start = this.x;
    this.ground(6 + count * 5);
    for (let i = 0; i < count; i++) {
      this.mechanics.lasers.push({ x: (start + 4 + i * 5) * TILE + 6, y: 0, w: 4, h: this.gy * TILE, period: 174 - tier * 6, on: 72 + tier * 6, warning: 18, offset: i * 37 + 25 });
    }
    return this;
  }
  sawHall(tier: number) {
    const start = this.x;
    this.ground(16);
    this.mechanics.saws.push({ x: (start + 4) * TILE, y: this.gy * TILE - 12, endX: (start + 12) * TILE, endY: this.gy * TILE - 12, radius: 8, period: 192 - tier * 12, offset: 0 });
    if (tier >= 4) this.mechanics.saws.push({ x: (start + 8) * TILE, y: this.gy * TILE - 80, endX: (start + 8) * TILE, endY: this.gy * TILE - 20, radius: 7, period: 144, offset: 40 });
    return this;
  }
  build(id: string, name: string, theme: ThemeId): Level {
    this.col(this.x, 0, "#");
    const width = this.x + 1;
    return {
      id,
      name,
      theme,
      width,
      height: this.H,
      tiles: this.g.map((r) => r.slice(0, width).join("")),
      startX: 2,
      startY: 14,
      signs: this.signs,
      enemies: this.enemies,
      mechanics: this.mechanics,
      ...(this.boss ? { boss: this.boss } : {}),
    };
  }
}

function testRoom(): Level {
  const b = new Builder();
  b.sign("يلا نولّعها! ← → للحركة").ground(8).sign("Space للقفز").ground(4).gap(3).ground(5).step(2).ground(4);
  b.checkpoint().ground(2).sign("اقفز بين الجدارين", -8).ground(1).chimney(6).ground(3).sign("اقفز ثم Shift للاندفاع");
  b.ground(3).dashGap(6).ground(4).down(6).checkpoint().ground(2).sign("اقفز مرتين للتفجير", -6).ground(2).bombWall(4);
  b.ground(2).sign("↓ وأنت تجري للانزلاق", -3).ground(2).tunnel(4).ground(2).down(3).ground(2).sign("النابض يطيّرك!").spring(6);
  b.ground(3).sign("E ضرب وشحن · Q بعيدة").ground(2).enemy("brute").ground(6).enemy("thrower").ground(6).enemy("flyer").ground(6).goal();
  return b.build("test", "غرفة التجربة", "desert");
}

function challengeWorld(tier: number, name: string, theme: ThemeId): Level {
  const b = new Builder();
  b.ground(9);
  if (tier === 1) {
    b.encounter().step(2).ground(4).gap(3).ground(4).down(2).ground(3);
    b.relay(1).encounter("flyer").parkour(0, 5).encounter().encounter("flyer").ground(3);
  } else if (tier === 2) {
    b.encounter("flyer").laserHall(2, 2).ground(3).relay(2);
    b.arena().ground(3).dashGap(6).ground(5).encounter().parkour(1, 5).ground(3);
  } else if (tier === 3) {
    b.encounter().zipline(20).encounter("flyer").relay(1);
    b.parkour(2, 6).sawHall(2).encounter().encounter("flyer").ground(3);
  } else if (tier === 4) {
    b.encounter().tunnel(5).ground(4).sawHall(4).relay(2);
    b.arena().laserHall(2, 1).ground(4).encounter("flyer").parkour(2, 6).ground(4).spikes(2).ground(4).tunnel(5).ground(3);
  } else {
    // A flowing finale: no laser hall or arena that forces the runner to wait.
    b.encounter("flyer").relay(1).zipline(24).encounter();
    b.parkour(4, 7).zipline(28).encounter("flyer").encounter().ground(3).dashGap(6).ground(5);
  }
  b.ground(7);
  b.goal();
  const level = b.build(`w${tier}`, name, theme);
  level.difficulty = tier;
  level.difficultyName = ["صعب", "شديد", "خبير", "وحشي", "كابوس"][tier - 1] ?? "صعب";
  level.playStyle = ["أطلال وقفز جدران", "نيون وقتال", "غابة وحبال", "مصنع وزحلقة", "انسياب واندفاع"][tier - 1] ?? "باركور";
  return level;
}

export const TEST_ROOM: Level = testRoom();
export const WORLDS: Level[] = [
  challengeWorld(1, "صحراء النيون", "desert"),
  challengeWorld(2, "مدينة الأركيد", "arcade"),
  challengeWorld(3, "غابة الفيوز", "forest"),
  challengeWorld(4, "مصنع المفاعل", "factory"),
  challengeWorld(5, "جزر السماء", "sky"),
];

// The boss is a separate timed encounter between the second and third worlds.
export const KHASHMRITA_TRIAL: Level = {
  id: "khashmrita", name: "خشمريتا — البوس الأول", theme: "desert", width: 34, height: 18,
  tiles: Array.from({ length: 18 }, (_, y) => {
    if (y >= 15) return "#".repeat(34);
    const row = Array<string>(34).fill("."); row[0] = "#"; row[33] = "#";
    if (y === 14) { row[3] = "C"; row[31] = "G"; } return row.join("");
  }),
  startX: 3, startY: 14, signs: [], enemies: [], boss: { left: 16, right: 464, floor: 240 },
};

export const CAMPAIGN_LEVELS: Level[] = [
  ...WORLDS.slice(0, 2), KHASHMRITA_TRIAL, ...WORLDS.slice(2),
];
export const PRACTICE_LEVELS: Level[] = [TEST_ROOM, ...CAMPAIGN_LEVELS];

export function tileAt(level: Level, tx: number, ty: number): string {
  if (tx < 0 || tx >= level.width) return "#";
  if (ty < 0) return ".";
  if (ty >= level.height) return ".";
  return level.tiles[ty]?.[tx] ?? ".";
}
