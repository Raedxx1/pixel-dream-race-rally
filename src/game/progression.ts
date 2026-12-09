import { CARD_DEFS, normalizeLoadout, type Loadout } from "./cards";

export type PlayMode = "speedrun" | "practice";

/** Both modes are continuous sessions; only starting a new session resets cards. */
export function nextLevelLoadout(_mode: PlayMode, current: readonly number[]): Loadout {
  return normalizeLoadout(current);
}

/** Practice loadouts hold at most this many card copies in total. */
export const PRACTICE_CARD_LIMIT = 7;

export function loadoutCopies(loadout: readonly number[]): number {
  return loadout.reduce((total, count) => total + count, 0);
}

/** Practice cards cycle 0 → 1 → 2 → 0 within PRACTICE_CARD_LIMIT; a full loadout skips adding and clears instead. */
export function cyclePracticeCard(current: readonly number[], index: number): Loadout {
  const next = normalizeLoadout(current);
  const card = CARD_DEFS[index];
  if (!card) return next;
  const count = next[index] ?? 0;
  const full = loadoutCopies(next) >= PRACTICE_CARD_LIMIT;
  if (count >= card.maxStacks || (full && count > 0)) next[index] = 0;
  else if (!full) next[index] = count + 1;
  return next;
}

/** Cards the player has picked from a chest before; saved on the device only. */
export const DISCOVERED_CARDS_KEY = "xdm-discovered-cards-v1";
export function parseDiscoveredCards(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set();
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return new Set();
    const ids = new Set(CARD_DEFS.map(card => card.id as string));
    return new Set(value.filter((id): id is string => typeof id === "string" && ids.has(id)));
  } catch { return new Set(); }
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
