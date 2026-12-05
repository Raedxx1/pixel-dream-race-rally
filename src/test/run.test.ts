import { describe, expect, it } from "vitest";

import { IN_RIGHT } from "@/game/input";
import { WORLDS, type Level } from "@/game/level";
import { encodeRLE } from "@/game/recorder";
import { createSim, hashState, step } from "@/game/sim";
import { MAX_LEVEL_FRAMES, verifySegment, verifySpeedrun } from "@/game/run";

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
  it("derives the segment time and deaths from the replay, not client claims", () => {
    const frames = [0];
    const finalState = runFrames(tinyGoal, frames);
    expect(finalState.finished).toBe(true);
    const result = verifySegment(
      tinyGoal,
      { levelId: "tiny", inputRle: encodeRLE(frames), finalHash: hashState(finalState) },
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
        { levelId: level.id, inputRle: encodeRLE(frames), finalHash: hashState(finalState) },
        0,
      ),
    ).toThrow("المرحلة لم تُنهَ");
  });

  it("requires all five official worlds in order", () => {
    expect(() => verifySpeedrun([])).toThrow("المراحل الخمس");
  });

  it("rejects input logs beyond the ten-minute world limit", () => {
    const level = WORLDS[0]!;
    expect(() =>
      verifySegment(
        level,
        { levelId: level.id, inputRle: [0, MAX_LEVEL_FRAMES + 1], finalHash: "unused" },
        0,
      ),
    ).toThrow("تجاوزت الحد");
  });
});
