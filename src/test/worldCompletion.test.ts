import { describe, expect, it } from "vitest";
import { CAMPAIGN_LEVELS, WORLDS } from "../game/level";
import { verifySegment, verifySpeedrun } from "../game/run";
import { decodeRLE } from "../game/recorder";
import { chooseChest, createSim, step, EV_WALLJUMP } from "../game/sim";
import world1 from "./fixtures/world-1-replay.json";
import world2 from "./fixtures/world-2-replay.json";
import world3 from "./fixtures/world-3-replay.json";
import world4 from "./fixtures/world-4-replay.json";
import world5 from "./fixtures/world-5-replay.json";
import boss from "./fixtures/boss-replay.json";

const recordings = [world1, world2, world3, world4, world5];
const officialRecordings = [world1, world2, boss, world3, world4, world5];
const verifiedCampaign = verifySpeedrun(officialRecordings);

describe("complete challenge routes", () => {
  it("verifies the full official campaign with eight card picks carried between entries", () => {
    const run = verifiedCampaign;
    expect(run.segments.map(segment => segment.levelId)).toEqual(CAMPAIGN_LEVELS.map(level => level.id));
    expect(run.segments.reduce((sum, segment) => sum + segment.picks.length + segment.exitPick.length, 0)).toBe(8);
    expect(run.totalFrames).toBeGreaterThan(0);
    expect(run.deaths).toBe(0);
  });

  it("rejects a missing card pick through full-run verification", () => {
    const invalid = officialRecordings.map(segment => ({ ...segment, picks: segment.picks.map(picks => [...picks]), exitPick: [...segment.exitPick] }));
    invalid[0]!.exitPick = [];
    expect(() => verifySpeedrun(invalid)).toThrow("ناقص");
  });
  it("rejects an extra card pick through full-run verification", () => {
    const invalid = officialRecordings.map(segment => ({ ...segment, picks: segment.picks.map(picks => [...picks]), exitPick: [...segment.exitPick] }));
    invalid[5]!.exitPick = [0];
    expect(() => verifySpeedrun(invalid)).toThrow("زائد");
  });
  it("rejects an unoffered boss card pick through full-run verification", () => {
    const invalid = officialRecordings.map(segment => ({ ...segment, picks: segment.picks.map(picks => [...picks]), exitPick: [...segment.exitPick] }));
    invalid[2]!.exitPick = [0, 5];
    expect(() => verifySpeedrun(invalid)).toThrow("غير معروض");
  });

  for (const [index, recording] of recordings.entries()) {
    it(`finishes world ${index + 1} through every mandatory switch without deaths and reproduces its exact hash`, () => {
      const world = WORLDS[index];
      if (!world) throw new Error("Missing world");
      const campaignIndex = index < 2 ? index : index + 1;
      const initialLoadout = campaignIndex === 0 ? [] : verifiedCampaign.segments[campaignIndex - 1]!.loadout;
      const verified = verifySegment(world, recording, campaignIndex, initialLoadout);
      expect(verified.deaths).toBe(0);
      expect(verified.finishFrame).toBeGreaterThan(0);
      expect(verified.levelId).toBe(`w${index + 1}`);
    });
    it(`uses repeated wall jumps to reach the mandatory switches in world ${index + 1}`, () => {
      const world = WORLDS[index];
      if (!world) throw new Error("Missing world");
      const state = createSim(world);
      let jumps = 0;
      let priorMask = 0;
      let pickCursor = 0;
      for (const input of decodeRLE(recording.inputRle)) {
        if (state.pendingChest >= 0) for (const pick of recording.picks[pickCursor++] ?? []) chooseChest(state, pick);
        step(world, state, input);
        if (state.events & EV_WALLJUMP) jumps++;
        if (state.switchMask !== priorMask) {
          expect(jumps).toBeGreaterThanOrEqual(2);
          priorMask = state.switchMask;
          jumps = 0;
        }
      }
      expect(state.switchMask).toBe((1 << (world.mechanics?.switches.length ?? 0)) - 1);
    });
    if (index === 2 || index === 4) {
      it(`rides every rope in world ${index + 1} rather than skipping its fast route`, () => {
        const world = WORLDS[index];
        if (!world) throw new Error("Missing world");
        const state = createSim(world);
        const ridden = new Set<number>();
        let pickCursor = 0;
        for (const input of decodeRLE(recording.inputRle)) {
          if (state.pendingChest >= 0) for (const pick of recording.picks[pickCursor++] ?? []) chooseChest(state, pick);
          step(world, state, input);
          if (state.zipline >= 0) ridden.add(state.zipline);
        }
        expect(ridden.size).toBe(index === 4 ? 2 : 1);
      });
    }
    if (index === 1 || index === 3) {
      it(`kills both room enemies before passing the combat seal in world ${index + 1}`, () => {
        const world = WORLDS[index];
        if (!world) throw new Error("Missing world");
        const state = createSim(world);
        let pickCursor = 0;
        for (const input of decodeRLE(recording.inputRle)) {
          if (state.pendingChest >= 0) for (const pick of recording.picks[pickCursor++] ?? []) chooseChest(state, pick);
          step(world, state, input);
        }
        expect(state.combatMask).toBe(1);
        expect(state.enemies.filter(enemy => enemy.arenaId === 0 && enemy.state === "dead")).toHaveLength(2);
        expect(state.finished).toBe(true);
      });
    }
  }
});
