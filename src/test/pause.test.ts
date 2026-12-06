import { describe, expect, it } from "vitest";

import { shouldPauseForFullscreenExit, shouldPauseForVisibility } from "@/game/pause";

describe("automatic game pause", () => {
  it("pauses when the page becomes hidden", () => {
    expect(shouldPauseForVisibility(true)).toBe(true);
  });

  it("does not pause when the page becomes visible", () => {
    expect(shouldPauseForVisibility(false)).toBe(false);
  });

  it("pauses when the player leaves an active fullscreen session", () => {
    expect(shouldPauseForFullscreenExit(true, false)).toBe(true);
  });

  it("does not pause when entering fullscreen or when no fullscreen session was active", () => {
    expect(shouldPauseForFullscreenExit(false, true)).toBe(false);
    expect(shouldPauseForFullscreenExit(false, false)).toBe(false);
  });
});
