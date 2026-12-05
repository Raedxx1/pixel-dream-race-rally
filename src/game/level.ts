// Levels are built from feasible segments so every gap, wall and spring stays within movement limits.
// Tiles: '.' empty, '#' solid, '^' spike, 'S' spring, 'C' checkpoint, 'G' goal.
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
}

const MAXW = 400;

class Builder {
  H: number;
  g: string[][];
  x = 1;
  gy: number;
  signs: Sign[] = [];
  enemies: EnemySpawn[] = [];
  constructor(H = 18, gy = 15) {
    this.H = H;
    this.gy = gy;
    this.g = Array.from({ length: H }, () => Array.from({ length: MAXW }, () => "."));
    this.col(0, 0, "#");
  }
  set(x: number, y: number, c: string) {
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
    for (let i = 0; i < n; i++) this.set(this.x++, this.H - 1, "^");
    return this;
  }
  /** Jump + dash pit, n ≤ 7. */
  dashGap(n: number) {
    return this.gap(n);
  }
  step(dh: number) {
    this.gy -= dh; // ≤ 2 for a plain jump
    return this;
  }
  bombWall(h: number) {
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
    };
  }
}

function testRoom(): Level {
  const b = new Builder();
  b.sign("يلا نولّعها! ← → للحركة").ground(8).sign("Space للقفز").ground(4).gap(3).ground(5).step(2).ground(4);
  b.checkpoint().ground(2).sign("اقفز بين الجدارين", -8).ground(1).chimney(6).ground(3).sign("اقفز ثم Shift للاندفاع");
  b.ground(3).dashGap(6).ground(4).down(6).checkpoint().ground(2).sign("اقفز مرتين للتفجير", -6).ground(2).bombWall(4);
  b.ground(2).sign("↓ وأنت تجري للانزلاق", -3).ground(2).tunnel(4).ground(2).down(3).ground(2).sign("النابض يطيّرك!").spring(6);
  b.ground(3).sign("C أو J للضرب 💥").ground(2).enemy("brute").ground(6).enemy("thrower").ground(6).enemy("flyer").ground(6).goal();
  return b.build("test", "غرفة التجربة", "desert");
}

function desert(): Level {
  const b = new Builder();
  b.ground(4).enemy("flyer").ground(4).gap(3).ground(5).step(2).ground(4).gap(3).ground(4).spikes(2).ground(4).checkpoint().ground(3);
  b.chimney(6).ground(6).dashGap(6).ground(4).down(6).ground(1).enemy("thrower").ground(4).checkpoint().ground(2).bombWall(4).ground(4);
  b.tunnel(4).ground(3).down(3).ground(3).spring(6).ground(1).enemy("brute").ground(6).goal();
  return b.build("w1", "صحراء النيون", "desert");
}

function arcade(): Level {
  const b = new Builder();
  b.ground(6).gap(4).ground(3).step(2).gap(2).ground(2).step(2).ground(3).dashGap(7).ground(3).spring(7);
  b.ground(4).down(8).checkpoint().ground(1).enemy("brute").ground(5).spikes(3).ground(3).gap(3).ground(3).bombWall(4).ground(3);
  b.dashGap(6).ground(3).down(4).ground(1).enemy("thrower").ground(5).spring(5).ground(1).enemy("flyer").ground(5).goal();
  return b.build("w2", "مدينة الأركيد", "arcade");
}

function forest(): Level {
  const b = new Builder();
  b.ground(6).chimney(5).ground(3).gap(3).ground(3).down(5).ground(1).enemy("brute").ground(5).checkpoint().ground(2).chimney(8);
  b.ground(4).dashGap(7).ground(3).down(6).ground(2).tunnel(3).ground(3).checkpoint().ground(2).bombWall(4);
  b.ground(1).enemy("flyer").ground(5).gap(4).ground(3).spikes(2).ground(1).enemy("thrower").ground(5).goal();
  return b.build("w3", "غابة الفيوز", "forest");
}

function factory(): Level {
  const b = new Builder();
  b.ground(1).enemy("brute").ground(6).spikes(3).ground(3).tunnel(4).ground(3).gap(4).ground(3).checkpoint().ground(2).bombWall(4);
  b.ground(2).spikes(2).ground(3).dashGap(7).ground(3).down(4).ground(1).enemy("thrower").ground(5).tunnel(5).ground(2).checkpoint().ground(2);
  b.chimney(7).ground(4).dashGap(6).ground(2).down(5).ground(1).enemy("brute").ground(5).spikes(3).ground(1).enemy("flyer").ground(5).goal();
  return b.build("w4", "مصنع المفاعل", "factory");
}

function sky(): Level {
  const b = new Builder();
  b.ground(1).enemy("flyer").ground(5).gap(4).ground(2).gap(4).ground(2).dashGap(7).ground(3).spring(8).ground(3).checkpoint().ground(2);
  b.dashGap(7).ground(2).down(4).gap(3).ground(2).bombWall(4).ground(2).dashGap(6).ground(2).down(6);
  b.checkpoint().ground(1).enemy("thrower").ground(5).chimney(7).ground(3).dashGap(7).ground(1).enemy("brute").ground(6).goal();
  return b.build("w5", "جزر السماء", "sky");
}

export const TEST_ROOM: Level = testRoom();
export const WORLDS: Level[] = [desert(), arcade(), forest(), factory(), sky()];

export function tileAt(level: Level, tx: number, ty: number): string {
  if (tx < 0 || tx >= level.width) return "#";
  if (ty < 0) return ".";
  if (ty >= level.height) return ".";
  return level.tiles[ty]?.[tx] ?? ".";
}
