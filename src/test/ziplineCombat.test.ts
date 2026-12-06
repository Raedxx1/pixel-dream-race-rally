import { describe, expect, it } from "vitest";
import { IN_JUMP } from "../game/input";
import { WORLDS, type Level } from "../game/level";
import { createSim, step, SUB, hashState, PW } from "../game/sim";
import { gateOpen, collisionLevel, ziplinePoint } from "../game/stageMechanics";

function ropeArena(): Level {
  return { id: "rope", name: "حبل", theme: "sky", width: 24, height: 18,
    tiles: Array.from({ length: 18 }, (_, y) => (y >= 15 ? "#" : ".").repeat(24)),
    startX: 2, startY: 14, signs: [], enemies: [],
    mechanics: { switches: [], gates: [], saws: [], lasers: [], ziplines: [{ x: 32, y: 192, endX: 240, endY: 208, speed: 1536 }] }, };
}

describe("fast rope routes", () => {
  it("attaches when an airborne player reaches the rope and moves six pixels per step", () => {
    const level = ropeArena(); const s = createSim(level);
    s.player.x = 35 * SUB; s.player.y = 198 * SUB;
    step(level, s, 0);
    expect(s.zipline).toBe(0);
    expect(s.player.x).toBe(41 * SUB);
    expect(s.player.vx).toBe(1536);
    const line = level.mechanics?.ziplines?.[0];
    if (!line) throw new Error("Missing rope");
    expect(ziplinePoint(line, 104 * SUB)).toEqual({ x: 136 * SUB, y: 200 * SUB });
  });
  it("jumps off the rope and prevents immediate reattachment", () => {
    const level = ropeArena(); const s = createSim(level);
    s.player.x = 35 * SUB; s.player.y = 198 * SUB;
    step(level, s, 0); step(level, s, IN_JUMP);
    expect(s.zipline).toBe(-1); expect(s.zipCooldown).toBe(20);
    expect(s.player.vy).toBeLessThan(0);
  });
  it("checks actual hazards along the rope instead of teleporting past them", () => {
    const level = ropeArena();
    level.mechanics?.lasers.push({ x: 47, y: 0, w: 1, h: 240, period: 120, on: 60, warning: 18, offset: 0 });
    const s = createSim(level); s.player.x = 35 * SUB; s.player.y = 198 * SUB;
    step(level, s, 0);
    expect(s.deaths).toBe(1);
  });
  it("includes rope and arena progress in replay hashes", () => {
    const s = createSim(ropeArena()); const original = hashState(s);
    s.zipline = 0; expect(hashState(s)).not.toBe(original);
    const attached = hashState(s); s.zipProgress = 1536; expect(hashState(s)).not.toBe(attached);
    const riding = hashState(s); s.combatMask = 1; expect(hashState(s)).not.toBe(riding);
  });
  it("lets every forest rope reach its landing without hitting the wall", () => {
    const world = WORLDS[2];
    if (!world) throw new Error("Missing forest");
    for (const [index, line] of (world.mechanics?.ziplines ?? []).entries()) {
      const s = createSim(world);
      for (const enemy of s.enemies) enemy.state = "dead";
      s.player.x = line.x * SUB - PW * SUB / 2;
      s.player.y = line.y * SUB + 6 * SUB;
      s.player.onGround = false;
      step(world, s, 0);
      expect(s.zipline, `rope ${index + 1} attaches`).toBe(index);
      for (let frame = 0; frame < 120 && s.zipline >= 0 && s.deadTimer === 0; frame++) step(world, s, 0);
      expect(s.deaths, `rope ${index + 1} stays safe`).toBe(0);
      expect(s.zipline, `rope ${index + 1} detaches`).toBe(-1);
      expect(s.zipProgress, `rope ${index + 1} reaches its endpoint`).toBe((line.endX - line.x) * SUB);
    }
  });
});

describe("occasional combat seals", () => {
  it("requires both enemies from that room, not unrelated kills", () => {
    const world = WORLDS[1]; if (!world) throw new Error("Missing arcade");
    const s = createSim(world);
    const room = s.enemies.filter(enemy => enemy.arenaId === 0);
    expect(room).toHaveLength(2);
    const first = room[0]; const second = room[1];
    if (!first || !second) throw new Error("Missing room enemies");
    for (const enemy of s.enemies) if (enemy.arenaId === undefined) enemy.state = "dead";
    s.kills = 10; first.state = "dead";
    step(world, s, 0); expect(s.combatMask).toBe(0);
    second.state = "dead"; step(world, s, 0); expect(s.combatMask).toBe(1);
    const gate = world.mechanics?.gates.find(gate => gate.arenaId === 0);
    if (!gate) throw new Error("Missing seal");
    expect(gateOpen(gate, 1, 0)).toBe(false);
    expect(gateOpen(gate, 1, 1)).toBe(true);
    const tx = Math.floor(gate.x / 16);
    expect(collisionLevel(world, 1, 0).tiles[14]?.[tx]).toBe("#");
    expect(collisionLevel(world, 1, 1).tiles[14]?.[tx]).toBe(".");
  });
  it("rolls back an unsaved room clear on death rather than allowing a suicide shortcut", () => {
    const world = WORLDS[1]; if (!world) throw new Error("Missing arcade");
    const s = createSim(world); s.combatMask = 1; s.checkpointCombatMask = 0; s.deadTimer = 1;
    step(world, s, 0);
    expect(s.combatMask).toBe(0);
    expect(s.enemies.filter(enemy => enemy.arenaId === 0 && enemy.state !== "dead")).toHaveLength(2);
  });
});