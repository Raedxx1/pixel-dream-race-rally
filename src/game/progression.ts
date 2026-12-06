import { normalizeLoadout, type Loadout } from "./cards";

export type PlayMode = "speedrun" | "practice";

/** Both modes are continuous sessions; only starting a new session resets cards. */
export function nextLevelLoadout(_mode: PlayMode, current: readonly number[]): Loadout {
  return normalizeLoadout(current);
}
