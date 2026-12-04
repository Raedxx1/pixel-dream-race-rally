// Test room built from rectangles so every row stays aligned.
// Tiles: '.' empty, '#' solid, '^' spike, 'S' spring, 'C' checkpoint, 'G' goal, 'P' start.
export const TILE = 16;

export interface Level {
  width: number;
  height: number;
  tiles: string[];
  startX: number;
  startY: number;
}

export interface Sign {
  tx: number;
  ty: number;
  text: string;
}

function buildTestRoom(): Level {
  const W = 100;
  const H = 16;
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const rect = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) {
      const row = g[y];
      if (!row) continue;
      for (let x = x0; x <= x1; x++) if (x >= 0 && x < W) row[x] = c;
    }
  };
  const put = (x: number, y: number, c: string) => rect(x, y, x, y, c);

  rect(0, 0, 0, H - 1, "#"); // left wall
  rect(W - 1, 0, W - 1, H - 1, "#"); // right wall
  rect(1, 14, W - 2, 15, "#"); // floor

  // 1) jump gap with spikes
  rect(20, 14, 22, 15, ".");
  rect(20, 15, 22, 15, "^");
  // step up
  rect(28, 12, 33, 13, "#");
  // 2) wall-jump chimney
  rect(35, 3, 35, 11, "#");
  rect(39, 3, 39, 13, "#");
  // high platform + checkpoint
  rect(40, 4, 50, 4, "#");
  put(43, 3, "C");
  // 3) dash gap: spikes under it
  rect(51, 13, 58, 13, "^");
  rect(59, 4, 66, 5, "#");
  // checkpoint before bomb wall
  put(67, 13, "C");
  // 4) bomb wall
  rect(70, 9, 84, 13, "#");
  // 5) slide tunnel (1 tile high)
  rect(77, 0, 82, 7, "#");
  // 6) spring to the goal platform
  put(88, 13, "S");
  rect(91, 5, 97, 5, "#");
  put(95, 4, "G");

  put(2, 13, "P");
  return { width: W, height: H, tiles: g.map((r) => r.join("")), startX: 2, startY: 13 };
}

export const TEST_ROOM: Level = buildTestRoom();

export const TEST_ROOM_SIGNS: Sign[] = [
  { tx: 5, ty: 10, text: "يلا نولّعها! ← → للحركة" },
  { tx: 15, ty: 10, text: "Space للقفز" },
  { tx: 31, ty: 8, text: "اقفز بين الجدارين" },
  { tx: 48, ty: 1, text: "اقفز ثم Shift للاندفاع" },
  { tx: 64, ty: 10, text: "اقفز ثم Z للتفجير" },
  { tx: 73, ty: 5, text: "↓ وأنت تجري للانزلاق" },
  { tx: 88, ty: 10, text: "النابض يطيّرك!" },
];

export function tileAt(level: Level, tx: number, ty: number): string {
  if (tx < 0 || tx >= level.width) return "#";
  if (ty < 0) return ".";
  if (ty >= level.height) return ".";
  return level.tiles[ty]?.[tx] ?? ".";
}
