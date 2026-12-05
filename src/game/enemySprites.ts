import { paintEnemy } from "./enemyArt";
import { toCanvas } from "./skinSprites";
import type { EnemyKind, EnemyState } from "./sim";

const cache = new Map<string, HTMLCanvasElement>();

export function getEnemyCanvas(kind: EnemyKind, state: EnemyState, phase: number): HTMLCanvasElement {
  const key = `${kind}:${state}:${phase % 8}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const canvas = toCanvas(paintEnemy(kind, state, phase));
  cache.set(key, canvas);
  return canvas;
}