import { describe, expect, it } from "vitest";
import { WORLDS } from "../game/level";
import { verifySegment } from "../game/run";
import { decodeRLE } from "../game/recorder";
import { createSim, step, EV_WALLJUMP } from "../game/sim";
import world1 from "./fixtures/world-1-replay.json";
import world2 from "./fixtures/world-2-replay.json";
import world3 from "./fixtures/world-3-replay.json";
import world4 from "./fixtures/world-4-replay.json";
import world5 from "./fixtures/world-5-replay.json";

const recordings = [world1, world2, world3, world4, world5];

describe("complete challenge routes", () => {
  for (const [index, recording] of recordings.entries()) {
    it(`finishes world ${index + 1} through every mandatory switch without deaths and reproduces its exact hash`, () => {
      const world = WORLDS[index];
      if (!world) throw new Error("Missing world");
      const verified = verifySegment(world, recording, index);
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
      for (const input of decodeRLE(recording.inputRle)) {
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
        for (const input of decodeRLE(recording.inputRle)) {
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
        for (const input of decodeRLE(recording.inputRle)) step(world, state, input);
        expect(state.combatMask).toBe(1);
        expect(state.enemies.filter(enemy => enemy.arenaId === 0 && enemy.state === "dead")).toHaveLength(2);
        expect(state.finished).toBe(true);
      });
    }
  }
});
