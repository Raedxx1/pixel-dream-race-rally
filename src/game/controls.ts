export const CONTROL_ACTIONS = ["left", "right", "up", "down", "jump", "dash", "attack", "ranged"] as const;
export type ControlAction = (typeof CONTROL_ACTIONS)[number];

export interface ControlSettings {
  keys: Record<ControlAction, string[]>;
  mouse: Record<ControlAction, number | null>;
  gamepad: Record<ControlAction, number>;
  mouseAim: boolean;
  showAimCursor: boolean;
}

const STORAGE_KEY = "xdm-controls";

export const DEFAULT_CONTROLS: ControlSettings = {
  keys: {
    left: ["ArrowLeft", "KeyA"],
    right: ["ArrowRight", "KeyD"],
    up: ["ArrowUp", "KeyW"],
    down: ["ArrowDown", "KeyS"],
    jump: ["Space", "KeyZ"],
    dash: ["ShiftLeft", "ShiftRight", "KeyX"],
    attack: ["KeyE"],
    ranged: ["KeyQ"],
  },
  mouse: {
    left: null,
    right: null,
    up: null,
    down: null,
    jump: null,
    dash: null,
    attack: 0,
    ranged: 2,
  },
  gamepad: {
    left: 14,
    right: 15,
    up: 12,
    down: 13,
    jump: 0,
    dash: 1,
    attack: 2,
    ranged: 3,
  },
  mouseAim: false,
  showAimCursor: true,
};

export function defaultControlSettings(): ControlSettings {
  return {
    keys: Object.fromEntries(CONTROL_ACTIONS.map((action) => [action, [...DEFAULT_CONTROLS.keys[action]]])) as ControlSettings["keys"],
    mouse: { ...DEFAULT_CONTROLS.mouse },
    gamepad: { ...DEFAULT_CONTROLS.gamepad },
    mouseAim: DEFAULT_CONTROLS.mouseAim,
    showAimCursor: DEFAULT_CONTROLS.showAimCursor,
  };
}

export function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultControlSettings();
    const saved = JSON.parse(raw) as Partial<ControlSettings>;
    const hasAimCursorPreference = typeof saved.showAimCursor === "boolean";
    const keys = defaultControlSettings().keys;
    const mouse = { ...DEFAULT_CONTROLS.mouse };
    const gamepad = { ...DEFAULT_CONTROLS.gamepad };
    for (const action of CONTROL_ACTIONS) {
      const key: unknown = saved.keys?.[action];
      const mouseButton = saved.mouse?.[action];
      const padButton = saved.gamepad?.[action];
      if (typeof key === "string" && key.length > 0 && key.length < 40) keys[action] = [key];
      else if (Array.isArray(key)) {
        const valid = key.filter((code): code is string => typeof code === "string" && code.length > 0 && code.length < 40);
        if (valid.length) keys[action] = valid;
      }
      if (mouseButton === null || mouseButton === 0 || mouseButton === 1 || mouseButton === 2) mouse[action] = mouseButton;
      if (typeof padButton === "number" && Number.isInteger(padButton) && padButton >= 0 && padButton <= 31) gamepad[action] = padButton;
    }
    return {
      keys,
      mouse,
      gamepad,
      mouseAim: hasAimCursorPreference && typeof saved.mouseAim === "boolean" ? saved.mouseAim : DEFAULT_CONTROLS.mouseAim,
      showAimCursor: typeof saved.showAimCursor === "boolean" ? saved.showAimCursor : DEFAULT_CONTROLS.showAimCursor,
    };
  } catch {
    return defaultControlSettings();
  }
}

export function saveControlSettings(settings: ControlSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Keep the current session usable when storage is unavailable.
  }
}
