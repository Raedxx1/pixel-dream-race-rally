import { describe, expect, it } from "vitest";
import { Builder, CAMPAIGN_LEVELS, TILE, WORLDS, tileAt, type Level } from "../game/level";
import { IN_DASH, IN_JUMP, IN_RIGHT } from "../game/input";
import { activePlatformMask, laserPhase, platformPhase, platformPosition, platformSolid, stageHits, type Platform } from "../game/stageMechanics";
import { EV_SPRING, SUB, createSim, hashState, step } from "../game/sim";
import { addCard, cardIndex, emptyLoadout } from "../game/cards";

function platformLevel(platforms: Platform[]): Level {
  const tiles = Array.from({ length: 14 }, (_, y) => y >= 12 ? "#".repeat(40) : ".".repeat(40));
  return {
    id: "platform-test", name: "اختبار المنصات", theme: "factory", width: 40, height: 14, tiles,
    startX: 6, startY: 7, signs: [], enemies: [], difficulty: 1,
    mechanics: { lasers: [], saws: [], switches: [], gates: [], platforms },
  };
}

function run(level: Level, frames: number[]) {
  const state = createSim(level);
  for (const input of frames) step(level, state, input);
  return state;
}

describe("authored campaign structure", () => {
  it("keeps ids, order, metadata and distinct signatures", () => {
    expect(CAMPAIGN_LEVELS.map(level => level.id)).toEqual(["w1", "w2", "khashmrita", "w3", "w4", "solatri", "w5", "xdream_dark"]);
    expect(WORLDS.map(level => level.playStyle)).toEqual(["أطلال النبض", "ساحات القتال", "غابة وحبال", "مفاعل الحمم", "جزر الزنبرك"]);
    expect(WORLDS.map(level => level.difficulty)).toEqual([1, 2, 3, 4, 5]);
    expect(WORLDS.map(level => level.mechanics?.gates.filter(gate => gate.arenaId !== undefined).length)).toEqual([0, 5, 0, 0, 0]);
    expect(WORLDS[0]?.mechanics?.platforms?.length).toBeGreaterThanOrEqual(29);
    expect(WORLDS[2]?.mechanics?.ziplines?.length).toBe(10);
    expect(WORLDS[3]?.tiles.join("")).toContain("L");
    expect(WORLDS[4]?.tiles.join("")).toContain("S");
  });

  it("builds complete maps with supported checkpoints and every authored enemy", () => {
    for (const world of WORLDS) {
      expect(world.width).toBeLessThan(1024);
      expect(world.tiles.join("").match(/G/g)).toHaveLength(1);
      expect(createSim(world).enemies).toHaveLength(world.enemies.length);
      for (let ty = 0; ty < world.height; ty++) for (let tx = 0; tx < world.width; tx++) {
        if (tileAt(world, tx, ty) === "C") expect(tileAt(world, tx, ty + 1)).toBe("#");
      }
    }
  });

  it("keeps hazards and enemies away from starts and checkpoints", () => {
    for (const world of WORLDS) {
      const safe: [number, number][] = [[world.startX, world.startY]];
      const hazards: [number, number][] = [];
      for (let ty = 0; ty < world.height; ty++) for (let tx = 0; tx < world.width; tx++) {
        const tile = tileAt(world, tx, ty);
        if (tile === "C") safe.push([tx, ty]);
        if (tile === "^" || tile === "L") hazards.push([tx, ty]);
      }
      for (const [x, y] of safe) {
        expect(hazards.some(([hx, hy]) => Math.abs(hx - x) <= 4 && Math.abs(hy - y) <= 4), `${world.id} hazard near ${x},${y}`).toBe(false);
        expect(world.enemies.some(enemy => Math.abs(enemy.tx - x) <= 4 && Math.abs(enemy.ty - y) <= 4), `${world.id} enemy near ${x},${y}`).toBe(false);
      }
    }
  });

  it("uses the requested world restrictions", () => {
    expect(WORLDS[0]?.mechanics?.lasers).toHaveLength(0);
    expect(WORLDS[0]?.mechanics?.ziplines).toHaveLength(0);
    expect(WORLDS[0]?.tiles.join("")).not.toContain("S");
    expect(WORLDS[1]?.enemies).toHaveLength(22);
    expect(WORLDS[1]?.mechanics?.platforms).toHaveLength(0);
    expect(WORLDS[2]?.mechanics?.platforms).toHaveLength(0);
    expect(WORLDS[3]?.mechanics?.platforms?.every(platform => platform.w >= 3 * TILE)).toBe(true);
    expect(WORLDS[4]?.mechanics?.ziplines).toHaveLength(0);
    expect(WORLDS[4]?.height).toBeGreaterThanOrEqual(32);
  });
});

describe("builder guards and deterministic primitives", () => {
  it("rejects impossible gaps, grooves and fast lifts", () => {
    expect(() => new Builder().gap(5)).toThrow("limits");
    expect(() => new Builder().dashGap(8)).toThrow("limits");
    expect(() => new Builder().phaseRun(3, 4, 7)).toThrow("groove");
    expect(() => new Builder().movingPlatform(2, 10, 8, 10, 10)).toThrow("unfair");
  });

  it("moves platforms with integer ping-pong and end holds", () => {
    const level = platformLevel([{ x: 64, y: 128, w: 48, h: 8, path: { endX: 96, endY: 128, period: 104, hold: 20, offset: 0 } }]);
    const platform = level.mechanics!.platforms![0]!;
    expect(platformPosition(platform, 0)).toEqual({ x: 64, y: 128 });
    expect(platformPosition(platform, 19)).toEqual({ x: 64, y: 128 });
    expect(platformPosition(platform, 52)).toEqual({ x: 96, y: 128 });
    expect(platformPosition(platform, 71)).toEqual({ x: 96, y: 128 });
    expect(platformPosition(platform, 104)).toEqual({ x: 64, y: 128 });
  });

  it("carries a rider and refreshes ground abilities", () => {
    const level = platformLevel([{ x: 64, y: 128, w: 48, h: 8, path: { endX: 96, endY: 128, period: 104, hold: 20, offset: 0 } }]);
    const state = createSim(level);
    const startX = state.player.x;
    for (let i = 0; i < 30; i++) step(level, state, 0);
    expect(state.player.x).toBeGreaterThan(startX);
    expect(state.player.onGround).toBe(true);
    expect(state.player.dashAvailable).toBe(true);
    expect(state.player.bombAvailable).toBe(true);
    expect(state.platform).toBe(0);
  });

  it("allows upward passage and lands only from above", () => {
    const level = platformLevel([{ x: 64, y: 112, w: 48, h: 8 }]);
    const state = createSim(level);
    state.player.x = 70 * SUB;
    state.player.y = 120 * SUB;
    state.player.vy = -500;
    step(level, state, 0);
    expect(state.player.y).toBeLessThan(120 * SUB);
    expect(state.platform).toBe(-1);
  });

  it("keeps warning platforms solid and turns them off on the exact frame", () => {
    const platform = { x: 64, y: 128, w: 48, h: 8, phase: { period: 120, on: 60, warning: 18, offset: 0 } };
    expect(platformPhase(platform, 41)).toBe("on");
    expect(platformPhase(platform, 42)).toBe("warning");
    expect(platformSolid(platform, 59)).toBe(true);
    expect(platformSolid(platform, 60)).toBe(false);
    const level = platformLevel([platform]);
    expect(activePlatformMask(level, 59)).toBe(1);
    expect(activePlatformMask(level, 60)).toBe(0);
  });

  it("treats plume collision exactly like its beam", () => {
    const plume = { x: 60, y: 80, w: 4, h: 60, period: 120, on: 60, warning: 18, offset: 0, style: "plume" as const };
    expect(laserPhase(plume, 60)).toBe("off");
    const level = platformLevel([]);
    level.mechanics!.lasers.push(plume);
    expect(stageHits(level, { x: 60, y: 90, w: 10, h: 18 }, 10)).toBe(true);
    expect(stageHits(level, { x: 60, y: 90, w: 10, h: 18 }, 110)).toBe(false);
  });

  it("makes lava lethal through shields and eligible for one fall save", () => {
    const tiles = Array.from({ length: 8 }, (_, y) => y >= 6 ? "#".repeat(12) : ".".repeat(12));
    tiles[5] = `....L${".".repeat(7)}`;
    const level: Level = { id: "lava-test", name: "حمم", theme: "factory", width: 12, height: 8, tiles, startX: 2, startY: 5, signs: [], enemies: [] };
    const shielded = createSim(level, addCard(emptyLoadout(), cardIndex("two_shields")));
    shielded.player.x = 4 * TILE * SUB;
    step(level, shielded, 0);
    expect(shielded.deaths).toBe(1);
    expect(shielded.shields).toBe(2);
    const saved = createSim(level, addCard(emptyLoadout(), cardIndex("fall_save")));
    saved.player.x = 4 * TILE * SUB;
    step(level, saved, 0);
    expect(saved.deaths).toBe(0);
    expect(saved.fallSaveReady).toBe(false);
  });

  it("chains real spring flight and rejects a plain-run skip", () => {
    const world = WORLDS[4]!;
    const bounced = createSim(world);
    let spring = false;
    let highest = bounced.player.y;
    for (let i = 0; i < 120; i++) {
      step(world, bounced, IN_RIGHT);
      spring ||= (bounced.events & EV_SPRING) !== 0;
      highest = Math.min(highest, bounced.player.y);
    }
    expect(spring).toBe(true);
    expect(highest).toBeLessThan((world.startY * TILE - 4 * TILE) * SUB);
    const plain = run(world, Array.from({ length: 60 }, () => IN_RIGHT));
    expect(plain.player.x).toBeLessThan(20 * TILE * SUB);
  });

  it("reproduces identical hashes for every world", () => {
    const frames = Array.from({ length: 240 }, (_, i) => IN_RIGHT | (i % 45 < 8 ? IN_JUMP : 0) | (i % 80 === 20 ? IN_DASH : 0));
    for (const world of WORLDS) expect(hashState(run(world, frames))).toBe(hashState(run(world, frames)));
  });
});
