import { describe, expect, it } from "vitest";
import { WORLDS, type Level } from "../game/level";
import { StageAudio } from "../game/stageAudio";
import { createSim, EV_PHASE, hashState, step, SUB, PW, PH } from "../game/sim";

function desert(): Level {
  const level = WORLDS[0];
  if (!level) throw new Error("Missing desert");
  return level;
}

describe("local stage audio", () => {
  it("keeps distant platform cycles silent at the desert spawn without changing replay state", () => {
    const level = desert();
    const state = createSim(level);
    const cues = new StageAudio();
    let globalChanges = 0;
    let sounds = 0;
    for (let frame = 0; frame < 240; frame++) {
      step(level, state, 0);
      if (state.events & EV_PHASE) globalChanges++;
      const before = hashState(state);
      const cue = cues.sample(level, state.frame, { x: state.player.x / SUB + PW / 2, y: state.player.y / SUB + PH / 2 });
      if (cue.phase || cue.plume) sounds++;
      expect(hashState(state)).toBe(before);
    }
    expect(globalChanges).toBeGreaterThan(20);
    expect(sounds).toBe(0);
  });

  it("plays nearby transitions once and spaces dense platform waves by at least 30 steps", () => {
    const level = desert();
    const platform = level.mechanics?.platforms?.find(p => p.phase?.offset === 10);
    if (!platform) throw new Error("Missing wave platform");
    const cues = new StageAudio();
    const frames: number[] = [];
    for (let frame = 1; frame <= 240; frame++) {
      if (cues.sample(level, frame, platform).phase) frames.push(frame);
      expect(cues.sample(level, frame, platform).phase).toBe(false);
    }
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.length).toBeLessThanOrEqual(8);
    for (let i = 1; i < frames.length; i++) {
      const current = frames[i];
      const previous = frames[i - 1];
      if (current === undefined || previous === undefined) throw new Error("Missing cue");
      expect(current - previous).toBeGreaterThanOrEqual(30);
    }
    const first = frames[0];
    if (first === undefined) throw new Error("Missing cue");
    expect(cues.sample(level, first, platform).phase).toBe(true);
  });

  it("only plays a nearby plume when its warning starts, not when entering or staying in it", () => {
    const level: Level = { ...desert(), mechanics: {
      platforms: [], saws: [], switches: [], gates: [],
      lasers: [{ x: 500, y: 100, w: 4, h: 50, period: 120, on: 60, warning: 20, offset: 0, style: "plume" }],
    } };
    const cues = new StageAudio();
    expect(cues.sample(level, 100, { x: 0, y: 100 }).plume).toBe(false);
    expect(cues.sample(level, 101, { x: 500, y: 100 }).plume).toBe(false);
    expect(cues.sample(level, 220, { x: 500, y: 100 }).plume).toBe(true);
    expect(cues.sample(level, 221, { x: 500, y: 100 }).plume).toBe(false);
  });
});