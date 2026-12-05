import { describe, expect, it } from "vitest";

import { DEFAULT_SKIN, SKINS, SKIN_PX, POSE_STATES, isSkinId, paintSkin, skinById, type Pose } from "../game/skins";

const POSES: Pose[] = POSE_STATES.flatMap((st) => Array.from({ length: 8 }, (_, ph) => ({ st, ph })));

const painted = SKINS.filter((s) => s.paint);

describe("skins", () => {
  it("has unique ids and names, and the default is the original character", () => {
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(SKINS.length);
    expect(new Set(SKINS.map((s) => s.name)).size).toBe(SKINS.length);
    expect(skinById(DEFAULT_SKIN).id).toBe("dream");
    expect(skinById(DEFAULT_SKIN).paint).toBeTypeOf("function");
  });

  it("falls back to the default for unknown ids", () => {
    expect(isSkinId("batoot")).toBe(true);
    expect(isSkinId("nope")).toBe(false);
    expect(skinById("nope").id).toBe(DEFAULT_SKIN);
    expect(skinById(null).id).toBe(DEFAULT_SKIN);
  });

  it("registers kemo as a playable cosmetic skin with every action pose", () => {
    expect(isSkinId("kemo")).toBe(true);
    const kemo = skinById("kemo");
    expect(kemo.id).toBe("kemo");
    for (const pose of POSES) expect(paintSkin(kemo, pose)).not.toBeNull();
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
      if (["idle", "run", "attack", "dash", "crouch", "slide", "land", "brake"].includes(pose.st)) expect(bottom).toBeGreaterThan(1);
    }
  });

  it.each(painted.map((s) => [s.id, s] as const))("%s is animated (run and idle frames differ)", (_id, skin) => {
    const sig = (st: "run" | "idle") =>
      new Set([0, 1, 2, 3, 4, 5, 6, 7].map((ph) => JSON.stringify(paintSkin(skin, { st, ph })?.d)));
    expect(sig("run").size).toBeGreaterThan(1);
    expect(sig("idle").size).toBeGreaterThan(1);
  });
  it.each(painted.map((s) => [s.id, s] as const))("%s has distinct animated rope frames with raised hands", (_id, skin) => {
    const frames = Array.from({ length: 8 }, (_, ph) => paintSkin(skin, { st: "zipline", ph }));
    expect(new Set(frames.map(frame => JSON.stringify(frame?.d))).size).toBeGreaterThan(1);
    const frame = frames[0];
    if (!frame) throw new Error("Missing rope frame");
    expect(frame.get(10, 1)).not.toBeNull();
    expect(frame.get(15, 1)).not.toBeNull();
    expect(JSON.stringify(frame.d)).not.toBe(JSON.stringify(paintSkin(skin, { st: "fall", ph: 0 })?.d));
  });
});
