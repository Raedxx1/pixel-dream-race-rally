import { describe, expect, it } from "vitest";
import { IN_ATTACK, IN_DOWN } from "../game/input";
import type { Level } from "../game/level";
import {
  createSim,
  step,
  SUB,
  enemyPunchBox,
  enemyMuzzle,
  hashState,
  EV_SHOT_BREAK,
  type Enemy,
  type EnemyState,
} from "../game/sim";
import { assertCurrentGameVersion, GAME_VERSION } from "../game/run";

const arena: Level = {
  id: "combat",
  name: "اختبار",
  theme: "factory",
  width: 40,
  height: 18,
  tiles: Array.from({ length: 18 }, (_, y) => (y >= 15 ? "#" : ".").repeat(40)),
  startX: 2,
  startY: 14,
  signs: [],
  enemies: [],
};

function setup(kind: "brute" | "flyer" = "brute", state: EnemyState = "windup") {
  const s = createSim(arena);
  const e: Enemy = {
    kind,
    state,
    x: 160 * SUB,
    y: (kind === "brute" ? 214 : 170) * SUB,
    w: 24,
    h: kind === "brute" ? 26 : 20,
    minX: 160 * SUB,
    maxX: 184 * SUB,
    baseY: 170 * SUB,
    facing: 1,
    timer: 0,
    cooldown: 0,
    aimX: 240 * SUB,
    aimY: 231 * SUB,
  };
  Object.assign(s.player, { x: 194 * SUB, y: 222 * SUB, onGround: true });
  s.enemies = [e];
  return { s, e };
}

describe("enemy attack mechanics", () => {
  it("gives the guard 30 warning steps before its 8-step active punch", () => {
    const { s, e } = setup();
    for (let i = 0; i < 29; i++) step(arena, s, 0);
    expect(e.state).toBe("windup");
    expect(s.deaths).toBe(0);
    step(arena, s, 0);
    expect(e.state).toBe("punch");
    expect(s.deaths).toBe(0);
    step(arena, s, 0);
    expect(s.deaths).toBe(0); // the fist is still extending toward this distance
    step(arena, s, 0);
    expect(s.deaths).toBe(1);
    e.timer = 8;
    expect(enemyPunchBox(e)).not.toBeNull();
    e.timer = 9;
    expect(enemyPunchBox(e)).toBeNull();
  });
  it("locks the guard direction for the final 10 warning steps", () => {
    const { s, e } = setup();
    e.timer = 19;
    s.player.x = 130 * SUB;
    step(arena, s, 0);
    expect(e.facing).toBe(1);
    e.timer = 10;
    step(arena, s, 0);
    expect(e.facing).toBe(-1);
  });
  it("lets crouch duck below the guard's high punch", () => {
    const { s, e } = setup("brute", "punch");
    for (let i = 0; i < 8; i++) step(arena, s, IN_DOWN);
    expect(e.timer).toBe(8);
    expect(s.deaths).toBe(0);
    expect(s.player.crouched).toBe(true);
  });
  it("leaves a 30-step recovery window without contact damage", () => {
    const { s, e } = setup("brute", "recover");
    e.cooldown = 42;
    s.player.x = 168 * SUB;
    for (let i = 0; i < 29; i++) step(arena, s, 0);
    expect(e.state).toBe("recover");
    expect(s.deaths).toBe(0);
    s.player.x = 220 * SUB;
    step(arena, s, 0);
    expect(e.state).toBe("patrol");
  });
  it("prevents the guard punch from hitting through terrain", () => {
    const { s } = setup("brute", "punch");
    s.player.x = 201 * SUB;
    const tiles = [...arena.tiles];
    tiles[13] = ".".repeat(12) + "#" + ".".repeat(27);
    step({ ...arena, tiles }, s, 0);
    expect(s.deaths).toBe(0);
  });
  it("uses mirrored 24px full reach for the visible warning", () => {
    const { e } = setup();
    expect(enemyPunchBox(e, true)).toEqual({ x: 181, y: 222, w: 24, h: 8 });
    e.facing = -1;
    expect(enemyPunchBox(e, true)).toEqual({ x: 139, y: 222, w: 24, h: 8 });
  });
  it("charges the drone for 48 steps and freezes aim in the last 12", () => {
    const { s, e } = setup("flyer", "charge");
    e.timer = 34;
    step(arena, s, 0);
    expect(e.aimX).toBe(199 * SUB);
    s.player.x = 300 * SUB;
    for (let i = 0; i < 12; i++) step(arena, s, 0);
    expect(e.timer).toBe(47);
    expect(e.aimX).toBe(199 * SUB);
    expect(s.shots).toHaveLength(0);
    step(arena, s, 0);
    expect(e.state).toBe("throw");
    expect(s.shots).toHaveLength(1);
    const shot = s.shots[0];
    if (!shot) throw new Error("Missing shot");
    expect(Math.hypot(shot.vx, shot.vy)).toBeGreaterThan(478);
    expect(Math.hypot(shot.vx, shot.vy)).toBeLessThanOrEqual(480);
    expect(shot.vy).toBeGreaterThan(0);
  });
  it("does not shoot a locked target behind a solid wall", () => {
    const { s, e } = setup("flyer", "charge");
    e.timer = 47;
    const tiles = arena.tiles.map((row, y) =>
      y < 15 ? row.slice(0, 12) + "#" + row.slice(13) : row,
    );
    step({ ...arena, tiles }, s, 0);
    expect(e.state).toBe("throw");
    expect(s.shots).toHaveLength(0);
  });
  it("sweeps projectiles so even fast shots cannot skip a wall", () => {
    const { s } = setup();
    s.enemies = [];
    s.player.x = 300 * SUB;
    s.shots = [{ x: 188 * SUB, y: 230 * SUB, vx: 30 * SUB, vy: 0, life: 100 }];
    const tiles = [...arena.tiles];
    tiles[14] = ".".repeat(12) + "#" + ".".repeat(27);
    step({ ...arena, tiles }, s, 0);
    expect(s.shots).toHaveLength(0);
    expect(s.events & EV_SHOT_BREAK).toBe(EV_SHOT_BREAK);
  });
  it("allows parrying a projectile on a later active attack step", () => {
    const { s } = setup();
    s.enemies = [];
    step(arena, s, IN_ATTACK);
    step(arena, s, 0);
    step(arena, s, 0);
    expect(s.player.attackHit).toBe(true);
    s.shots = [{ x: 222 * SUB, y: 230 * SUB, vx: -480, vy: 0, life: 100 }];
    step(arena, s, 0);
    expect(s.shots).toHaveLength(0);
    expect(s.deaths).toBe(0);
    expect(s.events & EV_SHOT_BREAK).toBe(EV_SHOT_BREAK);
  });
  it("includes locked aim in the replay hash", () => {
    const { s, e } = setup("flyer", "charge");
    const hash = hashState(s);
    e.aimX += SUB;
    expect(hashState(s)).not.toBe(hash);
    expect(enemyMuzzle(e)).toEqual({ x: 182 * SUB, y: 185 * SUB });
  });
  it("rejects old recording versions without changing approved results", () => {
    expect(GAME_VERSION).toBe("19");
    expect(() => assertCurrentGameVersion("1")).toThrow();
    expect(() => assertCurrentGameVersion("2")).toThrow();
    expect(() => assertCurrentGameVersion("3")).toThrow();
    expect(() => assertCurrentGameVersion("4")).toThrow();
    expect(() => assertCurrentGameVersion("5")).toThrow();
    expect(() => assertCurrentGameVersion("6")).toThrow();
    expect(() => assertCurrentGameVersion("7")).toThrow();
    expect(() => assertCurrentGameVersion("8")).toThrow();
    expect(() => assertCurrentGameVersion("9")).toThrow();
    expect(() => assertCurrentGameVersion("10")).toThrow();
    expect(() => assertCurrentGameVersion("11")).toThrow();
    expect(() => assertCurrentGameVersion("12")).toThrow();
    expect(() => assertCurrentGameVersion("13")).toThrow();
    expect(() => assertCurrentGameVersion("14")).toThrow();
    expect(() => assertCurrentGameVersion("15")).toThrow();
    expect(() => assertCurrentGameVersion("18")).toThrow();
    expect(() => assertCurrentGameVersion("19")).not.toThrow();
  });
});
