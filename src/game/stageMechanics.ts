// Pure, fixed-step stage rules shared by gameplay, renderer and official replay.
import type { Level } from "./level";

export interface Rect { x: number; y: number; w: number; h: number }
export interface Laser extends Rect { period: number; on: number; warning: number; offset: number; style?: "beam" | "plume" }
export interface Saw { x: number; y: number; endX: number; endY: number; radius: number; period: number; offset: number }
export interface StageSwitch { id: number; x: number; y: number }
export interface Gate extends Rect { requires: number; arenaId?: number }
export interface Zipline { x: number; y: number; endX: number; endY: number; speed: number }
export interface PlatformPath { endX: number; endY: number; period: number; hold: number; offset: number }
export interface PlatformPhase { period: number; on: number; warning: number; offset: number }
export interface Platform extends Rect { path?: PlatformPath; phase?: PlatformPhase }
export interface StageMechanics {
  lasers: Laser[];
  saws: Saw[];
  switches: StageSwitch[];
  gates: Gate[];
  ziplines?: Zipline[];
  platforms?: Platform[];
}

export function ziplinePoint(line: Zipline, progress: number): { x: number; y: number } {
  const dx = line.endX - line.x;
  const clamped = Math.max(0, Math.min(dx * 256, progress));
  return { x: line.x * 256 + clamped, y: line.y * 256 + Math.trunc((line.endY - line.y) * clamped / dx) };
}

export function laserPhase(laser: Laser, frame: number): "on" | "warning" | "off" {
  const phase = ((frame + laser.offset) % laser.period + laser.period) % laser.period;
  return phase < laser.on ? "on" : phase >= laser.period - laser.warning ? "warning" : "off";
}

export function sawPosition(saw: Saw, frame: number): { x: number; y: number } {
  const period = saw.period;
  const phase = ((frame + saw.offset) % period + period) % period;
  const half = period / 2;
  const progress = phase <= half ? phase : period - phase;
  return { x: saw.x + Math.trunc((saw.endX - saw.x) * progress / half), y: saw.y + Math.trunc((saw.endY - saw.y) * progress / half) };
}

/** A cycle includes a rest at both ends. Travel never exceeds one pixel per frame by authoring convention. */
export function platformPosition(platform: Platform, frame: number): { x: number; y: number } {
  const path = platform.path;
  if (!path) return { x: platform.x, y: platform.y };
  const cycle = ((frame + path.offset) % path.period + path.period) % path.period;
  const travel = Math.floor((path.period - path.hold * 2) / 2);
  if (travel <= 0) return { x: platform.x, y: platform.y };
  let progress = 0;
  if (cycle < path.hold) progress = 0;
  else if (cycle < path.hold + travel) progress = cycle - path.hold;
  else if (cycle < path.hold * 2 + travel) progress = travel;
  else progress = Math.max(0, travel - (cycle - path.hold * 2 - travel));
  return {
    x: platform.x + Math.trunc((path.endX - platform.x) * progress / travel),
    y: platform.y + Math.trunc((path.endY - platform.y) * progress / travel),
  };
}

export function platformPhase(platform: Platform, frame: number): "on" | "warning" | "off" {
  const phase = platform.phase;
  if (!phase) return "on";
  const cycle = ((frame + phase.offset) % phase.period + phase.period) % phase.period;
  return cycle < phase.on
    ? cycle >= phase.on - phase.warning ? "warning" : "on"
    : "off";
}

export function platformSolid(platform: Platform, frame: number): boolean {
  return platformPhase(platform, frame) !== "off";
}

export function activePlatformMask(level: Level, frame: number): number {
  let mask = 0;
  for (const [index, platform] of (level.mechanics?.platforms ?? []).entries()) {
    if (index < 31 && platform.phase && platformSolid(platform, frame)) mask |= 1 << index;
  }
  return mask;
}

export function gateOpen(gate: Gate, mask: number, combatMask = 0): boolean {
  return (mask & gate.requires) === gate.requires && (gate.arenaId === undefined || (combatMask & (1 << gate.arenaId)) !== 0);
}

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function stageHits(level: Level, box: Rect, frame: number): boolean {
  const stage = level.mechanics;
  if (!stage) return false;
  if (stage.lasers.some(laser => laserPhase(laser, frame) === "on" && overlap(box, laser))) return true;
  return stage.saws.some(saw => {
    const center = sawPosition(saw, frame);
    const x = Math.max(box.x, Math.min(box.x + box.w, center.x));
    const y = Math.max(box.y, Math.min(box.y + box.h, center.y));
    return (center.x - x) ** 2 + (center.y - y) ** 2 < saw.radius ** 2;
  });
}

export function pressStageSwitches(level: Level, box: Rect, mask: number): number {
  let next = mask;
  for (const button of level.mechanics?.switches ?? []) {
    // The player must physically reach the alcove; remote attacks cannot activate it.
    const reach = { x: button.x - 12, y: button.y - 16, w: 24, h: 32 };
    if (overlap(box, reach)) next |= 1 << button.id;
  }
  return next;
}

const collisionCache = new WeakMap<Level, Map<number, Level>>();

/** Closed gates become real tiles for every collision path, including enemies and shots. */
export function collisionLevel(level: Level, mask: number, combatMask = 0): Level {
  if (!level.mechanics?.gates.length) return level;
  let cache = collisionCache.get(level);
  if (!cache) { cache = new Map(); collisionCache.set(level, cache); }
  const key = mask + combatMask * 65536;
  const prior = cache.get(key);
  if (prior) return prior;
  const rows = level.tiles.map(row => row.split(""));
  for (const gate of level.mechanics.gates) {
    if (gateOpen(gate, mask, combatMask)) continue;
    for (let y = Math.floor(gate.y / 16); y < Math.ceil((gate.y + gate.h) / 16); y++) {
      for (let x = Math.floor(gate.x / 16); x < Math.ceil((gate.x + gate.w) / 16); x++) {
        const row = rows[y];
        if (row && x >= 0 && x < row.length) row[x] = "#";
      }
    }
  }
  const result = { ...level, tiles: rows.map(row => row.join("")) };
  cache.set(key, result);
  return result;
}
