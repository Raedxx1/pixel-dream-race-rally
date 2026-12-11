import { describe, expect, it } from "vitest";
import { availableGameViewport, isAppDisplay, isNativeGameShell } from "@/game/display";

describe("installed game display", () => {
  it("treats installed mobile and desktop display modes as an app", () => {
    expect(isAppDisplay(true, false, false)).toBe(true);
    expect(isAppDisplay(false, true, false)).toBe(true);
  });
  it("recognizes native mobile and desktop wrappers", () => {
    expect(isNativeGameShell("Mozilla/5.0 (Linux; Android 14; Device; wv) AppleWebKit/537.36", false)).toBe(true);
    expect(isNativeGameShell("Mozilla/5.0 Electron/33.0.0", false)).toBe(true);
    expect(isNativeGameShell("Mozilla/5.0", true)).toBe(true);
  });
  it("keeps browser fullscreen controls available outside an app", () => {
    expect(isAppDisplay(false, false, false)).toBe(false);
    expect(isNativeGameShell("Mozilla/5.0 Chrome/131.0.0 Safari/537.36", false)).toBe(false);
  });
  it("uses the whole available mobile and desktop viewport without a fixed aspect ratio", () => {
    expect(availableGameViewport(360, 587)).toEqual({ width: 360, height: 587 });
    expect(availableGameViewport(1920, 1080)).toEqual({ width: 1920, height: 1080 });
    expect(availableGameViewport(587, 360)).toEqual({ width: 587, height: 360 });
  });
});