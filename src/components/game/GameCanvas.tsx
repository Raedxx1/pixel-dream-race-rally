import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";

import {
  CONTROL_ACTIONS,
  defaultControlSettings,
  loadControlSettings,
  saveControlSettings,
  type ControlAction,
  type ControlSettings,
} from "@/game/controls";
import { IN_AIM_DOWN, IN_AIM_LEFT, IN_AIM_RIGHT, IN_AIM_UP, IN_ATTACK, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "@/game/input";
import { TEST_ROOM, WORLDS, CAMPAIGN_LEVELS, PRACTICE_LEVELS, type Level } from "@/game/level";
import { audio, loadAudioSettings, DEFAULT_AUDIO, type AudioSettings } from "@/game/audio";
import { InputRecorder, verifyReplay } from "@/game/recorder";
import { Renderer, VIEW_H, VIEW_W } from "@/game/render";
import {
  consumeSteps,
  createSim,
  formatTime,
  hashState,
  EV_ATTACK,
  EV_BOMB,
  EV_CHECKPOINT,
  EV_DASH,
  EV_DIE,
  EV_FINISH,
  EV_JUMP,
  EV_KILL,
  EV_SPRING,
  EV_SWITCH,
  EV_WALLJUMP,
  PW,
  PH,
  SUB,
  type SimState,
} from "@/game/sim";
import { AR } from "@/game/strings.ar";
import { RunVideoRecorder } from "@/game/video";
import { DEFAULT_SKIN, SKINS, SKIN_STORAGE_KEY, isSkinId, skinById, type SkinId } from "@/game/skins";
import { BOSS_SEEN_KEY, cinematicLine, createCinematic, advanceCinematic, recordGameplayStep, type BossCinematic, type CinematicKind } from "@/game/bossCinematic";
import { EV_BOSS_HIT, EV_BOSS_HURT, EV_BOSS_DEFEAT } from "@/game/boss";
import { SkinPreview } from "./SkinPreview";
import type { SegmentPayload } from "@/game/run";
import { supabase } from "@/integrations/supabase/client";
import { beginSpeedrun, cancelSpeedrun, submitSpeedrun } from "@/lib/runs.functions";

const ACTION_INPUT: Record<ControlAction, number> = {
  left: IN_LEFT,
  right: IN_RIGHT,
  up: IN_UP,
  down: IN_DOWN,
  jump: IN_JUMP,
  dash: IN_DASH,
  attack: IN_ATTACK,
};

const ACTION_LABEL: Record<ControlAction, string> = {
  left: "يسار",
  right: "يمين",
  up: "فوق",
  down: "تحت",
  jump: "قفز",
  dash: "اندفاع",
  attack: "ضرب",
};

function keysForAction(settings: ControlSettings, action: ControlAction): string[] {
  const value = settings.keys[action] as unknown;
  if (Array.isArray(value)) return value.filter((code): code is string => typeof code === "string");
  return typeof value === "string" ? [value] : [];
}

function keyboardInput(code: string, settings: ControlSettings) {
  let input = 0;
  for (const action of CONTROL_ACTIONS) if (keysForAction(settings, action).includes(code)) input |= ACTION_INPUT[action];
  return input;
}

function readMouseInput(settings: ControlSettings, buttons: number) {
  let input = 0;
  for (const action of CONTROL_ACTIONS) {
    const button = settings.mouse[action];
    if (button !== null && (buttons & (1 << button)) !== 0) input |= ACTION_INPUT[action];
  }
  return input;
}

function readGamepadInput(settings: ControlSettings): number {
  if (typeof navigator.getGamepads !== "function") return 0;
  let input = 0;
  for (const pad of navigator.getGamepads()) {
    if (!pad?.connected) continue;
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    if (x < -0.35) input |= IN_LEFT;
    if (x > 0.35) input |= IN_RIGHT;
    if (y < -0.45) input |= IN_UP;
    if (y > 0.45) input |= IN_DOWN;
    for (const action of CONTROL_ACTIONS) {
      if (pad.buttons[settings.gamepad[action]]?.pressed) input |= ACTION_INPUT[action];
    }
  }
  return input;
}

function displayKey(code: string) {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return ({ ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Space: "Space", ShiftLeft: "Left Shift", ShiftRight: "Right Shift" } as Record<string, string>)[code] ?? code;
}

function firstGamepad(): Gamepad | null {
  if (typeof navigator.getGamepads !== "function") return null;
  return Array.from(navigator.getGamepads()).find((pad): pad is Gamepad => !!pad?.connected) ?? null;
}

function readMouseAimInput(canvas: HTMLCanvasElement, s: SimState, renderer: Renderer, pointer: { x: number; y: number; active: boolean }) {
  if (!pointer.active) return 0;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return 0;
  const mouseX = ((pointer.x - rect.left) / rect.width) * renderer.viewWidth;
  const mouseY = ((pointer.y - rect.top) / rect.height) * renderer.viewHeight;
  const playerX = s.player.x / SUB + PW / 2 - renderer.camX;
  const playerY = s.player.y / SUB + PH / 2 - renderer.camY;
  const angle = Math.atan2(mouseY - playerY, mouseX - playerX);
  const octant = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  const aim = [
    IN_AIM_RIGHT,
    IN_AIM_RIGHT | IN_AIM_DOWN,
    IN_AIM_DOWN,
    IN_AIM_LEFT | IN_AIM_DOWN,
    IN_AIM_LEFT,
    IN_AIM_LEFT | IN_AIM_UP,
    IN_AIM_UP,
    IN_AIM_RIGHT | IN_AIM_UP,
  ];
  return aim[octant] ?? IN_AIM_RIGHT;
}

function positionAimCursor(cursor: HTMLDivElement | null, canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  if (!cursor) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  cursor.style.left = `${((clientX - rect.left) / rect.width) * 100}%`;
  cursor.style.top = `${((clientY - rect.top) / rect.height) * 100}%`;
  cursor.style.opacity = "1";
}

type Mode = "speedrun" | "practice";

interface Split {
  name: string;
  frames: number;
  deaths: number;
  verified: boolean;
}

type Screen =
  | { kind: "menu" }
  | { kind: "select" }
  | { kind: "top" }
  | { kind: "contest" }
  | { kind: "settings" }
  | { kind: "skins" }
  | { kind: "play" }
  | { kind: "levelDone"; split: Split }
  | { kind: "runDone" };

interface Hud {
  frames: number;
  deaths: number;
  kills: number;
  boost: number;
  switchMask: number;
}

type SubmissionState = "idle" | "starting" | "recording" | "uploading" | "pending" | "error";

interface PendingUpload {
  runId: string;
  videoPath: string;
  blob: Blob;
  segments: SegmentPayload[];
}

const BEST_KEY = "xdm-best-run";
const WELCOME_KEY = "xdm-welcome-seen-v1";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef(0);
  const touchRef = useRef(0);
  const joystickRef = useRef<HTMLDivElement>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  const joystickPointerRef = useRef<number | null>(null);
  const aimPointerRef = useRef({ x: 0, y: 0, active: false });
  const aimCursorRef = useRef<HTMLDivElement>(null);
  const mouseButtonsRef = useRef(0);
  const gamepadUiRef = useRef({ confirm: false, back: false, left: false, right: false, up: false, down: false });
  const levelRef = useRef<Level>(WORLDS[0] ?? TEST_ROOM);
  const simRef = useRef<SimState>(createSim(levelRef.current));
  const recRef = useRef(new InputRecorder());
  const rendererRef = useRef(new Renderer());
  const runningRef = useRef(false);
  const skinRef = useRef<SkinId>(DEFAULT_SKIN);
  const [skinId, setSkinId] = useState<SkinId>(DEFAULT_SKIN);
  const [hoverSkin, setHoverSkin] = useState<SkinId | null>(null);
  const [mode, setMode] = useState<Mode>("speedrun");
  const [levelIdx, setLevelIdx] = useState(0);
  const [splits, setSplits] = useState<Split[]>([]);
  const [screen, setScreen] = useState<Screen>({ kind: "menu" });
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const welcomeOpenRef = useRef(false);
  const [hud, setHud] = useState<Hud>({ frames: 0, deaths: 0, kills: 0, boost: 0, switchMask: 0 });
  const [sound, setSound] = useState<AudioSettings>(DEFAULT_AUDIO);
  const [controls, setControls] = useState<ControlSettings>(() => defaultControlSettings());
  const controlsRef = useRef(controls);
  const [aimCursorVisible, setAimCursorVisible] = useState(false);
  const [bindingKey, setBindingKey] = useState<ControlAction | null>(null);
  const bindingKeyRef = useRef<ControlAction | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const [submission, setSubmission] = useState<SubmissionState>("idle");
  const [submissionError, setSubmissionError] = useState("");
  const navigate = useNavigate();
  const beginRunFn = useServerFn(beginSpeedrun);
  const cancelRunFn = useServerFn(cancelSpeedrun);
  const submitRunFn = useServerFn(submitSpeedrun);
  const activeRunRef = useRef<string | null>(null);
  const videoRef = useRef<RunVideoRecorder | null>(null);
  const segmentsRef = useRef<SegmentPayload[]>([]);
  const pendingUploadRef = useRef<PendingUpload | null>(null);
  const statsRef = useRef({ baseFrames: 0, baseDeaths: 0, levelLabel: "" });
  const cinematicRef = useRef<BossCinematic | null>(null);
  const [cinematic, setCinematic] = useState<BossCinematic | null>(null);
  const bossIntroPlayedRef = useRef(false);
  const bossDefeatPlayedRef = useRef(false);
  const [bossHealth, setBossHealth] = useState<{ hp: number; playerHp: number } | null>(null);

  const finishCinematic = () => {
    const scene = cinematicRef.current;
    if (scene?.kind === "intro") {
      try { localStorage.setItem(BOSS_SEEN_KEY, "seen"); } catch { /* Session still completes the scene. */ }
    }
    cinematicRef.current = null;
    rendererRef.current.cinematic = null;
    keysRef.current = 0; touchRef.current = 0; mouseButtonsRef.current = 0;
    setCinematic(null);
  };
  const beginCinematic = (kind: CinematicKind) => {
    let seen = false;
    try { seen = localStorage.getItem(BOSS_SEEN_KEY) === "seen"; } catch { /* First encounter stays unskippable. */ }
    const scene = createCinematic(kind, skinById(skinRef.current).name, seen);
    cinematicRef.current = scene; rendererRef.current.cinematic = scene; setCinematic(scene);
    keysRef.current = 0; touchRef.current = 0; mouseButtonsRef.current = 0;
  };
  const nextCinematicLine = () => {
    const scene = cinematicRef.current;
    if (!scene) return;
    if (advanceCinematic(scene)) finishCinematic();
    else setCinematic({ ...scene });
  };

  useEffect(() => {
    const s = loadAudioSettings();
    setSound(s);
    audio.setSettings(s);
    const savedControls = loadControlSettings();
    controlsRef.current = savedControls;
    setControls(savedControls);
    try {
      if (localStorage.getItem(WELCOME_KEY) !== "seen") {
        welcomeOpenRef.current = true;
        setWelcomeOpen(true);
      }
    } catch {
      welcomeOpenRef.current = true;
      setWelcomeOpen(true);
    }
    const b = Number(localStorage.getItem(BEST_KEY));
    if (b > 0) setBest(b);
    try {
      const saved = localStorage.getItem(SKIN_STORAGE_KEY);
      if (isSkinId(saved)) {
        skinRef.current = saved;
        setSkinId(saved);
        rendererRef.current = new Renderer(saved);
      }
    } catch {
      // Storage can be blocked; the default character is fine.
    }
    const unlock = () => {
      audio.unlock();
      audio.playMusic(screenRef.current.kind === "play" ? levelRef.current.theme : "menu");
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      audio.stopMusic();
    };
  }, []);

  const changeSound = (patch: Partial<AudioSettings>) => {
    const next = { ...sound, ...patch };
    setSound(next);
    audio.setSettings(next);
  };

  const dismissWelcome = () => {
    welcomeOpenRef.current = false;
    setWelcomeOpen(false);
    try {
      localStorage.setItem(WELCOME_KEY, "seen");
    } catch {
      // The welcome can still be dismissed for this session.
    }
  };

  const updateControls = (update: (current: ControlSettings) => ControlSettings) => {
    const next = update(controlsRef.current);
    controlsRef.current = next;
    setControls(next);
    saveControlSettings(next);
  };

  const startKeyBinding = (action: ControlAction) => {
    bindingKeyRef.current = action;
    setBindingKey(action);
  };

  const cancelKeyBinding = () => {
    bindingKeyRef.current = null;
    setBindingKey(null);
  };

  const chooseSkin = (id: SkinId) => {
    skinRef.current = id;
    setSkinId(id);
    rendererRef.current = new Renderer(id);
    try {
      localStorage.setItem(SKIN_STORAGE_KEY, id);
    } catch {
      // Ignore: the choice just will not persist.
    }
  };

  const levels = mode === "speedrun" ? CAMPAIGN_LEVELS : PRACTICE_LEVELS;
  const level = levels[levelIdx] ?? TEST_ROOM;
  const doneFrames = splits.reduce((a, s) => a + s.frames, 0);
  const doneDeaths = splits.reduce((a, s) => a + s.deaths, 0);

  const loadLevel = useCallback((lv: Level) => {
    cinematicRef.current = null; setCinematic(null); setBossHealth(null);
    bossIntroPlayedRef.current = false; bossDefeatPlayedRef.current = false;
    levelRef.current = lv;
    simRef.current = createSim(lv);
    recRef.current = new InputRecorder();
    rendererRef.current = new Renderer(skinRef.current);
    keysRef.current = 0;
    runningRef.current = true;
    setHud({ frames: 0, deaths: 0, kills: 0, boost: 0, switchMask: 0 });
    setScreen({ kind: "play" });
    audio.playMusic(lv.theme);
  }, []);

  const cancelActiveRun = useCallback(() => {
    videoRef.current?.cancel();
    videoRef.current = null;
    const runId = activeRunRef.current;
    activeRunRef.current = null;
    if (runId) void cancelRunFn({ data: { runId } }).catch(() => undefined);
  }, [cancelRunFn]);

  const uploadOfficialRun = useCallback(async () => {
    const pending = pendingUploadRef.current;
    if (!pending) return;
    setSubmission("uploading");
    setSubmissionError("");
    try {
      const { error } = await supabase.storage
        .from("run-videos")
        .upload(pending.videoPath, pending.blob, {
          contentType: pending.videoPath.endsWith(".mp4") ? "video/mp4" : "video/webm",
        });
      const alreadyUploaded =
        error &&
        (("statusCode" in error && String(error.statusCode) === "409") ||
          error.message.includes("already exists"));
      if (error && !alreadyUploaded) throw error;
      await submitRunFn({
        data: { runId: pending.runId, videoPath: pending.videoPath, segments: pending.segments },
      });
      pendingUploadRef.current = null;
      setSubmission("pending");
    } catch {
      setSubmission("error");
      setSubmissionError("ما اكتمل رفع الجولة. جرّب مرة ثانية بدون ما تعيد اللعب.");
    }
  }, [submitRunFn]);

  const finalizeOfficialRun = useCallback(async () => {
    const runId = activeRunRef.current;
    const recorder = videoRef.current;
    if (!runId || !recorder) {
      setSubmission("error");
      setSubmissionError("التسجيل ما بدأ بشكل صحيح؛ أعد السبيد رن عشان تنحفظ الجولة.");
      return;
    }
    setSubmission("uploading");
    try {
      const recorded = await recorder.stop();
      const userId = (await supabase.auth.getUser()).data.user?.id;
      if (!userId) throw new Error("sign in required");
      activeRunRef.current = null;
      videoRef.current = null;
      pendingUploadRef.current = {
        runId,
        videoPath: `${userId}/${runId}/run.${recorded.extension}`,
        blob: recorded.blob,
        segments: [...segmentsRef.current],
      };
      await uploadOfficialRun();
    } catch {
      activeRunRef.current = null;
      videoRef.current = null;
      setSubmission("error");
      setSubmissionError("تعذر تجهيز الفيديو. أعد السبيد رن على متصفح يدعم تسجيل الفيديو.");
    }
  }, [uploadOfficialRun]);

  const startSpeedrun = useCallback(async () => {
    if (submission === "starting" || submission === "uploading") return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      await navigate({ to: "/auth" });
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !RunVideoRecorder.supported()) {
      setSubmission("error");
      setSubmissionError(
        "متصفحك لا يدعم تسجيل الفيديو المطلوب للمنافسة. جرّب Chrome أو Edge محدّث.",
      );
      return;
    }
    cancelActiveRun();
    setSubmission("starting");
    setSubmissionError("");
    pendingUploadRef.current = null;
    segmentsRef.current = [];
    try {
      const { runId } = await beginRunFn();
      activeRunRef.current = runId;
      setMode("speedrun");
      setSplits([]);
      setLevelIdx(0);
      loadLevel(WORLDS[0] ?? TEST_ROOM);
      videoRef.current = new RunVideoRecorder(canvas, () => ({
        frames: statsRef.current.baseFrames + (runningRef.current ? simRef.current.frame : 0),
        deaths: statsRef.current.baseDeaths + (runningRef.current ? simRef.current.deaths : 0),
        level: statsRef.current.levelLabel,
      }));
      videoRef.current.start();
      setSubmission("recording");
    } catch {
      cancelActiveRun();
      setSubmission("error");
      setSubmissionError("تعذر بدء الجولة المسجلة. تأكد من اتصالك وحاول مرة ثانية.");
    }
  }, [submission, cancelActiveRun, beginRunFn, loadLevel, navigate]);

  useEffect(() => () => videoRef.current?.cancel(), []);

  const startPractice = useCallback(
    (i: number) => {
      setMode("practice");
      setSplits([]);
      setLevelIdx(i);
      loadLevel(PRACTICE_LEVELS[i] ?? TEST_ROOM);
    },
    [loadLevel],
  );

  const toMenu = useCallback(() => {
    cinematicRef.current = null; rendererRef.current.cinematic = null; setCinematic(null);
    runningRef.current = false;
    cancelActiveRun();
    setScreen({ kind: "menu" });
    audio.playMusic("menu");
  }, [cancelActiveRun]);

  const nextLevel = useCallback(() => {
    const ni = levelIdx + 1;
    const lv = levels[ni];
    if (!lv) {
      if (mode === "speedrun") setScreen({ kind: "runDone" });
      else toMenu();
      return;
    }
    setLevelIdx(ni);
    if (mode === "practice") setSplits([]);
    loadLevel(lv);
  }, [levelIdx, levels, mode, loadLevel, toMenu]);

  const restart = useCallback(() => {
    if (mode === "speedrun") void startSpeedrun();
    else {
      setSplits([]);
      loadLevel(level);
    }
  }, [mode, level, startSpeedrun, loadLevel]);

  const onFinish = useCallback(
    (split: Split) => {
      runningRef.current = false;
      setHud(current => ({ ...current, frames: split.frames, deaths: split.deaths }));
      setSplits((prev) => [...prev, split]);
      const isLast = mode === "speedrun" && levelIdx === CAMPAIGN_LEVELS.length - 1;
      if (mode === "speedrun") {
        segmentsRef.current.push({
          levelId: level.id,
          inputRle: recRef.current.encode(),
          finalHash: hashState(simRef.current),
        });
      }
      if (isLast) {
        const total = doneFrames + split.frames;
        setBest((b) => {
          if (b !== null && b <= total) return b;
          localStorage.setItem(BEST_KEY, String(total));
          return total;
        });
      }
      setScreen(isLast ? { kind: "runDone" } : { kind: "levelDone", split });
      if (isLast) void finalizeOfficialRun();
    },
    [mode, levelIdx, doneFrames, level, finalizeOfficialRun],
  );
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // keyboard
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const actionsRef = useRef({ restart, toMenu, nextLevel, startSpeedrun });
  actionsRef.current = { restart, toMenu, nextLevel, startSpeedrun };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const rebinding = bindingKeyRef.current;
      if (rebinding) {
        e.preventDefault();
        if (e.code === "Escape") {
          cancelKeyBinding();
          return;
        }
        updateControls((current) => ({ ...current, keys: { ...current.keys, [rebinding]: [e.code] } }));
        cancelKeyBinding();
        return;
      }
      const sc = screenRef.current.kind;
      if (cinematicRef.current && (e.code === "Enter" || e.code === "Space" || (keyboardInput(e.code, controlsRef.current) & IN_JUMP) !== 0)) {
        if (e.target instanceof HTMLElement && e.target.closest("button")) return;
        e.preventDefault();
        if (!e.repeat) nextCinematicLine();
        return;
      }
      if (e.code === "Escape") {
        if (welcomeOpenRef.current) {
          dismissWelcome();
          return;
        }
        actionsRef.current.toMenu();
        return;
      }
      if (
        e.code === "KeyR" &&
        keyboardInput(e.code, controlsRef.current) === 0 &&
        sc !== "menu" &&
        sc !== "select" &&
        sc !== "top" &&
        sc !== "contest" &&
        sc !== "settings" &&
        sc !== "skins"
      ) {
        if (cinematicRef.current && !cinematicRef.current.canSkip) return;
        actionsRef.current.restart();
        return;
      }
      if (e.code === "Enter") {
        if (sc === "levelDone") {
          actionsRef.current.nextLevel();
          return;
        }
        if (sc === "runDone") {
          void actionsRef.current.startSpeedrun();
          return;
        }
      }
      const bit = keyboardInput(e.code, controlsRef.current);
      if (bit !== 0) {
        keysRef.current |= bit;
        if (sc === "play") e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      const bit = keyboardInput(e.code, controlsRef.current);
      keysRef.current &= ~bit;
    };
    const blur = () => {
      keysRef.current = 0;
      mouseButtonsRef.current = 0;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hudTick = 0;
    const loop = (now: number) => {
      const dt = Math.min(250, now - last);
      last = now;
      const lv = levelRef.current;
      const s = simRef.current;
      const pad = firstGamepad();
      const uiPad = gamepadUiRef.current;
      const padMap = controlsRef.current.gamepad;
      const padConfirm = !!pad?.buttons[padMap.jump]?.pressed || !!pad?.buttons[9]?.pressed;
      const padBack = !!pad?.buttons[padMap.dash]?.pressed || !!pad?.buttons[8]?.pressed;
      const padLeft = (pad?.axes[0] ?? 0) < -0.55 || !!pad?.buttons[padMap.left]?.pressed;
      const padRight = (pad?.axes[0] ?? 0) > 0.55 || !!pad?.buttons[padMap.right]?.pressed;
      const padUp = (pad?.axes[1] ?? 0) < -0.55 || !!pad?.buttons[padMap.up]?.pressed;
      const padDown = (pad?.axes[1] ?? 0) > 0.55 || !!pad?.buttons[padMap.down]?.pressed;
      if (!runningRef.current && pad) {
        if (padConfirm && !uiPad.confirm) {
          const buttons = Array.from(areaRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
          const focused = buttons.find((button) => button === document.activeElement);
          (focused ?? buttons[0])?.click();
        }
        if (padBack && !uiPad.back && screenRef.current.kind !== "menu") actionsRef.current.toMenu();
        const navDirection =
          !uiPad.right && padRight || !uiPad.down && padDown ? 1 :
          !uiPad.left && padLeft || !uiPad.up && padUp ? -1 : 0;
        if (navDirection !== 0) {
          const buttons = Array.from(areaRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
          if (buttons.length) {
            const index = buttons.findIndex((button) => button === document.activeElement);
            buttons[(index + navDirection + buttons.length) % buttons.length]?.focus();
          }
        }
      }
      if (runningRef.current && cinematicRef.current) {
        acc = 0;
        const scene = cinematicRef.current;
        scene.elapsed += dt;
        if (padConfirm && !uiPad.confirm) nextCinematicLine();
        if (++hudTick % 6 === 0 && cinematicRef.current) setCinematic({ ...cinematicRef.current });
      } else if (runningRef.current) {
        acc += dt;
        const { steps, rest } = consumeSteps(acc);
        acc = rest;
        for (let i = 0; i < steps; i++) {
          if (s.finished) break;
          const gamepadInput = readGamepadInput(controlsRef.current);
          const mouseInput = readMouseInput(controlsRef.current, mouseButtonsRef.current);
          let input = keysRef.current | touchRef.current | gamepadInput | mouseInput;
          // A controller's own direction wins; use mouse aim only for keyboard/mouse attacks.
          const keyboardMouseAttack = ((keysRef.current | mouseInput) & IN_ATTACK) !== 0;
          if (controlsRef.current.mouseAim && gamepadInput === 0 && keyboardMouseAttack) {
            input |= readMouseAimInput(canvas, s, rendererRef.current, aimPointerRef.current);
          }
          recordGameplayStep(lv, s, recRef.current, input, cinematicRef.current);
          rendererRef.current.onEvents(s, reduced);
          const ev = s.events;
          if (ev & EV_ATTACK) audio.sfx("punch");
          if (ev & EV_KILL) audio.sfx("kill");
          if (ev & EV_BOMB) audio.sfx("boom");
          else if (ev & (EV_JUMP | EV_WALLJUMP)) audio.sfx("jump");
          if (ev & EV_DASH) audio.sfx("dash");
          if (ev & EV_DIE) audio.sfx("die");
          if (ev & EV_SPRING) audio.sfx("spring");
          if (ev & EV_CHECKPOINT) audio.sfx("checkpoint");
          if (ev & EV_SWITCH) audio.sfx("checkpoint");
          if (ev & EV_BOSS_HIT) audio.sfx("punch");
          if (ev & EV_BOSS_HURT) audio.sfx("die");
          if (ev & EV_BOSS_DEFEAT) audio.sfx("finish");
          if (ev & EV_FINISH) audio.sfx("finish");
          if (s.events & EV_FINISH) {
            onFinishRef.current({
              name: lv.name,
              frames: s.finishFrame,
              deaths: s.deaths,
              verified: verifyReplay(lv, recRef.current.frames, hashState(s)),
            });
          }
          if (s.boss && s.boss.phase !== "dormant" && !bossIntroPlayedRef.current) {
            bossIntroPlayedRef.current = true; beginCinematic("intro"); acc = 0; break;
          }
          if (s.boss?.phase === "defeated" && !bossDefeatPlayedRef.current) {
            bossDefeatPlayedRef.current = true; beginCinematic("defeat"); acc = 0; break;
          }
        }
        if (++hudTick % 6 === 0) {
          setHud({ frames: s.frame, deaths: s.deaths, kills: s.kills, boost: s.boost, switchMask: s.switchMask });
          setBossHealth(s.boss && s.boss.phase !== "dormant" ? { hp: s.boss.hp, playerHp: s.boss.playerHp } : null);
        }
      } else acc = 0;
      Object.assign(uiPad, { confirm: padConfirm, back: padBack, left: padLeft, right: padRight, up: padUp, down: padDown });
      // Rasterize Arabic at display density, not at the 480px simulation resolution.
      // Nearest-neighbour sprite drawing keeps the artwork pixelated; glyphs retain their dots.
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      const zoom = Math.min(width / VIEW_W, height / VIEW_H);
      const renderer = rendererRef.current;
      renderer.viewWidth = width / zoom;
      renderer.viewHeight = height / zoom;
      const displayScale = Math.min(4, Math.max(2, Math.ceil(zoom * window.devicePixelRatio)));
      const renderWidth = Math.ceil(renderer.viewWidth * displayScale);
      const renderHeight = Math.ceil(renderer.viewHeight * displayScale);
      if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
        canvas.width = renderWidth;
        canvas.height = renderHeight;
      }
      ctx.setTransform(displayScale, 0, 0, displayScale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      rendererRef.current.draw(ctx, lv, s);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const touchBtn = (bit: number, glyph: string, ariaLabel: string, cls = "") => (
    <Button
      type="button"
      aria-label={ariaLabel}
      className={`touch-control-button flex size-full min-w-0 touch-none select-none items-center justify-center p-0 text-xl font-black text-white ${cls}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        touchRef.current |= bit;
      }}
      onPointerUp={() => (touchRef.current &= ~bit)}
      onPointerCancel={() => (touchRef.current &= ~bit)}
      onLostPointerCapture={() => (touchRef.current &= ~bit)}
    >
      {glyph}
    </Button>
  );

  const updateJoystick = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const radius = Math.max(1, Math.min(rect.width, rect.height) / 2 - 18);
    const dx = (e.clientX - (rect.left + rect.width / 2)) / radius;
    const dy = (e.clientY - (rect.top + rect.height / 2)) / radius;
    const distance = Math.hypot(dx, dy);
    const x = distance > 1 ? dx / distance : dx;
    const y = distance > 1 ? dy / distance : dy;
    let directions = 0;
    if (distance > 0.22) {
      if (x < -0.3) directions |= IN_LEFT;
      if (x > 0.3) directions |= IN_RIGHT;
      if (y < -0.3) directions |= IN_UP;
      if (y > 0.3) directions |= IN_DOWN;
    }
    const directionMask = IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN;
    touchRef.current = (touchRef.current & ~directionMask) | directions;
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.left = `${50 + x * 29}%`;
      joystickKnobRef.current.style.top = `${50 + y * 29}%`;
    }
  };

  const releaseJoystick = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (joystickPointerRef.current !== e.pointerId) return;
    joystickPointerRef.current = null;
    touchRef.current &= ~(IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN);
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.left = "50%";
      joystickKnobRef.current.style.top = "50%";
    }
  };

  const bigBtn =
    "rounded-xl bg-primary px-8 py-3 text-2xl font-black text-primary-foreground hover:brightness-110";
  const ghostBtn =
    "rounded-xl border-2 border-primary/50 bg-card/60 px-6 py-3 text-xl font-bold hover:bg-card";
  const menuBtn =
    "rounded-xl border-2 border-primary/50 bg-card/80 px-2 py-2 text-sm font-bold hover:border-primary hover:bg-card md:py-3 md:text-lg";
  const panel =
    "absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-background/85 p-3 text-center backdrop-blur-sm";
  const playing = screen.kind === "play";
  const totalFrames = mode === "speedrun" ? doneFrames + (playing ? hud.frames : 0) : hud.frames;
  const totalDeaths = (mode === "speedrun" ? doneDeaths : 0) + (playing ? hud.deaths : 0);
  const showHud = !cinematic && (
    screen.kind === "play" || screen.kind === "levelDone" || screen.kind === "runDone");
  const levelLabel =
    mode === "speedrun"
      ? `${level.boss ? "مواجهة أبوخشم" : `${AR.level} ${level.difficulty ?? 1}/${WORLDS.length}`} · ${level.name}`
      : level.name;
  statsRef.current = { baseFrames: doneFrames, baseDeaths: doneDeaths, levelLabel };

  return (
    <div className="relative h-full w-full min-h-0 overflow-hidden">
      <div ref={areaRef} className="absolute inset-0">
        <div
          className="relative h-full w-full overflow-hidden bg-background"
        >
          <canvas
            ref={canvasRef}
            width={VIEW_W}
            height={VIEW_H}
            className={`absolute inset-0 block h-full w-full bg-background ${screen.kind === "play" && controls.showAimCursor && aimCursorVisible ? "cursor-none" : ""}`}
            onPointerMove={(e) => {
              if (e.pointerType !== "mouse") return;
              aimPointerRef.current = { x: e.clientX, y: e.clientY, active: true };
              positionAimCursor(aimCursorRef.current, e.currentTarget, e.clientX, e.clientY);
              setAimCursorVisible(true);
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== "mouse") return;
              aimPointerRef.current = { x: e.clientX, y: e.clientY, active: true };
              positionAimCursor(aimCursorRef.current, e.currentTarget, e.clientX, e.clientY);
              setAimCursorVisible(true);
              const bound = CONTROL_ACTIONS.some((action) => controlsRef.current.mouse[action] === e.button);
              if (bound && e.button >= 0 && e.button <= 2) {
                e.preventDefault();
                mouseButtonsRef.current |= 1 << e.button;
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerUp={(e) => {
              if (e.pointerType === "mouse" && e.button >= 0 && e.button <= 2) mouseButtonsRef.current &= ~(1 << e.button);
            }}
            onPointerCancel={() => { mouseButtonsRef.current = 0; }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") {
                aimPointerRef.current.active = false;
                setAimCursorVisible(false);
                if (aimCursorRef.current) aimCursorRef.current.style.opacity = "0";
              }
            }}
            onContextMenu={(e) => {
              if (CONTROL_ACTIONS.some((action) => controlsRef.current.mouse[action] === 2)) e.preventDefault();
            }}
            aria-label="ساحة اللعب"
          />

          {playing && cinematic && (
            <div className="pointer-events-none absolute inset-0 z-40" dir="rtl">
              <Button variant="ghost" aria-label="الجملة التالية" className="pointer-events-auto absolute inset-0 h-full w-full rounded-none bg-transparent p-0 hover:bg-transparent" onClick={nextCinematicLine}>
                <span aria-hidden="true" className="absolute bottom-3 left-3 text-accent">←</span>
              </Button>
              <span className="absolute left-2 top-2 bg-background/90 px-2 py-1 text-[10px] font-bold text-accent md:text-xs">المؤقت متوقف</span>
              {cinematic.canSkip && <Button variant="secondary" size="sm" className="pointer-events-auto absolute right-2 top-2 h-7 text-xs" onClick={finishCinematic}>تخطي المشهد ←</Button>}
              <p role="status" className="sr-only">{cinematicLine(cinematic).speaker}: {cinematicLine(cinematic).text}</p>
            </div>
          )}
          {playing && bossHealth && <p className="sr-only" role="status">صحة خشمريتا: {bossHealth.hp} من 12. صحتك: {bossHealth.playerHp} من 3.</p>}

          {screen.kind === "play" && controls.showAimCursor && (
            <div
              ref={aimCursorRef}
              className="game-aim-cursor"
              style={{ left: 0, top: 0, opacity: aimCursorVisible ? 1 : 0 }}
              aria-hidden="true"
            >
              <svg viewBox="0 0 40 40" className="game-aim-cursor__pulse">
                <circle cx="20" cy="20" r="10" fill="none" stroke="#d8a0ff" strokeWidth="1.5" />
                <circle className="game-aim-cursor__orbit" cx="20" cy="20" r="16" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="5 4" />
                <path d="M20 1v7M20 32v7M1 20h7M32 20h7" stroke="#f0d5ff" strokeWidth="2" strokeLinecap="round" />
                <path d="M8 8l5 5M27 27l5 5M32 8l-5 5M13 27l-5 5" stroke="#c084fc" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="20" cy="20" r="2.5" fill="#ffffff" stroke="#a855f7" strokeWidth="1.5" />
              </svg>
            </div>
          )}

          {screen.kind === "menu" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-xl bg-background/70 p-3 text-center backdrop-blur-sm md:gap-4">
              <p className="text-3xl font-black text-primary drop-shadow-[0_0_18px_var(--primary)] md:text-6xl">
                {AR.title}
              </p>
              <div className="grid w-full max-w-xl gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={submission === "starting"}
                  onClick={() => void startSpeedrun()}
                  className="rounded-2xl border-4 border-primary bg-primary/90 p-3 text-primary-foreground hover:brightness-110 disabled:opacity-60 md:p-5"
                >
                  <span className="block text-2xl font-black md:text-3xl">
                    {submission === "starting" ? "جارٍ التجهيز..." : AR.speedrun}
                  </span>
                  <span className="mt-1 block text-xs font-bold md:text-sm">
                    {AR.speedrunDesc} · فيديو تلقائي
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen({ kind: "select" })}
                  className="rounded-2xl border-4 border-accent bg-card/80 p-3 hover:bg-card md:p-5"
                >
                  <span className="block text-2xl font-black text-accent md:text-3xl">
                    {AR.practice}
                  </span>
                  <span className="mt-1 block text-xs font-bold text-muted-foreground md:text-sm">
                    {AR.practiceDesc}
                  </span>
                </button>
              </div>
              <div className="grid w-full max-w-xl grid-cols-2 gap-2 md:grid-cols-5 md:gap-3">
                <button
                  type="button"
                  onClick={() => void navigate({ to: "/leaderboard" })}
                  className={menuBtn}
                >
                  🏆 {AR.topPlayers}
                </button>
                <button
                  type="button"
                  onClick={() => setScreen({ kind: "contest" })}
                  className={menuBtn}
                >
                  💰 {AR.contest}
                </button>
                <button
                  type="button"
                  onClick={() => setScreen({ kind: "settings" })}
                  className={menuBtn}
                >
                  ⚙️ {AR.settings}
                </button>
                <button
                  type="button"
                  onClick={() => void navigate({ to: "/profile" })}
                  className={menuBtn}
                >
                  👤 حسابي
                </button>
                <button
                  type="button"
                  onClick={() => setScreen({ kind: "skins" })}
                  className={`${menuBtn} col-span-2 md:col-span-1`}
                >
                  🎭 الشخصيات
                </button>
              </div>
              {submission === "error" && screen.kind === "menu" && (
                <p
                  role="alert"
                  className="max-w-lg rounded-lg bg-destructive/15 px-3 py-2 text-xs font-bold text-destructive"
                >
                  {submissionError}
                </p>
              )}
              <p className="text-xs font-bold text-muted-foreground md:text-sm">
                {AR.developer}: <span className="text-accent">{AR.devName}</span>
              </p>
            </div>
          )}

          {screen.kind === "top" && (
            <div className={panel}>
              <p className="text-2xl font-black text-primary md:text-4xl">🏆 {AR.topPlayers}</p>
              <div className="w-full max-w-md rounded-xl border-2 border-primary/40 bg-card/80 p-4">
                <p className="text-sm text-muted-foreground">{AR.yourBest}</p>
                <p className="text-3xl font-black text-accent" dir="ltr">
                  {best !== null ? formatTime(best) : "--:--.---"}
                </p>
              </div>
              <p className="max-w-md text-sm text-muted-foreground">{AR.topSoon}</p>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "contest" && (
            <div className={panel}>
              <p className="text-2xl font-black text-primary md:text-4xl">💰 {AR.contestTitle}</p>
              <ul className="w-full max-w-lg space-y-1.5 text-start text-sm font-bold md:text-base">
                {AR.contestRules.map((r) => (
                  <li key={r} className="rounded-lg bg-card/80 px-3 py-1.5">
                    • {r}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "settings" && (
            <div className={panel}>
              <p className="text-2xl font-black text-primary md:text-4xl">⚙️ {AR.settings}</p>
              <div className="w-full max-w-md space-y-4 rounded-xl border-2 border-primary/40 bg-card/80 p-4">
                {(["music", "sfx"] as const).map((k) => (
                  <label key={k} className="block text-start">
                    <span className="flex justify-between font-bold">
                      <span>{k === "music" ? AR.music : AR.sfx}</span>
                      <span className="tabular-nums text-accent">
                        {Math.round(sound[k] * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(sound[k] * 100)}
                      onChange={(e) => changeSound({ [k]: Number(e.target.value) / 100 })}
                      onPointerUp={() => k === "sfx" && audio.sfx("jump")}
                      className="mt-1 w-full accent-primary"
                      aria-label={k === "music" ? AR.music : AR.sfx}
                    />
                  </label>
                ))}
              </div>
              <section className="w-full max-w-2xl rounded-xl border-2 border-primary/40 bg-card/90 p-2 text-start md:p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-black text-primary">أزرار التحكم</h2>
                    <p className="text-[10px] font-bold text-muted-foreground md:text-xs">اضغط على خانة الكيبورد ثم اضغط الزر الجديد.</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold md:text-sm">
                    <input
                      type="checkbox"
                      checked={controls.mouseAim}
                      onChange={(e) => updateControls((current) => ({ ...current, mouseAim: e.target.checked }))}
                      className="size-4 accent-primary"
                    />
                    تصويب الماوس
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold md:text-sm">
                    <input
                      type="checkbox"
                      checked={controls.showAimCursor}
                      onChange={(e) => updateControls((current) => ({ ...current, showAimCursor: e.target.checked }))}
                      className="size-4 accent-primary"
                    />
                    مؤشر التصويب البنفسجي
                  </label>
                </div>
                <p className="mb-2 text-[10px] font-bold text-muted-foreground md:text-xs">
                  عند إطفائه، صوب بالاتجاهات أو بعصا التحكم. الماوس لا يغير تصويب اليد.
                </p>
                <div className="max-h-[42vh] space-y-1 overflow-y-auto pr-1">
                  <div className="grid grid-cols-[minmax(3.5rem,.7fr)_repeat(3,minmax(4rem,1fr))] gap-1 text-center text-[10px] font-black text-muted-foreground md:text-xs">
                    <span>الفعل</span><span>كيبورد</span><span>ماوس</span><span>يد التحكم</span>
                  </div>
                  {CONTROL_ACTIONS.map((action) => (
                    <div key={action} className="grid grid-cols-[minmax(3.5rem,.7fr)_repeat(3,minmax(4rem,1fr))] items-center gap-1">
                      <span className="text-xs font-bold md:text-sm">{ACTION_LABEL[action]}</span>
                      <button
                        type="button"
                        onClick={() => startKeyBinding(action)}
                        className={`truncate rounded-md border px-1 py-1 text-[10px] font-bold md:text-xs ${bindingKey === action ? "border-accent bg-accent/20 text-accent" : "border-primary/40 bg-background/70"}`}
                      >
                        {bindingKey === action ? "اضغط زرًا…" : keysForAction(controls, action).map(displayKey).join(" / ")}
                      </button>
                      <select
                        value={controls.mouse[action] ?? -1}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          updateControls((current) => ({ ...current, mouse: { ...current.mouse, [action]: value < 0 ? null : value } }));
                        }}
                        aria-label={`زر الماوس: ${ACTION_LABEL[action]}`}
                        className="min-w-0 rounded-md border border-primary/40 bg-background/70 px-1 py-1 text-[10px] font-bold md:text-xs"
                      >
                        <option value={-1}>بدون</option>
                        <option value={0}>يسار</option>
                        <option value={1}>وسط</option>
                        <option value={2}>يمين</option>
                      </select>
                      <select
                        value={controls.gamepad[action]}
                        onChange={(e) => updateControls((current) => ({ ...current, gamepad: { ...current.gamepad, [action]: Number(e.target.value) } }))}
                        aria-label={`زر اليد: ${ACTION_LABEL[action]}`}
                        className="min-w-0 rounded-md border border-primary/40 bg-background/70 px-1 py-1 text-[10px] font-bold md:text-xs"
                      >
                        {Array.from({ length: 32 }, (_, button) => (
                          <option key={button} value={button}>{`زر ${button + 1}${button === 0 ? " (A)" : button === 1 ? " (B)" : button === 2 ? " (X)" : button === 3 ? " (Y)" : ""}`}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      cancelKeyBinding();
                      updateControls(() => defaultControlSettings());
                    }}
                    className="rounded-md border border-primary/40 px-2 py-1 text-xs font-bold hover:bg-card"
                  >
                    استعادة الأزرار الافتراضية
                  </button>
                </div>
              </section>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "skins" && (
            <div className={panel.replace("flex flex-col items-center justify-center", "block")}>
              <div className="flex min-h-full flex-col items-center justify-center gap-3">
              <p className="text-2xl font-black text-primary md:text-4xl">🎭 الشخصيات</p>
              <p className="text-xs font-bold text-muted-foreground md:text-sm">
                شخصيات متابعين اكس دريم. الشكل فقط، واللعب نفسه ما يتغير.
              </p>
              <div className="grid w-full max-w-2xl grid-cols-3 gap-2 md:gap-3">
                {SKINS.map((sk) => {
                  const chosen = sk.id === skinId;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => chooseSkin(sk.id)}
                      onPointerEnter={() => setHoverSkin(sk.id)}
                      onPointerLeave={() => setHoverSkin(null)}
                      aria-pressed={chosen}
                      className={`flex flex-col items-center gap-0.5 rounded-xl border-2 bg-card/80 px-1 py-2 hover:bg-card ${chosen ? "border-accent" : "border-primary/40"}`}
                      style={chosen ? { boxShadow: `0 0 18px -4px ${sk.fx.accent}` } : undefined}
                    >
                      <SkinPreview skinId={sk.id} active={chosen || hoverSkin === sk.id} />
                      <span className="text-sm font-black md:text-base">
                        {sk.name}
                        {chosen ? " ✓" : ""}
                      </span>
                      <span className="text-[10px] font-bold text-muted-foreground md:text-xs">
                        {sk.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
              </div>
            </div>
          )}

          {screen.kind === "select" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 overflow-y-auto rounded-xl bg-background/75 p-2 text-center backdrop-blur-sm md:gap-4 md:p-4">
              <p className="text-base font-black text-accent md:text-4xl">{AR.chooseLevel}</p>
              <div className="grid w-full max-w-2xl shrink-0 grid-cols-3 gap-1 md:gap-3">
                {PRACTICE_LEVELS.map((lv, i) => (
                  <Button
                    key={lv.id}
                    type="button"
                    variant="outline"
                    onClick={() => startPractice(i)}
                    className="h-auto flex-col gap-0.5 whitespace-normal rounded-lg border-2 border-primary/50 bg-card/80 px-1 py-1 text-xs font-bold hover:border-primary hover:bg-card md:gap-1 md:px-3 md:py-3 md:text-lg"
                  >
                    {lv.difficulty && (
                      <span className="block text-[9px] text-muted-foreground md:text-xs">
                        {AR.level} {lv.difficulty}
                      </span>
                    )}
                    {lv.name}
                    {lv.difficultyName && <span className="text-[9px] font-bold text-accent md:text-xs">{lv.difficultyName} · {"◆".repeat(lv.difficulty ?? 1)}</span>}
                  </Button>
                ))}
              </div>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "levelDone" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-background/80 text-center">
              <p className="text-3xl font-black text-primary md:text-4xl">{level.boss ? "هزمت أبوخشم!" : AR.levelDone}</p>
              <p className="text-xl font-bold">
                {AR.split}:{" "}
                <span dir="ltr" className="tabular-nums">
                  {formatTime(screen.split.frames)}
                </span>
              </p>
              {mode === "speedrun" && (
                <p className="text-2xl font-black text-accent">
                  {AR.total}:{" "}
                  <span dir="ltr" className="tabular-nums">
                    {formatTime(doneFrames)}
                  </span>
                </p>
              )}
              <p
                className={
                  screen.split.verified ? "text-sm text-accent" : "text-sm text-destructive"
                }
              >
                {screen.split.verified ? AR.verified : AR.mismatch}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                {(mode === "speedrun" || levelIdx < PRACTICE_LEVELS.length - 1) && (
                  <Button type="button" onClick={nextLevel} className={`h-auto ${bigBtn}`}>
                    {levels[levelIdx + 1]?.boss ? "واجه أبوخشم ←" : level.boss ? "كمل للمرحلة الثالثة ←" : AR.next}
                  </Button>
                )}
                {mode === "practice" && (
                  <button type="button" onClick={restart} className={ghostBtn}>
                    {AR.retry}
                  </button>
                )}
                <button type="button" onClick={toMenu} className={ghostBtn}>
                  {AR.menu}
                </button>
              </div>
              <p className="hidden text-xs text-muted-foreground md:block">{AR.enterHint}</p>
            </div>
          )}

          {screen.kind === "runDone" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-background/85 p-3 text-center">
              <p className="text-3xl font-black text-primary md:text-5xl">{AR.runDone}</p>
              <p className="text-3xl font-black text-accent">
                <span dir="ltr" className="tabular-nums">
                  {formatTime(doneFrames)}
                </span>
              </p>
              <ol className="w-full max-w-sm text-sm md:text-base">
                {splits.map((sp, i) => (
                  <li
                    key={sp.name + i}
                    className="flex justify-between border-b border-border py-0.5"
                  >
                    <span>
                      {i + 1}. {sp.name}
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {formatTime(sp.frames)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-sm">
                {AR.deaths}: {doneDeaths} ·{" "}
                {splits.every((sp) => sp.verified) ? AR.verified : AR.mismatch}
              </p>
              {submission === "uploading" && (
                <p role="status" className="rounded-lg bg-muted px-4 py-2 text-sm font-bold">
                  جارٍ رفع الفيديو والتحقق من المراحل الخمس ومواجهة أبوخشم...
                </p>
              )}
              {submission === "pending" && (
                <p
                  role="status"
                  className="rounded-lg bg-accent/15 px-4 py-2 text-sm font-black text-accent"
                >
                  وصلت جولتك للمشرف ✓ ما تنضاف للقائمة إلا بعد قبولها.
                </p>
              )}
              {submission === "error" && (
                <div className="flex flex-col items-center gap-2">
                  <p role="alert" className="max-w-md text-sm font-bold text-destructive">
                    {submissionError}
                  </p>
                  {pendingUploadRef.current && (
                    <button
                      type="button"
                      onClick={() => void uploadOfficialRun()}
                      className="rounded-lg border border-accent px-4 py-1.5 text-sm font-bold text-accent"
                    >
                      أكمل الرفع
                    </button>
                  )}
                </div>
              )}
              <div className="mt-1 flex gap-3">
                <button
                  type="button"
                  disabled={submission === "uploading"}
                  onClick={() => void startSpeedrun()}
                  className={`${bigBtn} disabled:opacity-50`}
                >
                  {AR.again}
                </button>
                <button type="button" onClick={toMenu} className={ghostBtn}>
                  {AR.menu}
                </button>
              </div>
            </div>
          )}

          {showHud && (
            <>
              <div
                className="pointer-events-none absolute left-2 top-2 rounded-lg bg-background/80 px-2 py-0.5 text-sm font-black shadow-lg md:left-3 md:top-3 md:px-3 md:py-1 md:text-lg"
                data-testid="hud-time"
              >
                <span className="text-muted-foreground">
                  {mode === "speedrun" ? AR.total : AR.time}
                </span>{" "}
                <span className="tabular-nums text-primary" dir="ltr">
                  {formatTime(totalFrames)}
                </span>
              </div>
              <div
                className="pointer-events-none absolute right-2 top-2 rounded-lg bg-background/80 px-2 py-0.5 text-sm font-black shadow-lg md:right-3 md:top-3 md:px-3 md:py-1 md:text-lg"
                data-testid="hud-deaths"
              >
                <span className="text-muted-foreground">{AR.deaths}</span>{" "}
                <span className="tabular-nums text-primary">{totalDeaths}</span>
              </div>
              <div className="pointer-events-none absolute left-2 top-10 rounded-lg bg-background/80 px-2 py-0.5 text-xs font-black shadow-lg md:left-3 md:top-14 md:px-3 md:py-1 md:text-sm">
                <span className="text-muted-foreground">قتلى</span>{" "}
                <span className="tabular-nums text-primary">{hud.kills}</span>{" "}
                <span className="ml-1 text-emerald-300">+{hud.boost * 4}%</span>
              </div>
              <div
                className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center md:bottom-3 [@media(pointer:coarse)]:bottom-20"
                data-testid="hud-level"
              >
                <span className="rounded-lg bg-background/70 px-2 py-0.5 text-xs font-bold text-muted-foreground md:text-sm">
                  {mode === "speedrun" && submission === "recording" ? "● REC · " : ""}
                  {levelLabel}
                </span>
              </div>
              {Boolean(level.mechanics?.switches.length) && (
                <div className="pointer-events-none absolute right-2 top-10 flex gap-2 rounded-md bg-background/80 px-2 py-1 text-xs font-bold md:right-3 md:top-14" aria-label="حالة أزرار البوابات">
                  {level.mechanics?.switches.map(button => (
                    <span key={button.id} className={(hud.switchMask & (1 << button.id)) !== 0 ? "text-accent" : "text-muted-foreground"}>
                      {(hud.switchMask & (1 << button.id)) !== 0 ? "◆" : "◇"} {button.id + 1}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          {screen.kind === "menu" && welcomeOpen && (
            <div className="absolute inset-0 z-[80] flex items-center justify-center overflow-y-auto rounded-xl bg-[#080414]/85 p-2 backdrop-blur-md sm:p-4">
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="welcome-title"
                dir="rtl"
                className="relative grid max-h-full w-full max-w-3xl grid-cols-1 items-center gap-3 overflow-y-auto rounded-3xl border border-violet-300/40 bg-gradient-to-br from-[#251044] via-[#11112b] to-[#090916] p-4 text-center shadow-[0_0_50px_-12px_rgba(168,85,247,0.8)] sm:p-6 md:grid-cols-[1.1fr_.9fr] md:gap-6 md:text-right"
              >
                <button
                  type="button"
                  onClick={dismissWelcome}
                  aria-label="إغلاق نافذة الترحيب"
                  className="absolute left-3 top-3 z-10 grid size-8 place-items-center rounded-full border border-white/15 bg-black/30 text-xl font-black text-white/80 hover:bg-white/15 hover:text-white"
                >
                  ×
                </button>
                <div className="space-y-2 pt-5 md:pt-0">
                  <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/30 bg-fuchsia-400/10 px-3 py-1 text-[10px] font-black tracking-widest text-fuchsia-200 sm:text-xs">
                    <span className="size-1.5 animate-pulse rounded-full bg-fuchsia-300" />
                    لعبة من عالم إكس دريم
                  </span>
                  <h2 id="welcome-title" className="text-2xl font-black leading-tight text-white sm:text-3xl md:text-4xl">
                    مستعد تدخل السباق؟
                  </h2>
                  <p className="mx-auto max-w-xl text-xs font-semibold leading-6 text-violet-100/80 sm:text-sm md:mx-0 md:text-base">
                    لعبة منصّات سريعة صُممت لليوتيوبر إكس دريم وأخوه كيمو، من تطوير شاورما جيمر. اختر شخصيتك، اقفز بين المنصات، واجه الأعداء، وحاول تحطم أفضل وقت لك!
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5 pt-1 md:justify-start">
                    {["شخصيات مميزة", "أعداء وتحديات", "سباق مع الوقت"].map((feature) => (
                      <span key={feature} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/80 sm:text-xs">
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative mx-auto w-full max-w-xs">
                  <div className="absolute inset-8 rounded-full bg-violet-500/25 blur-3xl" />
                  <svg viewBox="0 0 260 180" className="relative mx-auto w-full drop-shadow-[0_0_18px_rgba(168,85,247,0.45)]" role="img" aria-label="رسمة يد تحكم بنفسجية">
                    <defs>
                      <linearGradient id="welcome-pad" x1="0" x2="1" y1="0" y2="1">
                        <stop offset="0" stopColor="#d8b4fe" />
                        <stop offset="0.48" stopColor="#8b5cf6" />
                        <stop offset="1" stopColor="#4c1d95" />
                      </linearGradient>
                      <linearGradient id="welcome-pad-face" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="#29214c" />
                        <stop offset="1" stopColor="#111126" />
                      </linearGradient>
                    </defs>
                    <ellipse cx="130" cy="151" rx="83" ry="11" fill="#7c3aed" opacity=".22" />
                    <path d="M78 39h104c16 0 28 10 34 27l19 50c7 19-3 33-18 34-11 1-20-8-30-23l-9-13H82l-9 13c-10 15-19 24-30 23-15-1-25-15-18-34l19-50c6-17 18-27 34-27Z" fill="url(#welcome-pad-face)" stroke="url(#welcome-pad)" strokeWidth="5" />
                    <path d="M75 54h110" stroke="#e9d5ff" strokeWidth="2" opacity=".5" />
                    <path d="M65 79h34M82 62v34" stroke="#e9d5ff" strokeWidth="8" strokeLinecap="round" />
                    <path d="M65 79h34M82 62v34" stroke="#7c3aed" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="181" cy="67" r="7" fill="#fb7185" stroke="#fecdd3" strokeWidth="2" />
                    <circle cx="198" cy="82" r="7" fill="#facc15" stroke="#fef08a" strokeWidth="2" />
                    <circle cx="164" cy="82" r="7" fill="#38bdf8" stroke="#bae6fd" strokeWidth="2" />
                    <circle cx="181" cy="97" r="7" fill="#4ade80" stroke="#bbf7d0" strokeWidth="2" />
                    <circle cx="112" cy="105" r="12" fill="#15152d" stroke="#a78bfa" strokeWidth="3" />
                    <circle cx="112" cy="105" r="4" fill="#c4b5fd" />
                    <circle cx="148" cy="105" r="12" fill="#15152d" stroke="#a78bfa" strokeWidth="3" />
                    <circle cx="148" cy="105" r="4" fill="#c4b5fd" />
                    <path d="M108 48h44" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".65" />
                    <path d="m35 53 4 10 10 4-10 4-4 10-4-10-10-4 10-4 4-10ZM225 34l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" fill="#e9d5ff" />
                    <circle cx="49" cy="111" r="2.5" fill="#f0abfc" />
                    <circle cx="218" cy="112" r="2.5" fill="#67e8f9" />
                  </svg>
                  <div className="relative -mt-1 rounded-xl border border-violet-300/20 bg-black/25 px-3 py-2 text-center">
                    <p className="text-xs font-black text-violet-100 sm:text-sm">شبّك يد التحكم لتجربة أفضل 🎮</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-white/55 sm:text-xs">وتقدر تلعب بالكيبورد والماوس بعد</p>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={dismissWelcome}
                    className="w-full rounded-xl border border-fuchsia-200/50 bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2.5 text-sm font-black text-white shadow-[0_0_24px_-6px_rgba(217,70,239,0.8)] transition hover:brightness-110 sm:text-base"
                  >
                    تمام، خلّنا نلعب!
                  </button>
                  <p className="mt-1.5 text-[9px] font-semibold text-white/40">اضغط Esc للإغلاق</p>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
      {playing && !cinematic && (
        <div dir="ltr" className="touch-controls absolute inset-0 z-50 hidden [@media(pointer:coarse)]:block">
          <div
            ref={joystickRef}
            role="group"
            aria-label="Movement joystick"
            className="touch-joystick pointer-events-auto absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 grid touch-none place-items-center sm:left-5"
            onPointerDown={(e) => {
              if (joystickPointerRef.current !== null) return;
              e.preventDefault();
              joystickPointerRef.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoystick(e);
            }}
            onPointerMove={(e) => {
              if (joystickPointerRef.current === e.pointerId) updateJoystick(e);
            }}
            onPointerUp={releaseJoystick}
            onPointerCancel={releaseJoystick}
            onLostPointerCapture={releaseJoystick}
          >
            <span className="touch-joystick__axis touch-joystick__axis--horizontal" />
            <span className="touch-joystick__axis touch-joystick__axis--vertical" />
            <div ref={joystickKnobRef} className="touch-joystick__knob" />
          </div>

          <div className="touch-control-actions pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 grid size-[clamp(7.5rem,30vw,10rem)] grid-cols-2 grid-rows-2 gap-2 sm:right-5">
            {touchBtn(IN_ATTACK, "✦", "Attack", "touch-control-button--attack")}
            <span />
            {touchBtn(IN_DASH, "⚡", "Dash", "touch-control-button--dash")}
            {touchBtn(IN_JUMP, "↑", "Jump", "touch-control-button--jump")}
          </div>
        </div>
      )}
    </div>
  );
}
