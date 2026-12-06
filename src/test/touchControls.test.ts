import { describe, expect, it } from "vitest";
import { IN_ATTACK, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "@/game/input";
import { TouchInputs, touchDirection, normalizeTouchSettings } from "@/game/touchControls";

describe("mobile input", () => {
  it("keeps movement and simultaneous jump/dash/attack independent", () => {
    const inputs = new TouchInputs();
    inputs.set(1, IN_RIGHT); inputs.set(2, IN_JUMP); inputs.set(3, IN_DASH); inputs.set(4, IN_ATTACK);
    expect(inputs.consume()).toBe(IN_RIGHT | IN_JUMP | IN_DASH | IN_ATTACK);
    inputs.release(2);
    expect(inputs.consume()).toBe(IN_RIGHT | IN_DASH | IN_ATTACK);
  });
  it("does not drop quick action taps between fixed steps", () => {
    const inputs = new TouchInputs();
    inputs.set(2, IN_JUMP, true); inputs.release(2);
    expect(inputs.consume()).toBe(IN_JUMP);
    expect(inputs.consume()).toBe(0);
  });
  it("clears every held finger and pending action on pause", () => {
    const inputs = new TouchInputs(); inputs.set(1, IN_RIGHT); inputs.set(2, IN_JUMP, true); inputs.clear();
    expect(inputs.consume()).toBe(0);
  });
  it("supports all eight directions without accidental diagonals near horizontal", () => {
    expect(touchDirection(60, 15, 40, .22).input).toBe(IN_RIGHT);
    expect(touchDirection(-60, 0, 40, .22).input).toBe(IN_LEFT);
    expect(touchDirection(0, -60, 40, .22).input).toBe(IN_UP);
    expect(touchDirection(0, 60, 40, .22).input).toBe(IN_DOWN);
    expect(touchDirection(60, -60, 40, .22).input).toBe(IN_RIGHT | IN_UP);
    expect(touchDirection(-60, -60, 40, .22).input).toBe(IN_LEFT | IN_UP);
    expect(touchDirection(60, 60, 40, .22).input).toBe(IN_RIGHT | IN_DOWN);
    expect(touchDirection(-60, 60, 40, .22).input).toBe(IN_LEFT | IN_DOWN);
  });
  it("ignores thumb jitter inside the chosen deadzone and clamps the knob", () => {
    expect(touchDirection(4, 4, 40, .22).input).toBe(0);
    expect(touchDirection(200, 0, 40, .22).x).toBe(1);
  });
  it("bounds device preferences so controls remain reachable", () => {
    expect(normalizeTouchSettings({ size: 999, opacity: -1, sensitivity: NaN })).toMatchObject({ size: 115, opacity: 35, sensitivity: 22 });
  });
});