import { describe, expect, it } from "vitest";
import { IN_ATTACK, IN_DASH, IN_RIGHT, IN_UP } from "../game/input";
import { WORLDS, type Level } from "../game/level";
import { collisionLevel, gateOpen, laserPhase, sawPosition, stageHits, type Laser } from "../game/stageMechanics";
import { createSim, step, SUB, hashState, EV_SWITCH } from "../game/sim";

const laser: Laser = { x: 60, y: 180, w: 4, h: 60, period: 120, on: 60, warning: 18, offset: 0 };
function arena(): Level {
  return { id: "mechanics", name: "اختبار", theme: "factory", width: 16, height: 18,
    tiles: Array.from({ length: 18 }, (_, y) => (y < 15 ? "." : "#").repeat(16)),
    startX: 2, startY: 14, signs: [], enemies: [],
    mechanics: { lasers: [], saws: [], switches: [{ id: 0, x: 72, y: 232 }], gates: [{ x: 96, y: 0, w: 16, h: 240, requires: 1 }] },
  };
}

describe("stage challenges", () => {
  it("keeps distinct compact worlds without multiplying the finale length", () => {
    expect(WORLDS.map(l => l.difficulty)).toEqual([1, 2, 3, 4, 5]);
    expect(WORLDS.map(l => l.mechanics?.switches.length)).toEqual([1, 1, 1, 1, 1]);
    expect(WORLDS.map(l => l.mechanics?.lasers.length)).toEqual([0, 3, 0, 4, 0]);
    for (const world of WORLDS) expect(world.width).toBeLessThanOrEqual(290);
    expect(WORLDS.map(world => world.width)).toEqual([165, 223, 206, 219, 252]);
  });
  it("keeps all five complete maps and their goals within the builder capacity", () => {
    for (const world of WORLDS) {
      expect(world.tiles).toHaveLength(world.height);
      expect(world.tiles.every(row => row.length === world.width)).toBe(true);
      expect(world.tiles.join("").match(/G/g)).toHaveLength(1);
      expect(world.width).toBeLessThanOrEqual(1024);
    }
  });
  it("requires climbing an eleven-tile wall shaft to each gate switch", () => {
    for (const world of WORLDS) for (const button of world.mechanics?.switches ?? []) {
      expect(button.y).toBe(56);
      const start = Math.floor(button.x / 16) - 10;
      expect(world.tiles[12]?.[start + 4]).toBe("#");
      expect(world.tiles[13]?.[start + 4]).toBe(".");
      expect(world.tiles[4]?.[start + 8]).toBe("#");
      expect(world.tiles[14]?.slice(start + 5, start + 8)).toBe("...");
      const gate = world.mechanics?.gates.find(item => item.requires === (1 << button.id));
      expect(gate?.y).toBe(0);
      expect(gate?.h).toBe(240);
    }
  });
  it("gives the finale two fast ziplines and no waiting laser halls or combat seals", () => {
    const world = WORLDS[4];
    if (!world) throw new Error("Missing finale");
    expect(world.mechanics?.ziplines).toHaveLength(2);
    expect(world.mechanics?.lasers).toHaveLength(0);
    expect(world.mechanics?.gates.filter(gate => gate.arenaId !== undefined)).toHaveLength(0);
  });
  it("limits mandatory two-enemy combat rooms to arcade and factory", () => {
    expect(WORLDS.map(world => world.mechanics?.gates.filter(gate => gate.arenaId !== undefined).length)).toEqual([0, 1, 0, 1, 0]);
    for (const world of WORLDS) expect(createSim(world).enemies).toHaveLength(4);
  });
  it("keeps every laser off window at least 22 steps and warns for 18", () => {
    for (const world of WORLDS) for (const beam of world.mechanics?.lasers ?? []) {
      expect(beam.period - beam.on - beam.warning).toBeGreaterThanOrEqual(22);
      expect(beam.warning).toBe(18);
    }
  });
  it("has exact active, safe and warning laser boundaries", () => {
    expect(laserPhase(laser, 59)).toBe("on");
    expect(laserPhase(laser, 60)).toBe("off");
    expect(laserPhase(laser, 101)).toBe("off");
    expect(laserPhase(laser, 102)).toBe("warning");
    expect(laserPhase(laser, 119)).toBe("warning");
    expect(laserPhase(laser, 120)).toBe("on");
  });
  it("kills on active beams, but not on their warnings", () => {
    const level = arena();
    level.mechanics?.lasers.push(laser);
    expect(stageHits(level, { x: 60, y: 222, w: 10, h: 18 }, 10)).toBe(true);
    expect(stageHits(level, { x: 60, y: 222, w: 10, h: 18 }, 110)).toBe(false);
  });
  it("does not allow a dash to tunnel through a 1px active beam", () => {
    const level = arena(); level.mechanics?.lasers.push({ ...laser, w: 1 });
    const s = createSim(level); s.player.x = 48 * SUB; s.player.y = 222 * SUB;
    step(level, s, IN_RIGHT | IN_DASH);
    expect(s.deaths).toBe(1); expect(s.finished).toBe(false);
  });
  it("allows crossing a warning beam without damage", () => {
    const level = arena(); level.mechanics?.lasers.push(laser);
    const s = createSim(level); s.frame = 105; s.player.x = 48 * SUB; s.player.y = 222 * SUB;
    step(level, s, IN_RIGHT | IN_DASH);
    expect(s.deaths).toBe(0);
  });
  it("requires physically reaching a button and pressing up or attack", () => {
    const level = arena(); const s = createSim(level);
    step(level, s, IN_UP); expect(s.switchMask).toBe(0);
    s.player.x = 67 * SUB; s.player.y = 222 * SUB;
    step(level, s, 0); expect(s.switchMask).toBe(0);
    step(level, s, IN_UP); expect(s.switchMask).toBe(1); expect(s.events & EV_SWITCH).toBe(EV_SWITCH);
    const other = createSim(level); other.player.x = 67 * SUB; other.player.y = 222 * SUB;
    step(level, other, IN_ATTACK); expect(other.switchMask).toBe(1);
  });
  it("makes closed gates solid for physics and removes them when opened", () => {
    const level = arena();
    expect(collisionLevel(level, 0).tiles[14]?.[6]).toBe("#");
    expect(collisionLevel(level, 1).tiles[14]?.[6]).toBe(".");
    expect(level.tiles[14]?.[6]).toBe(".");
    const s = createSim(level); s.player.x = 85 * SUB; s.player.y = 222 * SUB;
    for (let i = 0; i < 15; i++) step(level, s, IN_RIGHT);
    expect(s.player.x / SUB).toBeLessThan(87);
    s.switchMask = 1;
    for (let i = 0; i < 15; i++) step(level, s, IN_RIGHT);
    expect(s.player.x / SUB).toBeGreaterThan(112);
  });
  it("requires every bit for a multi-button gate", () => {
    const gate = { x: 0, y: 0, w: 16, h: 32, requires: 3 };
    expect(gateOpen(gate, 1)).toBe(false); expect(gateOpen(gate, 2)).toBe(false); expect(gateOpen(gate, 3)).toBe(true);
  });
  it("restores checkpoint button progress instead of allowing suicide shortcuts", () => {
    const level = arena(); const s = createSim(level);
    s.switchMask = 3; s.checkpointSwitchMask = 1; s.deadTimer = 1;
    step(level, s, 0); expect(s.switchMask).toBe(1);
  });
  it("records newly opened buttons in the checkpoint snapshot", () => {
    const level = arena();
    const row = level.tiles[14]; if (!row) throw new Error("row");
    level.tiles[14] = row.slice(0, 4) + "C" + row.slice(5);
    const s = createSim(level); s.player.x = 67 * SUB; s.player.y = 222 * SUB;
    step(level, s, IN_UP);
    expect(s.switchMask).toBe(1); expect(s.checkpointSwitchMask).toBe(1);
  });
  it("does not finish until all mandatory buttons were pressed", () => {
    const level = arena(); const row = level.tiles[14]; if (!row) throw new Error("row");
    level.tiles[14] = row.slice(0, 2) + "G" + row.slice(3);
    const s = createSim(level); step(level, s, 0); expect(s.finished).toBe(false);
    s.switchMask = 1; step(level, s, 0); expect(s.finished).toBe(true);
  });
  it("moves saws along a deterministic integer ping-pong track", () => {
    const saw = { x: 0, y: 20, endX: 100, endY: 60, radius: 8, period: 120, offset: 0 };
    expect(sawPosition(saw, 0)).toEqual({ x: 0, y: 20 });
    expect(sawPosition(saw, 30)).toEqual({ x: 50, y: 40 });
    expect(sawPosition(saw, 60)).toEqual({ x: 100, y: 60 });
    expect(sawPosition(saw, 90)).toEqual({ x: 50, y: 40 });
    expect(sawPosition(saw, 120)).toEqual({ x: 0, y: 20 });
  });
  it("checks the actual saw circle instead of a square outside its teeth", () => {
    const level = arena(); level.mechanics?.saws.push({ x: 60, y: 60, endX: 60, endY: 60, radius: 8, period: 120, offset: 0 });
    expect(stageHits(level, { x: 60, y: 60, w: 1, h: 1 }, 0)).toBe(true);
    expect(stageHits(level, { x: 67, y: 67, w: 1, h: 1 }, 0)).toBe(false);
  });
  it("includes button progress and checkpoint progress in replay hashes", () => {
    const s = createSim(arena()); const initial = hashState(s);
    s.switchMask = 1; expect(hashState(s)).not.toBe(initial);
    const opened = hashState(s); s.checkpointSwitchMask = 1; expect(hashState(s)).not.toBe(opened);
  });
});