import { describe, expect, it } from "vitest";

import { addCard, cardIndex, emptyLoadout } from "@/game/cards";
import { nextLevelLoadout, type PlayMode } from "@/game/progression";

describe("level progression", () => {
  it.each<PlayMode>(["practice", "speedrun"])("carries the earned card into the next %s level", (mode) => {
    const earned = addCard(emptyLoadout(), cardIndex("lightness"));
    const next = nextLevelLoadout(mode, earned);

    expect(next).toEqual(earned);
    expect(next[cardIndex("lightness")]).toBe(1);
  });

  it("does not let the next level mutate the previous level's recorded loadout", () => {
    const earned = addCard(emptyLoadout(), cardIndex("energy_shield"));
    const next = nextLevelLoadout("practice", earned);
    next[cardIndex("energy_shield")] = 2;

    expect(earned[cardIndex("energy_shield")]).toBe(1);
  });
});
