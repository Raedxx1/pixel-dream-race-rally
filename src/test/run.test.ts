import { describe, expect, it } from "vitest";

import { IN_RIGHT } from "@/game/input";
import { WORLDS, type Level } from "@/game/level";
import { encodeRLE } from "@/game/recorder";
import { chooseChest, createSim, hashState, step } from "@/game/sim";
import { assertCurrentGameVersion, MAX_LEVEL_FRAMES, verifySegment, verifySpeedrun } from "@/game/run";

const tinyGoal: Level = {
  id: "tiny",
  name: "اختبار",
  theme: "desert",
  width: 8,
  height: 6,
  tiles: ["........", "........", "..G.....", "........", "########", "########"],
  startX: 2,
  startY: 2,
  signs: [],
  enemies: [],
};

function runFrames(level: Level, frames: number[]) {
  const state = createSim(level);
  for (const input of frames) step(level, state, input);
  return state;
}

describe("official run verification", () => {
  it("rejects version 15 recordings: the campaign now ends with the final boss", () => {
    expect(() => assertCurrentGameVersion("14")).toThrow("تغيّرت قواعد اللعبة");
    expect(() => assertCurrentGameVersion("16")).toThrow("تغيّرت قواعد اللعبة");
    expect(() => assertCurrentGameVersion("18")).toThrow();
    expect(() => assertCurrentGameVersion("19")).not.toThrow();
  });
  it("derives the segment time and deaths from the replay, not client claims", () => {
    const frames = [0];
    const finalState = runFrames(tinyGoal, frames);
    expect(finalState.finished).toBe(true);
    const result = verifySegment(
      tinyGoal,
      { levelId: "tiny", inputRle: encodeRLE(frames), finalHash: hashState(finalState), picks: [], exitPick: [] },
      0,
    );
    expect(result.finishFrame).toBe(1);
    expect(result.deaths).toBe(0);
  });

  it("rejects a replay that stops before reaching the goal", () => {
    const level = WORLDS[0]!;
    const frames = Array.from({ length: 20 }, () => IN_RIGHT);
    const finalState = runFrames(level, frames);
    expect(finalState.finished).toBe(false);
    expect(() =>
      verifySegment(
        level,
        { levelId: level.id, inputRle: encodeRLE(frames), finalHash: hashState(finalState), picks: [], exitPick: [] },
        0,
      ),
    ).toThrow("المرحلة لم تُنهَ");
  });

  it("requires all five official worlds in order", () => {
    expect(() => verifySpeedrun([])).toThrow("المراحل الخمس");
  });

  it("accepts a valid exit card and includes it in the verified loadout", () => {
    const level = { ...tinyGoal, id: "w1" };
    const state = createSim(level);
    step(level, state, 0);
    expect(state.pendingOffer).toHaveLength(3);
    chooseChest(state, 0);
    const result = verifySegment(level, { levelId: "w1", inputRle: [0, 1], finalHash: hashState(state), picks: [], exitPick: [0] }, 0);
    expect(result.loadout.reduce((sum, count) => sum + count, 0)).toBe(1);
  });

  it("rejects missing, extra and unoffered exit picks", () => {
    const level = { ...tinyGoal, id: "w1" };
    const state = createSim(level);
    step(level, state, 0);
    const base = { levelId: "w1", inputRle: [0, 1], finalHash: hashState(state), picks: [] };
    expect(() => verifySegment(level, { ...base, exitPick: [] }, 0)).toThrow("ناقص");
    expect(() => verifySegment(level, { ...base, exitPick: [0, 1] }, 0)).toThrow();
    expect(() => verifySegment(level, { ...base, exitPick: [4] }, 0)).toThrow("غير معروض");
    chooseChest(state, 0);
    expect(() => verifySegment(level, { ...base, finalHash: hashState(state), picks: [[0]], exitPick: [0] }, 0)).toThrow("زائد");
  });

  it("rejects input logs beyond the ten-minute world limit", () => {
    const level = WORLDS[0]!;
    expect(() =>
      verifySegment(
        level,
        { levelId: level.id, inputRle: [0, MAX_LEVEL_FRAMES + 1], finalHash: "unused", picks: [], exitPick: [] },
        0,
      ),
    ).toThrow("تجاوزت الحد");
  });
});

import { MAX_FINALE_FRAMES, decodeCheckedRle } from "@/game/run";
describe("final boss time limit", () => {
  it("allows the finale twenty minutes but ordinary worlds only ten", () => {
    expect(() => decodeCheckedRle([0, MAX_LEVEL_FRAMES + 1])).toThrow("مدة المرحلة");
    expect(decodeCheckedRle([0, MAX_LEVEL_FRAMES + 1], MAX_FINALE_FRAMES)).toHaveLength(MAX_LEVEL_FRAMES + 1);
    expect(() => decodeCheckedRle([0, MAX_FINALE_FRAMES + 1], MAX_FINALE_FRAMES)).toThrow("مدة المرحلة");
  });
});
