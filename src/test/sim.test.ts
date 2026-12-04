import { describe, expect, it } from "vitest";

import { IN_BOMB, IN_DASH, IN_JUMP, IN_RIGHT } from "@/game/input";
import { TEST_ROOM, WORLDS } from "@/game/level";
import { decodeRLE, encodeRLE, replay, verifyReplay } from "@/game/recorder";
import { consumeSteps, createSim, hashState, step } from "@/game/sim";

function script(): number[] {
  const f: number[] = [];
  for (let i = 0; i < 400; i++) {
    let v = IN_RIGHT;
    if (i % 50 < 12) v |= IN_JUMP;
    if (i % 90 === 20) v |= IN_DASH;
    if (i % 130 === 30) v |= IN_BOMB;
    f.push(v);
  }
  return f;
}

describe("deterministic simulation", () => {
  it("same input log produces the same final state", () => {
    const a = replay(TEST_ROOM, script());
    const b = replay(TEST_ROOM, script());
    expect(hashState(a)).toBe(hashState(b));
    expect(a.frame).toBe(400);
  });

  it("RLE round-trips and verification catches tampering", () => {
    const frames = script();
    expect(decodeRLE(encodeRLE(frames))).toEqual(frames);
    const h = hashState(replay(TEST_ROOM, frames));
    expect(verifyReplay(TEST_ROOM, frames, h)).toBe(true);
    const tampered = [...frames];
    for (let k = 0; k < tampered.length; k++) tampered[k] = 0;
    expect(verifyReplay(TEST_ROOM, tampered, h)).toBe(false);
  });

  it("render rate (60/120/144Hz) does not change the result", () => {
    const frames = script();
    const expected = hashState(replay(TEST_ROOM, frames));
    for (const hz of [60, 120, 144]) {
      const s = createSim(TEST_ROOM);
      let acc = 0;
      let i = 0;
      while (i < frames.length) {
        acc += 1000 / hz;
        const r = consumeSteps(acc);
        acc = r.rest;
        for (let k = 0; k < r.steps && i < frames.length; k++) step(TEST_ROOM, s, frames[i++] ?? 0);
      }
      expect(hashState(s)).toBe(expected);
    }
  });

  it("player lands on the floor and stays still with no input", () => {
    const s = createSim(TEST_ROOM);
    for (let i = 0; i < 60; i++) step(TEST_ROOM, s, 0);
    expect(s.player.onGround).toBe(true);
    const y = s.player.y;
    for (let i = 0; i < 30; i++) step(TEST_ROOM, s, 0);
    expect(s.player.y).toBe(y);
  });
});

describe("worlds", () => {
  it("has five worlds with one goal each and a solid start", () => {
    expect(WORLDS).toHaveLength(5);
    for (const w of WORLDS) {
      expect(w.tiles.join("").split("G").length - 1).toBe(1);
      for (const row of w.tiles) expect(row.length).toBe(w.width);
      const s = createSim(w);
      for (let i = 0; i < 60; i++) step(w, s, 0);
      expect(s.player.onGround).toBe(true);
      expect(s.deaths).toBe(0);
    }
  });
});
