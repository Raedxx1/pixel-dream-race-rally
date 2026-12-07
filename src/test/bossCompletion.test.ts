import { describe, expect, it } from "vitest";
import { SOLATRI_TRIAL, KHASHMRITA_TRIAL, WORLDS } from "../game/level";
import { chooseChest, createSim, hashState } from "../game/sim";
import { InputRecorder } from "../game/recorder";
import {
  advanceCinematic,
  canCompleteAfterCinematic,
  createCinematic,
  recordGameplayStep,
} from "../game/bossCinematic";

describe("completion after boss cinematics (shared by practice and speedrun)", () => {
  it("waits for both Solatri reward picks after the outro while keeping the finish clock frozen", () => {
    const state = createSim(SOLATRI_TRIAL);
    if (!state.air) throw new Error("Missing aerial state");
    state.air.boss.phase = "defeated";
    state.finished = true;
    state.finishFrame = state.frame = 1234;
    state.pendingChest = 1;
    state.pendingOffer = [12, 13, 8, 9, 10];
    expect(canCompleteAfterCinematic(state, null, true)).toBe(false);
    chooseChest(state, 0);
    expect(canCompleteAfterCinematic(state, null, true)).toBe(false);
    chooseChest(state, 1);
    expect(canCompleteAfterCinematic(state, null, true)).toBe(true);
    expect(canCompleteAfterCinematic(state, createCinematic("defeat", "اكس دريم", false, "solatri"), true)).toBe(false);
    expect(state.frame).toBe(1234);
    expect(state.finishFrame).toBe(1234);
  });
  it("withholds completion until all five Solatri outro lines (the teaser included) are confirmed", () => {
    const state = createSim(SOLATRI_TRIAL);
    if (!state.air) throw new Error("Missing aerial state");
    state.air.boss.phase = "defeated";
    state.air.boss.hp = 0;
    state.finished = true;
    state.finishFrame = state.frame = 1234;
    const recorder = new InputRecorder();
    const before = hashState(state);
    expect(canCompleteAfterCinematic(state, null, false)).toBe(false);
    let scene = createCinematic("defeat", "اكس دريم", false, "solatri");
    for (let line = 0; line < 5; line++) {
      expect(canCompleteAfterCinematic(state, scene, true)).toBe(false);
      recordGameplayStep(SOLATRI_TRIAL, state, recorder, 64, scene);
      expect(advanceCinematic(scene)).toBe(line === 4);
    }
    expect(canCompleteAfterCinematic(state, null, true)).toBe(true);
    expect(state.finishFrame).toBe(1234);
    expect(state.frame).toBe(1234);
    expect(hashState(state)).toBe(before);
    expect(recorder.frames).toHaveLength(0);
  });

  it("also waits for Khashmrita's outro and any outstanding reward", () => {
    const state = createSim(KHASHMRITA_TRIAL);
    if (!state.boss) throw new Error("Missing boss state");
    state.boss.phase = "defeated";
    state.finished = true;
    const scene = createCinematic("defeat", "اكس دريم", false);
    expect(canCompleteAfterCinematic(state, null, false)).toBe(false);
    expect(canCompleteAfterCinematic(state, scene, true)).toBe(false);
    state.pendingChest = 0;
    expect(canCompleteAfterCinematic(state, null, true)).toBe(false);
    state.pendingChest = -1;
    expect(canCompleteAfterCinematic(state, null, true)).toBe(true);
  });

  it("completes ordinary stages immediately without requiring a boss outro", () => {
    const level = WORLDS[0];
    if (!level) throw new Error("Missing first world");
    const state = createSim(level);
    expect(canCompleteAfterCinematic(state, null, false)).toBe(false);
    state.finished = true;
    expect(canCompleteAfterCinematic(state, null, false)).toBe(true);
  });
});