// Pure original pixel art based on the supplied thobe/shemagh avatar, not a sprite download.
import { Grid } from "./skins";
import type { BossPhase } from "./boss";
export interface BossPalette { ink: string; skin: string; skinLight: string; skinShade: string; cloth: string; clothShade: string; red: string; redLight: string; gold: string; glow: string; arena: string; stone: string; cloak: string; cloakShade: string; aura: string; rage: string }
type Pt = [number, number];
function arm(g: Grid, from: Pt, to: Pt, P: BossPalette) {
  for (let o = -2; o <= 2; o++) { g.line(from[0], from[1] + o, to[0], to[1] + o, P.cloak); g.line(from[0] + o, from[1], to[0] + o, to[1], P.cloak); }
  g.line(from[0], from[1] + 2, to[0], to[1] + 2, P.cloakShade);
  g.line(to[0] - 2, to[1] - 2, to[0] + 2, to[1] + 2, P.gold);
  g.ellipse(to[0], to[1], 4, 4, P.skin, P.skinLight, P.skinShade);
}
/** Regal Khashmrita: black bisht with gold trim, crisp red shemagh, sleek proud nose. */
export function paintKhashmrita(phase: BossPhase, frame: number, P: BossPalette): Grid {
  const g = new Grid(112, 100);
  const f = frame % 8;
  const wave = [0, 1, 1, 2, 2, 1, 1, 0][f] ?? 0;
  const run = phase === "rush", air = phase === "leap", slam = phase === "slam";
  const sneeze = phase === "sneeze", wind = phase === "windup", down = phase === "defeated";
  const breath = phase === "recover" || phase === "dormant" ? [0, 0, -1, -1, -1, 0, 0, 0][f] ?? 0 : 0;
  const lean = run ? 8 : sneeze ? (f < 3 ? -4 : 5) : wind ? -2 : 0;
  const drop = down ? 14 : slam ? 4 : 0;
  const cx = 33;
  const sy = 52 + drop + breath;
  const hx = cx + 2 + lean, hy = 30 + drop + breath + (air ? -2 : 0) + (wind ? f % 2 : 0);
  const stride = run ? (f % 4 < 2 ? 6 : -6) : 0;
  const hem = air ? 84 : down ? 92 : 89;
  // Shoes
  if (air) { g.ellipse(cx - 6, 86, 6, 3, P.ink); g.ellipse(cx + 8, 86, 6, 3, P.ink); }
  else { g.ellipse(cx - 7 + stride, 91, 7, 2.5, P.ink); g.ellipse(cx + 8 - stride, 91, 7, 2.5, P.ink); }
  // White thobe
  g.tri(cx + lean / 2, sy - 2, cx - 14, hem, cx + 14, hem, P.cloth);
  g.rect(cx - 13, hem - 3, 27, 3, P.clothShade);
  g.line(cx + lean / 2, sy, cx + 1, hem - 4, P.clothShade);
  for (let i = 0; i < 3; i++) g.rect(cx + 1, sy + 3 + i * 4, 1, 2, P.gold);
  // Flowing bisht cloak with gold edges
  const trail = run ? -8 - wave * 2 : air ? -4 : -wave;
  const backX = cx - 21 + trail, frontX = cx + 15 + (run ? -4 : wave);
  g.tri(cx - 6 + lean / 2, sy - 3, backX, hem + 1, cx - 6, hem + 1, P.cloak);
  g.tri(cx - 6 + lean / 2, sy - 3, backX + 4, hem - 2, cx - 9, hem, P.cloakShade);
  g.tri(cx + 6 + lean / 2, sy - 3, cx + 6, hem + 1, frontX, hem + 1, P.cloak);
  g.line(cx - 6 + lean / 2, sy - 3, cx - 6, hem, P.gold);
  g.line(cx + 6 + lean / 2, sy - 3, cx + 6, hem, P.gold);
  g.line(backX, hem + 1, cx - 6, hem + 1, P.gold);
  g.line(cx + 6, hem + 1, frontX, hem + 1, P.gold);
  g.ellipse(cx + lean / 2, sy, 13, 6, P.cloak, undefined, P.cloakShade);
  g.line(cx - 7 + lean / 2, sy - 3, cx + 7 + lean / 2, sy - 3, P.gold);
  // Arms per pose
  const hands: Record<string, [Pt, Pt]> = {
    windup: [[cx - 17, sy - 13 - (f % 2)], [cx + 19, sy - 11 + (f % 2)]],
    rush: [[cx - 23, sy + 6], [cx + 22 + lean, sy + 3]],
    leap: [[cx - 9, sy - 21], [cx + 11, sy - 21]],
    slam: [[cx - 19, sy + 22], [cx + 21, sy + 22]],
    sneeze: f < 3 ? [[cx - 15, sy - 6], [cx + 14, sy - 8]] : [[cx - 18, sy + 10], [cx + 18, sy + 12]],
    defeated: [[cx - 14, sy + 18], [cx + 14, sy + 18]],
  };
  const [bh, fh] = hands[phase] ?? [[cx - 12, sy + 16 + breath], [cx + 13, sy + 15 - breath]];
  arm(g, [cx - 9 + lean / 2, sy], bh, P);
  // Shemagh drape behind the head
  g.tri(hx - 13, hy - 6, hx - 18 - wave - (run ? 7 : 0), sy + 8, hx - 6, sy, P.cloth);
  g.rect(hx - 4, hy + 12, 8, Math.max(2, sy - hy - 10), P.skinShade);
  // Shemagh dome
  g.ellipse(hx - 2, hy - 10, 14, 8, P.cloth);
  for (let y = 0; y < sy; y++) for (let x = 0; x < hx + 14; x++) {
    if (g.get(x, y) === P.cloth && (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0) g.set(x, y, P.red);
  }
  // Face
  g.ellipse(hx, hy + 2, 11, 13, P.skin, P.skinLight, P.skinShade);
  g.ellipse(hx - 2, hy - 10, 14, 8, P.cloth);
  for (let y = hy - 18; y < hy - 1; y++) for (let x = hx - 16; x < hx + 13; x++) {
    if (g.get(x, y) === P.cloth && (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0) g.set(x, y, P.red);
  }
  // Sleek, proud nose (the weapon) - smooth, no nostril blobs
  const nl = sneeze && f >= 3 ? 22 : wind ? 20 : run ? 19 : 17;
  g.ellipse(hx + 7 + nl / 2, hy + 3, nl / 2 + 2, 5.5, P.skin, P.skinLight, P.skinShade);
  g.ellipse(hx + 6 + nl, hy + 5, 4, 4.5, P.skin, P.skinLight, P.skinShade);
  g.line(hx + 9, hy - 1, hx + 3 + nl, hy, P.skinLight);
  g.line(hx + 8, hy + 8, hx + 4 + nl, hy + 9, P.skinShade);
  // Agal double band + gold clasp
  g.rect(hx - 15, hy - 8, 28, 2, P.ink);
  g.rect(hx - 14, hy - 4, 27, 2, P.ink);
  g.rect(hx - 15, hy - 7, 3, 4, P.gold);
  // Eyes and brow
  if (down) {
    g.line(hx + 3, hy - 2, hx + 7, hy + 1, P.ink); g.line(hx + 3, hy + 1, hx + 7, hy - 2, P.ink);
  } else {
    const angry = wind || run || slam;
    g.rect(hx + 2, hy - 2, 6, 4, P.cloth);
    g.rect(hx + 5, hy - 2, 2, 4, angry ? P.redLight : P.ink);
    g.rect(hx + 5, hy - 2, 1, 1, P.cloth);
    g.line(hx, hy - 4 + (angry ? -1 : 0), hx + 9, hy - 2, P.ink);
    g.line(hx, hy - 3 + (angry ? -1 : 0), hx + 9, hy - 1, P.ink);
  }
  // Neat chinstrap beard and moustache
  g.line(hx - 9, hy + 4, hx - 6, hy + 12, P.ink);
  g.line(hx - 6, hy + 12, hx + 2, hy + 15, P.ink);
  g.line(hx + 2, hy + 15, hx + 7, hy + 11, P.ink);
  g.line(hx + 4, hy + 10, hx + 9, hy + 10, P.ink);
  if (wind || (sneeze && f >= 3)) g.rect(hx + 4, hy + 12, sneeze ? 4 : 3, 2, P.ink);
  else if (!down) g.line(hx + 4, hy + 12, hx + 7, hy + 11, P.skinShade);
  // Front arm last so it overlaps the body
  arm(g, [cx + 8 + lean / 2, sy], fh, P);
  return g;
}
