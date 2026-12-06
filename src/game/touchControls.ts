import { IN_DOWN, IN_LEFT, IN_RIGHT, IN_UP } from "./input";

export interface TouchSettings {
  size: number;
  opacity: number;
  sensitivity: number;
  leftHanded: boolean;
  floating: boolean;
}

export const DEFAULT_TOUCH: TouchSettings = { size: 100, opacity: 80, sensitivity: 22, leftHanded: false, floating: true };
const KEY = "xdm-touch-settings";
export function normalizeTouchSettings(value: Partial<TouchSettings>): TouchSettings {
  const number = (v: unknown, fallback: number, min: number, max: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  return {
    size: number(value.size, 100, 85, 115),
    opacity: number(value.opacity, 80, 35, 100),
    sensitivity: number(value.sensitivity, 22, 12, 35),
    leftHanded: typeof value.leftHanded === "boolean" ? value.leftHanded : false,
    floating: typeof value.floating === "boolean" ? value.floating : true,
  };
}
export function loadTouchSettings(): TouchSettings {
  try { return normalizeTouchSettings(JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}); }
  catch { return { ...DEFAULT_TOUCH }; }
}
export function saveTouchSettings(settings: TouchSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Device preferences remain usable for this session. */ }
}

/** Eight-way thumb direction, independent from simulation and replay rules. */
export function touchDirection(dx: number, dy: number, radius: number, deadzone: number) {
  const distance = Math.hypot(dx, dy);
  if (radius <= 0 || distance <= radius * deadzone) return { input: 0, x: 0, y: 0 };
  const divisor = Math.max(radius, distance);
  const angle = Math.atan2(dy, dx);
  const sector = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  const inputs = [IN_RIGHT, IN_RIGHT | IN_DOWN, IN_DOWN, IN_LEFT | IN_DOWN, IN_LEFT, IN_LEFT | IN_UP, IN_UP, IN_RIGHT | IN_UP];
  return { input: inputs[sector] ?? 0, x: dx / divisor, y: dy / divisor };
}

/** Each finger owns its input; lifting one cannot release another finger. */
export class TouchInputs {
  private pointers = new Map<number, number>();
  private taps = 0;
  set(pointer: number, input: number, latch = false) {
    this.pointers.set(pointer, input);
    if (latch) this.taps |= input;
    return this.held;
  }
  release(pointer: number) { this.pointers.delete(pointer); return this.held; }
  get held() { let input = 0; for (const bits of this.pointers.values()) input |= bits; return input; }
  consume() { const input = this.held | this.taps; this.taps = 0; return input; }
  clear() { this.pointers.clear(); this.taps = 0; }
}