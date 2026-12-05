// Cosmetic pixel art only. This module never changes enemy movement or collision.
import { Grid } from "./skins";
import type { EnemyKind, EnemyState } from "./sim";

export const ENEMY_PALETTE = {
  outline: "#100f19", steel: "#535e73", light: "#a3b4c8", shine: "#e4eef5",
  shade: "#2b3045", red: "#d54555", redHi: "#ff7e7e", redLo: "#85283e",
  amber: "#ffcb65", white: "#fff5d6", teal: "#40d9bb", tealLo: "#167b85",
  shell: "#1f424f", shadow: "rgba(0,0,0,.32)", glow: "rgba(64,217,187,.2)",
  warning: "rgba(255,203,101,.2)", strike: "rgba(255,126,126,.3)",
} as const;

/** All frames face right. Renderer mirrors the complete sprite, including attacks. */
export function paintEnemy(kind: EnemyKind, state: EnemyState, phase: number): Grid {
  const g = new Grid(kind === "brute" ? 56 : 40, 36);
  const p = ENEMY_PALETTE;
  const ph = phase % 8;
  if (kind === "brute") {
    const windup = state === "windup";
    const punch = state === "punch";
    const recovering = state === "recover";
    const bob = state === "patrol" && (ph === 2 || ph === 6) ? -1 : windup ? 2 : 0;
    const step = state === "patrol" ? [-2, -1, 0, 1, 2, 1, 0, -1][ph] ?? 0 : 0;
    // Heavy articulated boots, knees and a broad plated torso.
    g.rect(12 + step, 27, 5, 5, p.shade);
    g.rect(23 - step, 27, 5, 5, p.shade);
    g.rect(10 + step, 31, 8, 3, p.steel);
    g.rect(22 - step, 31, 9, 3, p.steel);
    g.rect(11 + step, 31, 6, 1, p.light);
    g.rect(23 - step, 31, 6, 1, p.light);
    g.ellipse(20, 22 + bob, 11, 9 - (windup ? 2 : 0), p.steel, p.light, p.shade);
    g.rect(12, 18 + bob, 16, 8, p.shade);
    g.rect(13, 18 + bob, 14, 2, p.light);
    g.rect(17, 21 + bob, 7, 4, p.redLo);
    g.rect(18, 21 + bob, 5, 2, windup || punch ? p.amber : p.red);
    g.set(19, 21 + bob, p.white);
    g.rect(13, 27 + bob, 14, 2, p.redLo);
    g.rect(18, 27 + bob, 4, 2, p.light);
    // Red horned helmet, inset visor, cheek guards and metal jaw.
    g.ellipse(20, 10 + bob, 8, 7, p.red, p.redHi, p.redLo);
    g.tri(12, 7 + bob, 15, 7 + bob, 12, 3 + bob, p.light);
    g.tri(25, 6 + bob, 28, 8 + bob, 28, 3 + bob, p.light);
    g.rect(14, 9 + bob, 13, 4, p.outline);
    g.rect(17, 10 + bob, 9, 1, windup || punch ? p.white : p.amber);
    g.rect(22, 11 + bob, 3, 1, p.redHi);
    g.rect(16, 14 + bob, 10, 3, p.steel);
    g.rect(18, 14 + bob, 6, 1, p.shine);
    for (let x = 18; x < 25; x += 2) g.set(x, 16 + bob, p.outline);
    // Rear gauntlet stays behind the body, striking arm has real anticipation/recovery.
    g.ellipse(9, 20 + bob, 4, 5, p.red, p.redHi, p.redLo);
    const handX = punch ? [35, 39, 43, 47, 49, 49, 47, 43][ph] ?? 43 : windup ? 27 - Math.floor(ph / 2) : recovering ? 34 - Math.floor(ph / 2) : 30;
    const handY = windup ? 15 - Math.floor(ph / 3) : punch ? 19 : 23 + bob;
    g.line(27, 19 + bob, handX, handY, p.steel);
    g.line(27, 20 + bob, handX, handY + 1, p.light);
    g.ellipse(handX, handY, 4, 4, p.red, p.redHi, p.redLo);
    g.rect(handX - 1, handY - 2, 3, 1, punch ? p.white : p.light);
    if (punch) {
      g.rect(29, 17, Math.max(1, handX - 30), 1, p.redHi);
      g.rect(32, 22, Math.max(1, handX - 35), 1, p.amber);
      g.line(handX + 2, 16, handX + 4, 18, p.white);
      g.line(handX + 4, 21, handX + 2, 23, p.amber);
      g.rect(handX - 3, 18, 5, 2, p.shine);
    }
    if (windup) {
      g.set(31, 9, p.amber); g.line(32, 12, 34, 11, p.white);
    }
  } else {
    const charging = state === "charge";
    const firing = state === "throw";
    const flap = [0, -1, -2, -1, 0, 1, 2, 1][ph] ?? 0;
    const bob = ph < 4 ? 0 : 1;
    // Twin turbine pods, animated rotor blades and a tapered insect-like chassis.
    for (const x of [8, 31]) {
      g.line(x - 5, 11 + flap, x + 5, 11 - flap, p.light);
      g.rect(x - 1, 12, 2, 5, p.steel);
      g.ellipse(x, 18 + bob, 4, 4, p.shell, p.tealLo, p.shade);
      g.rect(x - 2, 19 + bob, 4, 2, p.teal);
      g.rect(x - 1, 22 + bob, 2, charging ? 5 : 2 + ph % 2, p.teal);
      g.set(x, 22 + bob, p.shine);
    }
    g.line(10, 18 + bob, 16, 16 + bob, p.steel);
    g.line(25, 16 + bob, 29, 18 + bob, p.light);
    g.ellipse(20, 17 + bob, 9, 6, p.shell, p.tealLo, p.shade);
    g.rect(15, 13 + bob, 10, 2, p.light);
    g.rect(17, 13 + bob, 5, 1, p.shine);
    g.rect(16, 16 + bob, 12, 4, p.outline);
    g.rect(18, 17 + bob, 8, 1, charging ? p.amber : p.redHi);
    g.rect(23, 17 + bob, 2, 2, p.white);
    g.tri(15, 21 + bob, 25, 21 + bob, 20, 25 + bob, p.steel);
    // Underslung cannon recoils and its capacitor lights up before a shot.
    const recoil = firing ? Math.max(0, 3 - Math.floor(ph / 2)) : 0;
    g.rect(21 - recoil, 22 + bob, 9, 3, p.shade);
    g.rect(27 - recoil, 21 + bob, 3, 5, p.light);
    g.rect(28 - recoil, 22 + bob, 2, 3, charging || firing ? p.white : p.teal);
    if (charging) {
      const r = 2 + Math.floor(ph / 3);
      g.ellipse(30, 23 + bob, r, r, p.tealLo, p.teal, p.shell);
      g.ellipse(30, 23 + bob, Math.max(1, r - 1), Math.max(1, r - 1), ph >= 6 ? p.white : p.amber);
      g.set(32, 19 + ph % 3, p.teal); g.set(33, 27 - ph % 3, p.white);
    }
    if (firing && ph < 4) {
      g.tri(29, 19 + bob, 29, 28 + bob, 38 - ph, 23 + bob, p.teal);
      g.tri(30, 21 + bob, 30, 26 + bob, 36 - ph, 23 + bob, p.white);
    }
  }
  g.outline(p.outline);
  return g;
}