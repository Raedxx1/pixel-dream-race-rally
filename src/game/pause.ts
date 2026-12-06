export type PauseReason = "manual" | "background" | "fullscreen";

/** A visible tab must never be paused merely because visibility changed. */
export function shouldPauseForVisibility(hidden: boolean): boolean {
  return hidden;
}

/** Pause only on the active-fullscreen to exited transition. */
export function shouldPauseForFullscreenExit(wasFullscreen: boolean, isFullscreen: boolean): boolean {
  return wasFullscreen && !isFullscreen;
}
