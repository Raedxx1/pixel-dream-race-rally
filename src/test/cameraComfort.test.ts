import { describe, expect, it } from "vitest";
import { cameraEase, cameraLookahead, decayCameraShake } from "../game/camera";
import { Renderer } from "../game/render";
import { TEST_ROOM } from "../game/level";
import { createSim, EV_BOMB, EV_DASH } from "../game/sim";

describe("camera comfort", () => {
  it("limits look-ahead to 8 px in calm mode and 16 px otherwise", () => {
    expect(cameraLookahead(1, true)).toBe(8);
    expect(cameraLookahead(-1, true)).toBe(-8);
    expect(cameraLookahead(1, false)).toBe(16);
    expect(cameraLookahead(-1, false)).toBe(-16);
    expect(cameraLookahead(0, false)).toBe(0);
  });

  it("smooths by elapsed time rather than display refresh rate", () => {
    const at60 = cameraEase(1000 / 30, 0.08);
    const at120 = 1 - Math.pow(1 - cameraEase(1000 / 120, 0.08), 4);
    expect(at120).toBeCloseTo(at60, 12);
    expect(cameraEase(0, 0.08)).toBe(0);
  });

  it("decays shake consistently and freezes it while paused", () => {
    expect(decayCameraShake(4, 0)).toBe(4);
    const at60 = decayCameraShake(4, 1000 / 30);
    const at120 = Array.from({ length: 4 }, () => 1000 / 120)
      .reduce((shake, elapsed) => decayCameraShake(shake, elapsed), 4);
    expect(at120).toBeCloseTo(at60, 12);
  });

  it.each([EV_DASH, EV_BOMB])("does not shake the camera for routine movement event %i", (event) => {
    const renderer = new Renderer();
    const state = createSim(TEST_ROOM);
    state.events = event;
    renderer.onEvents(state, false);
    expect(renderer.shake).toBe(0);
  });
});
