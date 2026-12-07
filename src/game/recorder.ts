import { CARD_SEASON_SEED, emptyLoadout } from "./cards";
import { IN_MASK } from "./input";
import type { Level } from "./level";
import { chooseChest, completeTransition, createSim, hashState, step, type SimState } from "./sim";

/** Records one input mask per fixed step; run-length encoded for upload later. */
export class InputRecorder {
  frames: number[] = [];
  push(input: number) {
    this.frames.push(input & IN_MASK);
  }
  encode(): number[] {
    return encodeRLE(this.frames);
  }
}

export function encodeRLE(frames: number[]): number[] {
  const out: number[] = [];
  let i = 0;
  while (i < frames.length) {
    const v = frames[i] ?? 0;
    let n = 1;
    while (i + n < frames.length && frames[i + n] === v) n++;
    out.push(v, n);
    i += n;
  }
  return out;
}

export function decodeRLE(rle: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < rle.length; i += 2) {
    const v = rle[i] ?? 0;
    const n = rle[i + 1] ?? 0;
    for (let k = 0; k < n; k++) out.push(v);
  }
  return out;
}

export function replay(
  level: Level,
  frames: number[],
  loadout: readonly number[] = emptyLoadout(),
  picks: number[][] = [],
  exitPick: number[] = [],
  lootSeed = CARD_SEASON_SEED,
): SimState {
  const s = createSim(level, loadout, lootSeed);
  let cursor = 0;
  for (const f of frames) {
    if (s.pendingChest >= 0) {
      const choices = picks[cursor++];
      if (!choices) throw new Error("اختيار الصندوق ناقص");
      for (const index of choices) chooseChest(s, index);
    }
    if (s.pendingTransition >= 0) completeTransition(level, s);
    step(level, s, f);
  }
  if (s.pendingChest >= 0 && !s.finished) {
    const choices = picks[cursor++];
    if (!choices) throw new Error("اختيار الصندوق ناقص");
    for (const index of choices) chooseChest(s, index);
  }
  if (s.pendingChest >= 0) for (const index of exitPick) chooseChest(s, index);
  return s;
}

export function verifyReplay(
  level: Level,
  frames: number[],
  expectedHash: string,
  loadout: readonly number[] = emptyLoadout(),
  picks: number[][] = [],
  exitPick: number[] = [],
  lootSeed = CARD_SEASON_SEED,
): boolean {
  try {
    return hashState(replay(level, decodeRLE(encodeRLE(frames)), loadout, picks, exitPick, lootSeed)) === expectedHash;
  } catch {
    return false;
  }
}
