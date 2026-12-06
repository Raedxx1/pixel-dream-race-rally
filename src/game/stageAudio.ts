// Read-only cosmetic cues. Distant stage cycles must not fill the SFX channel.
import type { Level } from "./level";
import type { Rect } from "./stageMechanics";
import { laserPhase, platformPosition, platformSolid } from "./stageMechanics";

const AUDIBLE_RADIUS = 128;
const PHASE_INTERVAL = 30;

export class StageAudio {
  private level: Level | null = null;
  private frame = -1;
  private lastPhase = -Infinity;

  sample(level: Level, frame: number, listener: { x: number; y: number }) {
    if (this.level !== level || frame < this.frame) {
      this.level = level;
      this.frame = -1;
      this.lastPhase = -Infinity;
    }
    if (frame === this.frame) return { phase: false, plume: false };
    this.frame = frame;
    const nearby = (rect: Rect) =>
      rect.x <= listener.x + AUDIBLE_RADIUS && rect.x + rect.w >= listener.x - AUDIBLE_RADIUS &&
      rect.y <= listener.y + AUDIBLE_RADIUS && rect.y + rect.h >= listener.y - AUDIBLE_RADIUS;
    const changedNearby = (level.mechanics?.platforms ?? []).some(platform => {
      if (!platform.phase || platformSolid(platform, frame) === platformSolid(platform, frame - 1)) return false;
      return nearby({ ...platform, ...platformPosition(platform, frame) });
    });
    const phase = changedNearby && frame - this.lastPhase >= PHASE_INTERVAL;
    if (phase) this.lastPhase = frame;
    const plume = (level.mechanics?.lasers ?? []).some(laser =>
      laser.style === "plume" && nearby(laser) &&
      laserPhase(laser, frame) === "warning" && laserPhase(laser, frame - 1) !== "warning",
    );
    return { phase, plume };
  }
}