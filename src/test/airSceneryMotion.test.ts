import { describe, expect, it, vi } from "vitest";
import { createSim, hashState } from "../game/sim";
import { SOLATRI_TRIAL } from "../game/level";
import { createCinematic } from "../game/bossCinematic";

vi.mock("../game/airRender", () => ({
  drawAirBattle: vi.fn(),
  drawSolatriCinematic: vi.fn(),
}));
vi.mock("../game/airSceneryArt", () => ({
  drawLibertyLandmark: vi.fn(), drawPixelCloud: vi.fn(), drawRainbow: vi.fn(),
  drawTower: vi.fn(), drawUsFlag: vi.fn(), drawWater: vi.fn(),
  FAR_TOWERS: [], MAIN_TOWERS: [], SKYLINE_SPAN: 520,
}));

import { Renderer } from "../game/render";
import { drawAirBattle, drawSolatriCinematic } from "../game/airRender";
import { drawAirScenery } from "../game/airScenery";
import { drawPixelCloud, drawUsFlag } from "../game/airSceneryArt";

describe("Solatri scenery motion", () => {
  it("moves the flag by fractional frame offsets with the skyline and loops without a position jump", () => {
    const ctx = {
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    for (const [frame, expectedX] of [[0, 34], [0.5, 33.6], [650, 34], [650.5, 33.6]]) {
      if (frame === undefined || expectedX === undefined) throw new Error("Missing motion case");
      vi.mocked(drawUsFlag).mockClear();
      drawAirScenery(ctx, 480, 270, frame, "p1", false, false);
      expect(vi.mocked(drawUsFlag).mock.calls[0]?.[5]).toBeCloseTo(expectedX, 8);
    }
  });

  it("waves the flag at fractional frames, including reduced motion, while keeping its hoist anchored", async () => {
    const art = await vi.importActual<typeof import("../game/airSceneryArt")>("../game/airSceneryArt");
    for (const reduced of [false, true]) {
      const fillRect = vi.fn<(x: number, y: number, w: number, h: number) => void>();
      const ctx = { fillRect } as unknown as CanvasRenderingContext2D;
      art.drawUsFlag(ctx, 270, 1, 0, reduced, 33.6);
      const first = fillRect.mock.calls.find(([x, , w]) => x === 73.6 && w === 3)?.[1];
      fillRect.mockClear();
      art.drawUsFlag(ctx, 270, 1, 0.5, reduced, 33.6);
      const next = fillRect.mock.calls.find(([x, , w]) => x === 73.6 && w === 3)?.[1];
      expect(first).toBeDefined();
      expect(next).toBeDefined();
      expect(next).not.toBe(first);
      expect(fillRect.mock.calls.find(([x, , w]) => x === 37.6 && w === 3)?.[1]).toBe(186);
    }
  });

  it("advances with elapsed display time while the replay clock is stopped, without resetting after dialogue", () => {
    const renderer = new Renderer();
    const state = createSim(SOLATRI_TRIAL);
    const before = hashState(state);
    const ctx = {} as CanvasRenderingContext2D;
    renderer.cinematic = createCinematic("intro", "player", false, "solatri");
    renderer.draw(ctx, SOLATRI_TRIAL, state, 1000);
    expect(renderer.sceneryFrame).toBe(60);
    expect(vi.mocked(drawSolatriCinematic).mock.lastCall?.[6]).toBe(60);
    renderer.cinematic = null;
    renderer.draw(ctx, SOLATRI_TRIAL, state, 1000);
    expect(vi.mocked(drawAirBattle).mock.lastCall?.[7]).toBe(120);
    expect(hashState(state)).toBe(before);
  });

  it("freezes scenery during pause and resumes at the same position", () => {
    const renderer = new Renderer();
    const state = createSim(SOLATRI_TRIAL);
    const ctx = {} as CanvasRenderingContext2D;
    renderer.draw(ctx, SOLATRI_TRIAL, state, 1000);
    renderer.draw(ctx, SOLATRI_TRIAL, state, 0);
    expect(renderer.sceneryFrame).toBe(60);
    renderer.draw(ctx, SOLATRI_TRIAL, state, 500);
    expect(renderer.sceneryFrame).toBe(90);
  });

  it("keeps clouds drifting gently with reduced motion in all three phases", () => {
    const ctx = {
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    for (const phase of ["p1", "p2", "p3"] as const) {
      vi.mocked(drawPixelCloud).mockClear();
      drawAirScenery(ctx, 480, 270, 0, phase, false, true);
      const firstX = vi.mocked(drawPixelCloud).mock.calls[0]?.[1];
      vi.mocked(drawPixelCloud).mockClear();
      drawAirScenery(ctx, 480, 270, 300, phase, false, true);
      const laterX = vi.mocked(drawPixelCloud).mock.calls[0]?.[1];
      expect(firstX).toBeDefined();
      expect(laterX).toBeDefined();
      expect(laterX).not.toBe(firstX);
    }
  });
});