import { CARD_DEFS, normalizeLoadout, type Loadout } from "./cards";

export type PlayMode = "speedrun" | "practice";

/** Both modes are continuous sessions; only starting a new session resets cards. */
export function nextLevelLoadout(_mode: PlayMode, current: readonly number[]): Loadout {
  return normalizeLoadout(current);
}

/** Practice cards cycle 0 → 1 → 2 → 0; official runs never call this helper. */
export function cyclePracticeCard(current: readonly number[], index: number): Loadout {
  const next = normalizeLoadout(current);
  const card = CARD_DEFS[index];
  if (!card) return next;
  next[index] = ((next[index] ?? 0) + 1) % (card.maxStacks + 1);
  return next;
}

/** The two endings of the final boss. Saved on the device only: never in the sim, the replay or a run. */
export type EndingId = "good" | "bad";
export interface EndingFlags { good: boolean; bad: boolean }
export const ENDING_FLAGS_KEY = "xdm-dark-endings-v1";
export const NO_ENDINGS: EndingFlags = { good: false, bad: false };

export function parseEndingFlags(raw: string | null | undefined): EndingFlags {
  if (!raw) return { ...NO_ENDINGS };
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return { ...NO_ENDINGS };
    const flags = value as Record<string, unknown>;
    return { good: flags["good"] === true, bad: flags["bad"] === true };
  } catch { return { ...NO_ENDINGS }; }
}
export function withEnding(flags: EndingFlags, ending: EndingId): EndingFlags {
  return { ...flags, [ending]: true };
}
export function serializeEndingFlags(flags: EndingFlags): string {
  return JSON.stringify({ good: flags.good, bad: flags.bad });
}
/** A skin with no ending requirement is always available; the two reward skins need their ending. */
export function endingUnlocked(requires: EndingId | undefined, flags: EndingFlags): boolean {
  return requires === undefined || flags[requires];
}
