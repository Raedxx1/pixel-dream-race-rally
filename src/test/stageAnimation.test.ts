import { describe, expect, it } from "vitest";
import { WORLDS } from "../game/level";
import { StageAnimation } from "../game/stageAnimation";
import { createSim, hashState } from "../game/sim";

describe("cosmetic stage history", () => {
  it("tracks activation without changing gameplay state", () => {
    const level = WORLDS[3];
    if (!level) throw new Error("Missing world");
    const state = createSim(level);
    const hash = hashState(state);
    const animation = new StageAnimation();
    animation.sample(level, 100, 0);
    animation.sample(level, 101, 1);
    expect(animation.age(0, 101)).toBe(0);
    animation.sample(level, 107, 1);
    expect(animation.age(0, 107)).toBe(6);
    expect(hashState(state)).toBe(hash);
  });
  it("clears activation on checkpoint rollback and replay restart", () => {
    const level = WORLDS[3];
    if (!level) throw new Error("Missing world");
    const animation = new StageAnimation();
    animation.sample(level, 20, 0);
    animation.sample(level, 21, 1);
    animation.sample(level, 22, 0);
    expect(animation.age(0, 22)).toBe(1000);
    animation.sample(level, 23, 1);
    expect(animation.age(0, 23)).toBe(0);
    animation.sample(level, 0, 0);
    expect(animation.age(0, 0)).toBe(1000);
  });
});