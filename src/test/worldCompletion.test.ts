import { describe, expect, it } from "vitest";
import { CAMPAIGN_LEVELS, WORLDS } from "../game/level";
import { verifySegment } from "../game/run";
import { decodeRLE } from "../game/recorder";
import { chooseChest, createSim, hashState, step } from "../game/sim";
import world1 from "./fixtures/world-1-replay.json";

 describe("complete authored routes", () => {
  it("verifies the generated world-one replay without deaths and with its exit pick", () => {
    const verified = verifySegment(WORLDS[0]!, world1, 0);
    expect(verified.deaths).toBe(0);
    expect(verified.finishFrame).toBe(world1.inputRle.reduce((sum, value, index) => index % 2 ? sum + value : sum, 0));
    expect(verified.exitPick).toEqual([0]);
  });

  it("rejects a missing exit pick in the new world-one replay", () => {
    expect(() => verifySegment(WORLDS[0]!, { ...world1, exitPick: [] }, 0)).toThrow("ناقص");
  });

  it("reproduces the exact state from every recorded input", () => {
    const state = createSim(WORLDS[0]!);
    let pickCursor = 0;
    for (const input of decodeRLE(world1.inputRle)) {
      if (state.pendingChest >= 0) for (const pick of world1.picks[pickCursor++] ?? []) chooseChest(state, pick);
      step(WORLDS[0]!, state, input);
    }
    for (const pick of world1.exitPick) chooseChest(state, pick);
    expect(state.finished).toBe(true);
    expect(hashState(state)).toBe(world1.finalHash);
  });

  it("keeps the other worlds available for individual practice and deterministic replay testing", () => {
    expect(CAMPAIGN_LEVELS.map(level => level.id)).toEqual(["w1", "w2", "khashmrita", "w3", "w4", "solatri", "w5", "xdream_dark"]);
    for (const world of WORLDS.slice(1)) {
      const a = createSim(world);
      const b = createSim(world);
      for (let frame = 0; frame < 240; frame++) {
        const input = frame % 40 < 8 ? 2 | 1 : 2;
        step(world, a, input);
        step(world, b, input);
      }
      expect(hashState(a)).toBe(hashState(b));
    }
  });
});
