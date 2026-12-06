import { describe, expect, it } from "vitest";
import { PlayerAnimation } from "../game/playerAnimation";
import { IN_DOWN, IN_RIGHT } from "../game/input";
import { createSim, EV_BOMB, EV_JUMP, EV_LAND, EV_SPRING, EV_WALLJUMP, hashState } from "../game/sim";
import { TEST_ROOM } from "../game/level";

function state() {
  return createSim(TEST_ROOM);
}

describe("cosmetic action selection", () => {
  it("keeps the charged character moving after readiness without advancing charge or changing replay state", () => {
    const s = state(); s.player.charge = 30;
    const animation = new PlayerAnimation();
    const phases = new Set<number>();
    for (let frame = 40; frame < 60; frame += 5) {
      s.frame = frame;
      const before = hashState(s);
      const pose = animation.sample(s);
      expect(pose.st).toBe("charge");
      phases.add(pose.ph);
      expect(s.player.charge).toBe(30);
      expect(hashState(s)).toBe(before);
    }
    expect([...phases]).toEqual([4, 5, 6, 7]);
  });
  it("selects distinct melee, ranged, charge and finisher animations without changing the sim", () => {
    for (const [field, value, pose] of [["attackTimer", 3, "attack"], ["rangedTimer", 12, "ranged"], ["charge", 30, "charge"], ["recoil", 16, "finisher"]] as const) {
      const s = state(); s.player[field] = value;
      const before = hashState(s);
      expect(new PlayerAnimation().sample(s).st).toBe(pose);
      expect(hashState(s)).toBe(before);
    }
  });
  it("uses the rope pose for every skin while attached without changing simulation", () => {
    const s = state(); s.zipline = 0;
    const before = hashState(s);
    expect(new PlayerAnimation().sample(s)).toEqual({ st: "zipline", ph: 0 });
    expect(hashState(s)).toBe(before);
  });
  it("uses the tackle pose for crouch plus dash", () => {
    const s = state();
    Object.assign(s.player, { onGround: true, crouched: true, dashTimer: 8 });
    s.prevInput = IN_DOWN | IN_RIGHT;
    expect(new PlayerAnimation().sample(s).st).toBe("slide");
  });
  it("uses the tackle pose during the existing ground slide", () => {
    const s = state();
    s.player.slideTimer = 20;
    expect(new PlayerAnimation().sample(s).st).toBe("slide");
  });
  it("uses wall sliding only while falling into the contacted wall", () => {
    const s = state();
    Object.assign(s.player, { wallDir: 1, vy: 384, vx: 0 });
    s.prevInput = IN_RIGHT;
    const animation = new PlayerAnimation();
    expect(animation.sample(s).st).toBe("wallslide");
    s.frame++;
    s.prevInput = 0;
    expect(animation.sample(s).st).toBe("fall");
  });
  it.each([[EV_WALLJUMP, "walljump"], [EV_JUMP, "jump"], [EV_BOMB, "doublejump"], [EV_SPRING, "spring"]] as const)("starts event %s at its first phase", (event, pose) => {
    const s = state();
    s.frame = 103;
    s.events = event;
    s.player.vy = -1000;
    const animation = new PlayerAnimation();
    expect(animation.sample(s)).toEqual({ st: pose, ph: 0 });
    s.frame += 4;
    s.events = 0;
    expect(animation.sample(s)).toEqual({ st: pose, ph: 2 });
    s.frame += 20;
    expect(animation.sample(s).st).toBe("air");
  });
  it("plays landing even on the first contact step before onGround updates", () => {
    const s = state();
    s.events = EV_LAND;
    expect(new PlayerAnimation().sample(s)).toEqual({ st: "land", ph: 0 });
  });
  it("crouches without disguising it as running", () => {
    const s = state();
    Object.assign(s.player, { onGround: true, crouched: true, vx: 200 });
    expect(new PlayerAnimation().sample(s).st).toBe("crouch");
  });
  it("brakes after releasing movement at speed", () => {
    const s = state();
    Object.assign(s.player, { onGround: true, vx: 600 });
    s.prevInput = IN_RIGHT;
    const animation = new PlayerAnimation();
    expect(animation.sample(s).st).toBe("run");
    s.frame++;
    s.prevInput = 0;
    s.player.vx = 510;
    expect(animation.sample(s).st).toBe("brake");
  });
  it("does not mutate simulation, and repeated rendering preserves the phase", () => {
    const s = state();
    s.events = EV_WALLJUMP;
    s.player.vy = -1000;
    const before = JSON.stringify(s);
    const hash = hashState(s);
    const animation = new PlayerAnimation();
    const pose = animation.sample(s);
    expect(animation.sample(s)).toEqual(pose);
    expect(JSON.stringify(s)).toBe(before);
    expect(hashState(s)).toBe(hash);
  });
});