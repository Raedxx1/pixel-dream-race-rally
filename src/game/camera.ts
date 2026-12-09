// Cosmetic camera helpers. Nothing here participates in simulation or replay verification.
const FRAME_MS = 1000 / 60;

/** Frame-rate independent exponential smoothing; paused frames do not move the camera. */
export function cameraEase(elapsedMs: number, response: number): number {
  if (elapsedMs <= 0) return 0;
  const frames = Math.min(15, elapsedMs / FRAME_MS);
  return 1 - Math.pow(1 - response, frames);
}

/** Small look-ahead avoids the large left/right swing that causes discomfort. */
export function cameraLookahead(facing: number, calm: boolean): number {
  return Math.sign(facing) * (calm ? 8 : 16);
}

export function decayCameraShake(shake: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return shake;
  const frames = Math.min(15, elapsedMs / FRAME_MS);
  const next = shake * Math.pow(0.85, frames);
  return next < 0.3 ? 0 : next;
}
