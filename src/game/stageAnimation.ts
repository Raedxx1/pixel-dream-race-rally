// Read-only cosmetic history: never imported by simulation or official verification.
import type { Level } from "./level";

export class StageAnimation {
  private level: Level | undefined;
  private frame = -1;
  private mask = 0;
  private activated = new Map<number, number>();

  sample(level: Level, frame: number, mask: number, combatMask = 0) {
    mask |= combatMask << 16;
    if (this.level !== level || frame < this.frame) {
      this.level = level;
      this.mask = mask;
      this.activated.clear();
    }
    for (const button of level.mechanics?.switches ?? []) {
      const bit = 1 << button.id;
      if ((mask & bit) && !(this.mask & bit)) this.activated.set(button.id, frame);
      if (!(mask & bit)) this.activated.delete(button.id);
    }
    for (const gate of level.mechanics?.gates ?? []) {
      if (gate.arenaId === undefined) continue;
      const id = gate.arenaId + 16;
      const bit = 1 << id;
      if ((mask & bit) && !(this.mask & bit)) this.activated.set(id, frame);
      if (!(mask & bit)) this.activated.delete(id);
    }
    this.frame = frame;
    this.mask = mask;
  }

  age(id: number, frame: number): number {
    const activated = this.activated.get(id);
    return activated === undefined ? 1000 : Math.max(0, frame - activated);
  }
}