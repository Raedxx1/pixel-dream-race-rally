// Hand-authored levels use guarded pieces so jumps, springs and moving routes stay readable.
// Tiles: '.' empty, '#' solid, '^' spike, 'L' lava, 'S' spring, 'C' checkpoint, 'G' goal.
import type { Platform, PlatformPhase, StageMechanics } from "./stageMechanics";
import type { BossArena } from "./boss";
import type { FinaleArena } from "./dark";
import type { AerialArena } from "./air";
export const TILE = 16;

export type ThemeId = "desert" | "arcade" | "forest" | "factory" | "sky";

export interface Sign { tx: number; ty: number; text: string }
export type EnemyKind = "flyer" | "thrower" | "brute";
export interface EnemySpawn { kind: EnemyKind; tx: number; ty: number; arenaId?: number }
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
  aerial?: AerialArena;
  finale?: FinaleArena;
}

const MAXW = 1024;
const PLAYER_HEADROOM = 18 + 4;

type ArenaLayout = "ring" | "crossfire" | "tiers" | "spikes" | "colosseum";

export class Builder {
  H: number;
  g: string[][];
  x = 1;
  gy: number;
  signs: Sign[] = [];
  enemies: EnemySpawn[] = [];
  mechanics: StageMechanics = { lasers: [], saws: [], switches: [], gates: [], ziplines: [], platforms: [] };
  boss: BossArena | undefined;
  private sea = false;

  constructor(H = 18, gy = 15) {
    this.H = H;
    this.gy = gy;
    this.g = Array.from({ length: H }, () => Array.from({ length: MAXW }, () => "."));
    this.col(0, 0, "#");
  }

  set(x: number, y: number, c: string) {
    if (x >= MAXW) throw new Error("Level exceeds builder capacity");
    if (y < 0 || y >= this.H) throw new Error("Level exceeds vertical capacity");
    const row = this.g[y];
    if (row && x >= 0) row[x] = c;
    return this;
  }

  col(x: number, from: number, c: string) {
    for (let y = Math.max(0, from); y < this.H; y++) this.set(x, y, c);
    return this;
  }

  ground(n: number) {
    for (let i = 0; i < n; i++) this.col(this.x++, this.gy, "#");
    return this;
  }

  island(w: number, rise = 0) {
    if (w < 2) throw new Error("Island is too narrow");
    if (Math.abs(rise) > 9) throw new Error("Island rise exceeds spring limits");
    this.gy -= rise;
    if (this.gy < 3 || this.gy >= this.H - 1) throw new Error("Island leaves vertical capacity");
    for (let i = 0; i < w; i++) this.set(this.x++, this.gy, "#");
    return this;
  }

  gap(n: number) { return this.void(n, "^", 4); }
  dashGap(n: number) { return this.void(n, "^", 7); }
  lavaGap(n: number) { return this.void(n, "L", 4); }
  dashLavaGap(n: number) { return this.void(n, "L", 7); }

  void(n: number, hazard: "^" | "L" = "^", limit = 7) {
    if (n < 1 || n > limit) throw new Error("Void exceeds movement limits");
    for (let i = 0; i < n; i++) this.set(this.x++, this.H - 1, hazard);
    return this;
  }

  lavaSea() { this.sea = true; return this; }

  step(dh: number) {
    if (dh > 2) throw new Error("Step exceeds jump limits");
    this.gy -= dh;
    return this;
  }

  bombWall(h: number) {
    if (h > 4) throw new Error("Double-jump wall exceeds movement limits");
    this.gy -= h;
    return this;
  }

  down(h: number) { this.gy += h; return this; }

  spikes(n: number) {
    for (let i = 0; i < n; i++) {
      this.col(this.x, this.gy, "#");
      this.set(this.x++, this.gy - 1, "^");
    }
    return this;
  }

  chimney(h: number) {
    if (h < 3 || h > 12) throw new Error("Chimney height is unreadable");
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
    this.gy -= h;
    return this;
  }

  springPad(tx = this.x, ty = this.gy) {
    this.set(tx, ty, "#").set(tx, ty - 1, "S");
    return this;
  }

  springChain(n: number, spacing = 4) {
    if (n < 1 || n > 12 || spacing < 3 || spacing > 7) throw new Error("Spring chain exceeds rhythm limits");
    for (let i = 0; i < n; i++) {
      const start = this.x;
      this.island(4).springPad(start + 1);
      if (i < n - 1) this.void(spacing);
    }
    return this;
  }

  checkpoint() {
    const tx = this.g[this.gy]?.[this.x] !== "#" && this.g[this.gy]?.[this.x - 1] === "#" ? this.x - 1 : this.x;
    this.set(tx, this.gy - 1, "C");
    return this;
  }
  sign(text: string, dy = -4) { this.signs.push({ tx: this.x, ty: this.gy + dy, text }); return this; }
  signAt(text: string, tx: number, ty: number) { this.signs.push({ tx, ty, text }); return this; }

  enemy(kind: EnemyKind) {
    this.enemies.push({ kind, tx: this.x + 1, ty: kind === "flyer" ? this.gy - 4 : this.gy - 1 });
    return this;
  }

  enemyAt(kind: EnemyKind, tx: number, ty: number, arenaId?: number) {
    this.enemies.push({ kind, tx, ty, ...(arenaId === undefined ? {} : { arenaId }) });
    return this;
  }

  goal(floating = false) {
    if (floating) {
      this.island(2);
      this.set(this.x, this.gy - 1, "G");
      this.island(5);
    } else {
      this.ground(2);
      this.set(this.x, this.gy - 1, "G");
      this.ground(5);
    }
    return this;
  }

  bossArena() {
    this.checkpoint().ground(4);
    const start = this.x;
    this.ground(28);
    this.boss = { left: start * TILE, right: (start + 28) * TILE, floor: this.gy * TILE };
    return this;
  }

  private addPlatform(platform: Platform) {
    if (platform.w < 3 * TILE || platform.h !== 8) throw new Error("Platform must be three tiles wide and eight pixels high");
    const path = platform.path;
    if (path) {
      const travel = Math.floor((path.period - path.hold * 2) / 2);
      const distance = Math.max(Math.abs(path.endX - platform.x), Math.abs(path.endY - platform.y));
      if (travel < distance || path.hold < 20 || path.hold > 30) throw new Error("Moving platform is too fast or unfair");
      const left = Math.min(platform.x, path.endX);
      const right = Math.max(platform.x, path.endX) + platform.w;
      const top = Math.min(platform.y, path.endY) - PLAYER_HEADROOM;
      const bottom = Math.max(platform.y, path.endY) + platform.h;
      for (let py = top; py < bottom; py += 8) for (let px = left; px < right; px += 8) {
        if (this.g[Math.floor(py / TILE)]?.[Math.floor(px / TILE)] === "#") {
          throw new Error("Moving platform lacks clear headroom");
        }
      }
    }
    this.mechanics.platforms!.push(platform);
    return this;
  }

  platform(tx: number, ty: number, w = 3, phase?: PlatformPhase) {
    this.addPlatform({ x: tx * TILE, y: ty * TILE, w: w * TILE, h: 8, ...(phase ? { phase } : {}) });
    return this;
  }

  movingPlatform(tx: number, ty: number, endTx: number, endTy: number, hold = 24, offset = 0, w = 3) {
    const distance = Math.max(Math.abs(endTx - tx), Math.abs(endTy - ty)) * TILE;
    const period = distance * 2 + hold * 2;
    this.addPlatform({
      x: tx * TILE, y: ty * TILE, w: w * TILE, h: 8,
      path: { endX: endTx * TILE, endY: endTy * TILE, period, hold, offset },
    });
    return this;
  }

  phaseRun(count: number, spacing = 4, wave = 0, period = 120, on = 60) {
    if (count < 1 || count > 16 || spacing < 3 || spacing > 5) throw new Error("Phase run exceeds movement limits");
    if (period % 30 !== 0 || wave % 10 !== 0 || on <= 18 || on >= period) throw new Error("Phase run breaks the groove");
    const start = this.x;
    const length = count * spacing + 2;
    for (let x = start; x < start + length; x++) this.set(x, this.H - 1, "^");
    for (let i = 0; i < count; i++) {
      this.platform(start + 1 + i * spacing, this.gy - 1, 3, { period, on, warning: 18, offset: i * wave });
    }
    this.x += length;
    return this;
  }

  phaseStairs(count: number, waveOffset = 10) {
    if (count < 2 || count > 10 || waveOffset % 10 !== 0) throw new Error("Phase stairs exceed movement limits");
    const start = this.x;
    const base = this.gy;
    const length = count * 3 + 2;
    for (let x = start; x < start + length; x++) this.set(x, this.H - 1, "^");
    for (let i = 0; i < count; i++) {
      this.platform(start + 1 + i * 3, base - 1 - i, 3, { period: 120, on: 90, warning: 18, offset: i * waveOffset });
    }
    this.x += length;
    this.gy = base - count;
    return this;
  }

  liftH(span: number) {
    if (span < 4 || span > 12) throw new Error("Horizontal lift span exceeds route limits");
    const start = this.x;
    this.movingPlatform(start + 1, this.gy - 1, start + 1 + span, this.gy - 1);
    for (let x = start; x < start + span + 5; x++) this.set(x, this.H - 1, "L");
    this.x += span + 5;
    return this;
  }

  liftV(rise: number) {
    if (rise < 3 || rise > 10) throw new Error("Vertical lift rise exceeds route limits");
    const start = this.x;
    this.movingPlatform(start + 1, this.gy - 1, start + 1, this.gy - 1 - rise);
    for (let x = start; x < start + 5; x++) this.set(x, this.H - 1, "L");
    this.x += 5;
    this.gy -= rise;
    return this;
  }

  laser(x: number, y: number, w: number, h: number, offset = 0, style: "beam" | "plume" = "beam") {
    this.mechanics.lasers.push({ x, y, w, h, period: 150, on: 60, warning: 18, offset, style });
    return this;
  }

  zipLine(length = 20, drop = 0) {
    if (length < 8 || length > 30 || Math.abs(drop) > 5) throw new Error("Zipline exceeds route limits");
    const start = this.x;
    this.ground(3);
    for (let x = this.x; x < start + length; x++) this.set(x, this.H - 1, "^");
    this.x = start + length;
    this.ground(5).checkpoint().ground(2);
    this.mechanics.ziplines!.push({
      x: (start + 1) * TILE, y: (this.gy - 4) * TILE,
      // The hanging player is 24px tall from rope to feet; keep the landing wall below them.
      endX: (start + length + 2) * TILE,
      endY: Math.min(this.gy - 4 + drop, this.gy - 2) * TILE,
      speed: 1536,
    });
    return this;
  }

  /** Legacy relay remains available to the test room and custom challenges. */
  relay(tier: number) {
    const start = this.x;
    const id = this.mechanics.switches.length;
    this.ground(30);
    for (let y = 0; y <= this.gy - 3; y++) this.set(start + 4, y, "#");
    this.col(start + 8, this.gy - 11, "#");
    for (let x = start + 9; x < start + 13; x++) this.set(x, this.gy - 11, "#");
    this.mechanics.switches.push({ id, x: (start + 10) * TILE + 8, y: (this.gy - 11) * TILE - 8 });
    this.mechanics.gates.push({ x: (start + 25) * TILE, y: 0, w: TILE, h: this.gy * TILE, requires: 1 << id });
    if (tier >= 2) this.laser((start + 14) * TILE + 6, (this.gy - 9) * TILE, 4        , 8 * TILE, 48);
    this.checkpoint().ground(3);
    return this;
  }

  foundry() {
    const start = this.x;
    const id = this.mechanics.switches.length;
    this.ground(28);
    for (let y = 0; y <= this.gy - 3; y++) this.set(start + 4, y, "#");
    for (let x = start + 8; x < start + 13; x++) this.set(x, this.gy - 7, "#");
    this.movingPlatform(start + 5, this.gy - 1, start + 5, this.gy - 7, 24, 0, 3);
    this.mechanics.switches.push({ id, x: (start + 10) * TILE + 8, y: (this.gy - 7) * TILE - 8 });
    this.mechanics.gates.push({ x: (start + 24) * TILE, y: 0, w: TILE, h: this.gy * TILE, requires: 1 << id });
    this.checkpoint().ground(3);
    return this;
  }

  arena(layout: ArenaLayout) {
    this.checkpoint().ground(5);
    const start = this.x;
    const arenaId = this.mechanics.gates.filter(gate => gate.arenaId !== undefined).length;
    const length = layout === "colosseum" ? 34 : layout === "ring" ? 24 : 30;
    if (layout === "crossfire") {
      this.ground(7).dashGap(6).ground(17);
      for (let x = start + 9; x < start + 12; x++) this.set(x, this.gy - 2, "#");
      this.enemyAt("brute", start + 4, this.gy - 1, arenaId).enemyAt("brute", start + 18, this.gy - 1, arenaId);
      this.enemyAt("flyer", start + 8, this.gy - 4, arenaId).enemyAt("flyer", start + 16, this.gy - 4, arenaId);
    } else if (layout === "tiers") {
      this.ground(length);
      for (const base of [start + 5, start + 18]) for (let x = base; x < base + 7; x++) this.set(x, this.gy - 4, "#");
      this.enemyAt("brute", start + 8, this.gy - 1, arenaId).enemyAt("brute", start + 22, this.gy - 1, arenaId);
      this.enemyAt("flyer", start + 7, this.gy - 8, arenaId).enemyAt("flyer", start + 20, this.gy - 8, arenaId);
    } else if (layout === "spikes") {
      this.ground(4).spikes(22).ground(4);
      const platforms = [start + 5, start + 11, start + 17, start + 23];
      for (const [index, base] of platforms.entries()) {
        const y = this.gy - 2 - (index % 2);
        for (let x = base; x < base + 3; x++) this.set(x, y, "#");
        if (index === 1) this.enemyAt("brute", base, y - 1, arenaId);
        else this.enemyAt("flyer", base, y - 4, arenaId);
      }
    } else {
      this.ground(length);
      if (layout === "ring") {
        this.enemyAt("brute", start + 6, this.gy - 1, arenaId).enemyAt("brute", start + 16, this.gy - 1, arenaId);
      } else {
        for (const tx of [start + 6, start + 16, start + 26]) this.enemyAt("brute", tx, this.gy - 1, arenaId);
        for (const tx of [start + 10, start + 20, start + 29]) this.enemyAt("flyer", tx, this.gy - 4, arenaId);
      }
    }
    this.mechanics.gates.push({ x: (start + length - 2) * TILE, y: 0, w: TILE, h: this.gy * TILE, requires: 0, arenaId });
    this.ground(2).checkpoint().ground(5);
    return this;
  }

  build(id: string, name: string, theme: ThemeId, options: { startY?: number } = {}): Level {
    this.col(this.x, 0, "#");
    const width = this.x + 1;
    if (this.sea) for (let x = 1; x < width - 1; x++) if (this.g[this.H - 1]?.[x] !== "#") this.set(x, this.H - 1, "L");
    return {
      id, name, theme, width, height: this.H,
      tiles: this.g.map(row => row.slice(0, width).join("")),
      startX: 2, startY: options.startY ?? 14,
      signs: this.signs, enemies: this.enemies, mechanics: this.mechanics,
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

function finalizeWorld(level: Level, tier: number): Level {
  level.difficulty = tier;
  level.difficultyName = ["صعب", "شديد", "خبير", "وحشي", "كابوس"][tier - 1] ?? "صعب";
  level.playStyle = ["أطلال النبض", "ساحات القتال", "غابة وحبال", "مفاعل الحمم", "جزر الزنبرك"][tier - 1] ?? "باركور";
  return level;
}

function world1(): Level {
  const b = new Builder();
  b.ground(9).sign("النبض موعد لا استعجال").ground(2).dashGap(5).ground(6);
  b.sign("اركب مع إيقاع الألواح").phaseRun(3, 4, 0, 120, 60).ground(5);
  b.phaseRun(5, 4, 60, 120, 60).ground(8).checkpoint().ground(4);
  b.chimney(6).ground(5).enemy("brute").ground(5).down(4).ground(3);
  b.sign("تابع موجة الصعود").phaseStairs(8).ground(5);
  const dashStart = b.x;
  b.void(6).platform(dashStart + 2, b.gy - 1, 3, { period: 120, on: 30, warning: 18, offset: 0 }).ground(5).checkpoint().ground(4);
  b.sign("اجري مع الموجة الأخيرة").phaseRun(12, 3, 10, 120, 90).ground(4).bombWall(4).ground(6).goal();
  return finalizeWorld(b.build("w1", "صحراء النيون", "desert"), 1);
}

function world2(): Level {
  const b = new Builder();
  b.ground(9).sign("خمس ساحات لا تراجع").ground(2);
  b.arena("ring").ground(4).dashGap(6).ground(5);
  b.arena("crossfire").ground(4).enemy("flyer").ground(12);
  b.arena("tiers").ground(5).enemy("brute").ground(12);
  b.arena("spikes").ground(5);
  b.sign("النهائي ست ضربات").arena("colosseum").ground(3).goal();
  return finalizeWorld(b.build("w2", "مدينة الأركيد", "arcade"), 2);
}

function world3(): Level {
  const b = new Builder();
  b.ground(8).sign("اصعد إلى ظلة الغابة").chimney(7).ground(5);
  b.sign("اقفز لتترك الحبل").zipLine(14, 1);
  const longLine = b.x;
  b.zipLine(28, 3);
  b.enemyAt("flyer", longLine + 14, b.gy - 4).ground(2);
  b.sign("بدّل بين الحبال").zipLine(16, -2).zipLine(18, 2).zipLine(16, -2);
  b.ground(5).checkpoint().ground(4);
  const branch = b.x;
  b.ground(30);
  for (const [index, x] of [branch + 4, branch + 11, branch + 18, branch + 25].entries()) for (let dx = 0; dx < 4; dx++) b.set(x + dx, b.gy - 4 - (index % 2), "#");
  b.enemyAt("flyer", branch + 8, b.gy - 8).enemyAt("flyer", branch + 21, b.gy - 8).ground(4).checkpoint().ground(4).down(6).ground(4);
  b.chimney(8).ground(4).zipLine(14, 0).down(6).ground(4).chimney(8).ground(4);
  b.sign("قناة السماء لا تتوقف").zipLine(16, -2).zipLine(18, 3).zipLine(16, -2).zipLine(18, 3);
  b.enemyAt("flyer", b.x - 20, b.gy - 4).ground(3).goal();
  return finalizeWorld(b.build("w3", "غابة الفيوز", "forest"), 3);
}

function world4(): Level {
  const b = new Builder(22, 18);
  b.lavaSea().ground(10).sign("المنصات تتحرك اركب").ground(2);
  b.liftH(8).ground(9).checkpoint().ground(8);
  b.liftV(8).ground(5).checkpoint().ground(3);
  b.sign("اعبر بين نبضات الليزر");
  for (let i = 0; i < 3; i++) {
    const beamX = (b.x + 4) * TILE + 6;
    b.liftH(6).laser(beamX, 0, 4, (b.gy + 1) * TILE, i * 40).ground(4);
  }
  b.checkpoint().ground(4).down(6).ground(4);
  b.sign("الفوهة تعلن قبل الثوران");
  const shaft = b.x;
  b.laser((shaft + 2) * TILE + 6, (b.gy - 4) * TILE, 4, 5 * TILE, 20, "plume");
  b.chimney(10).ground(5).laser((shaft + 1) * TILE + 6, (b.gy - 4) * TILE, 4, 4 * TILE, 70, "plume").checkpoint().ground(4).down(4).ground(4);
  b.sign("اركب لتضغط المفتاح").foundry();
  const rail = b.x;
  b.liftH(10);
  b.mechanics.saws.push({ x: (rail + 5) * TILE, y: (b.gy - 2) * TILE, endX: (rail + 11) * TILE, endY: (b.gy - 2) * TILE, radius: 8, period: 180, offset: 30 });
  b.ground(5).checkpoint().ground(4);
  b.sign("ذروة المفاعل تسع منصات");
  for (let i = 0; i < 9; i++) {
    const start = b.x;
    const vertical = i % 2 === 1;
    b.movingPlatform(start + 1, b.gy - 1, start + 1 + (vertical ? 0 : 3), b.gy - 1 + (vertical ? -2 : 0), 24, i * 15);
    b.void(5, "L", 7);
    if (i % 2 === 0) b.laser((start + 4) * TILE + 6, 0, 4, (b.gy + 1) * TILE, i * 20);
    if (i % 3 === 1) b.laser(start * TILE + 6, (b.gy - 3) * TILE, 4, 4 * TILE, i * 20, "plume");
    if (i === 2 || i === 5 || i === 8) b.ground(4).checkpoint().ground(2);
  }
  b.ground(5).goal();
  return finalizeWorld(b.build("w4", "مصنع المفاعل", "factory", { startY: 17 }), 4);
}

function world5(): Level {
  const b = new Builder(40, 36);
  b.island(10).springPad(5).signAt("النابض يطيرك", 4, b.gy - 5);
  b.void(5).island(6, 4).checkpoint().void(4);
  b.signAt("سلسلة النوابض", b.x, b.gy - 5).springChain(6, 4).checkpoint().void(4);
  for (let floor = 0; floor < 4; floor++) {
    const start = b.x;
    b.island(4).springPad(start + 1).void(4).island(5, 7).void(3);
  }
  b.island(4).checkpoint().void(4);
  const dashStart = b.x;
  b.island(4).springPad(dashStart + 1).void(7).void(7).island(7).springPad(b.x - 4).checkpoint().void(4);
  for (let i = 0; i < 3; i++) {
    const start = b.x;
    b.island(5).springPad(start + 2).enemyAt("flyer", start + 2, b.gy - 4).void(4);
  }
  b.island(4).checkpoint().void(4);
  for (let i = 0; i < 6; i++) {
    const start = b.x;
    b.island(4, i % 2 === 0 ? -3 : 3).springPad(start + 1).void(4);
  }
  b.island(4).checkpoint().void(4);
  for (let i = 0; i < 6; i++) {
    const start = b.x;
    b.island(4, -3).springPad(start + 1).void(5);
  }
  b.goal(true);
  return finalizeWorld(b.build("w5", "جزر السماء", "sky", { startY: 35 }), 5);
}

export const TEST_ROOM: Level = testRoom();
export const WORLDS: Level[] = [world1(), world2(), world3(), world4(), world5()];

export const KHASHMRITA_TRIAL: Level = {
  id: "khashmrita", name: "خشمريتا — البوس الأول", theme: "desert", width: 34, height: 18,
  tiles: Array.from({ length: 18 }, (_, y) => {
    if (y >= 15) return "#".repeat(34);
    const row = Array<string>(34).fill("."); row[0] = "#"; row[33] = "#";
    if (y === 14) { row[3] = "C"; row[31] = "G"; } return row.join("");
  }),
  startX: 3, startY: 14, signs: [], enemies: [], boss: { left: 16, right: 464, floor: 240 },
};

export const SOLATRI_TRIAL: Level = {
  id: "solatri",
  name: "سولاتري — البوس الثاني",
  theme: "sky",
  width: 30,
  height: 17,
  tiles: Array.from({ length: 17 }, () => ".".repeat(30)),
  startX: 4,
  startY: 8,
  signs: [],
  enemies: [],
  aerial: { width: 480, height: 270, bossId: "solatri" },
};

export const CAMPAIGN_LEVELS: Level[] = [
  ...WORLDS.slice(0, 2),
  KHASHMRITA_TRIAL,
  ...WORLDS.slice(2, 4),
  SOLATRI_TRIAL,
  ...WORLDS.slice(4),
];
/** Final boss arena: 30x17 tiles, floor row 14 (eight breakable 3-tile segments between two ledges), spikes below. */
function xdreamDark(startPhase: number): Level {
  return {
    id: "xdream_dark",
    name: startPhase === 0 ? "اكس دريم الأسود — البوس الأخير" : `اكس دريم الأسود — الطور ${startPhase + 1}`,
    theme: "factory", width: 30, height: 17,
    tiles: Array.from({ length: 17 }, (_, y) => {
      if (y === 14 || y === 16) return "#".repeat(30);
      if (y === 15) return `#${"^".repeat(28)}#`;
      const row = Array<string>(30).fill("."); row[0] = "#"; row[29] = "#";
      if (y === 13) row[2] = "C";
      return row.join("");
    }),
    startX: 2, startY: 13, signs: [], enemies: [],
    finale: { left: 16, right: 464, floor: 224, startPhase },
  };
}
export const XDREAM_DARK_TRIAL: Level = xdreamDark(0);
/** Practice-only phase selector: the whole fight, then each later phase on its own. */
export const XDREAM_DARK_P2: Level = { ...xdreamDark(1), id: "xdream_dark_p2" };
export const XDREAM_DARK_P3: Level = { ...xdreamDark(2), id: "xdream_dark_p3" };
export const XDREAM_DARK_PRACTICE: Level[] = [XDREAM_DARK_TRIAL, XDREAM_DARK_P2, XDREAM_DARK_P3];
// The final boss closes the official campaign. Appended after the declaration above so the earlier entries keep
// their index (chest offers are seeded by it).
CAMPAIGN_LEVELS.push(XDREAM_DARK_TRIAL);
/** Practice: every campaign entry (the whole final fight included), then its later phases on their own. */
export const PRACTICE_LEVELS: Level[] = [TEST_ROOM, ...CAMPAIGN_LEVELS, XDREAM_DARK_P2, XDREAM_DARK_P3];

export function tileAt(level: Level, tx: number, ty: number): string {
  if (tx < 0 || tx >= level.width) return "#";
  if (ty < 0) return ".";
  if (ty >= level.height) return ".";
  return level.tiles[ty]?.[tx] ?? ".";
}
