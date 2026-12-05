import { describe, expect, it } from "vitest";

import { DEFAULT_SKIN, SKINS, SKIN_PX, isSkinId, paintSkin, skinById, type Pose } from "../game/skins";

const POSES: Pose[] = [
  ...[0, 1, 2, 3].map((ph) => ({ st: "idle" as const, ph })),
  ...[0, 1, 2, 3].map((ph) => ({ st: "run" as const, ph })),
  ...[0, 1].map((ph) => ({ st: "air" as const, ph })),
  { st: "dash", ph: 0 },
];

const painted = SKINS.filter((s) => s.paint);

describe("skins", () => {
  it("has unique ids and names, and the default is the original character", () => {
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(SKINS.length);
    expect(new Set(SKINS.map((s) => s.name)).size).toBe(SKINS.length);
    expect(skinById(DEFAULT_SKIN).paint).toBeUndefined();
  });

  it("falls back to the default for unknown ids", () => {
    expect(isSkinId("batoot")).toBe(true);
    expect(isSkinId("nope")).toBe(false);
    expect(skinById("nope").id).toBe(DEFAULT_SKIN);
    expect(skinById(null).id).toBe(DEFAULT_SKIN);
  });

  it.each(painted.map((s) => [s.id, s] as const))("%s paints every pose inside the sprite box", (_id, skin) => {
    for (const pose of POSES) {
      const g = paintSkin(skin, pose);
      expect(g).not.toBeNull();
      if (!g) continue;
      expect(g.w).toBe(SKIN_PX);
      expect(g.h).toBe(SKIN_PX);
      expect(g.opaqueCount()).toBeGreaterThan(120);
      // feet reach the bottom rows so the character stands on the ground line
      let bottom = 0;
      for (let x = 0; x < g.w; x++) if (g.get(x, g.h - 1) || g.get(x, g.h - 2)) bottom++;
      expect(bottom).toBeGreaterThan(1);
    }
  });

  it.each(painted.map((s) => [s.id, s] as const))("%s is animated (run and idle frames differ)", (_id, skin) => {
    const sig = (st: "run" | "idle") =>
      new Set([0, 1, 2, 3].map((ph) => JSON.stringify(paintSkin(skin, { st, ph })?.d)));
    expect(sig("run").size).toBeGreaterThan(1);
    expect(sig("idle").size).toBeGreaterThan(1);
  });
});
