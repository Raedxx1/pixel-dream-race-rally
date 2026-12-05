import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "@/game/input";
import { TEST_ROOM, WORLDS, type Level } from "@/game/level";
import { audio, loadAudioSettings, DEFAULT_AUDIO, type AudioSettings } from "@/game/audio";
import { InputRecorder, verifyReplay } from "@/game/recorder";
import { Renderer, VIEW_H, VIEW_W } from "@/game/render";
import {
  consumeSteps,
  createSim,
  formatTime,
  hashState,
  step,
  EV_BOMB,
  EV_CHECKPOINT,
  EV_DASH,
  EV_DIE,
  EV_FINISH,
  EV_JUMP,
  EV_SPRING,
  EV_WALLJUMP,
  type SimState,
} from "@/game/sim";
import { AR } from "@/game/strings.ar";
import { RunVideoRecorder } from "@/game/video";
import { DEFAULT_SKIN, SKINS, SKIN_STORAGE_KEY, isSkinId, type SkinId } from "@/game/skins";
import { SkinPreview } from "./SkinPreview";
import type { SegmentPayload } from "@/game/run";
import { supabase } from "@/integrations/supabase/client";
import { beginSpeedrun, cancelSpeedrun, submitSpeedrun } from "@/lib/runs.functions";

const KEYMAP: Record<string, number> = {
  ArrowLeft: IN_LEFT,
  KeyA: IN_LEFT,
  ArrowRight: IN_RIGHT,
  KeyD: IN_RIGHT,
  ArrowUp: IN_UP,
  KeyW: IN_UP,
  ArrowDown: IN_DOWN,
  KeyS: IN_DOWN,
  Space: IN_JUMP,
  ShiftLeft: IN_DASH,
  ShiftRight: IN_DASH,
  KeyX: IN_DASH,
  KeyZ: IN_JUMP,
};

const PRACTICE_LEVELS: Level[] = [TEST_ROOM, ...WORLDS];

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
}

type SubmissionState = "idle" | "starting" | "recording" | "uploading" | "pending" | "error";

interface PendingUpload {
  runId: string;
  videoPath: string;
  blob: Blob;
  segments: SegmentPayload[];
}

const BEST_KEY = "xdm-best-run";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef(0);
  const touchRef = useRef(0);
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
  const [hud, setHud] = useState<Hud>({ frames: 0, deaths: 0 });
  const [sound, setSound] = useState<AudioSettings>(DEFAULT_AUDIO);
  const [best, setBest] = useState<number | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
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

  useEffect(() => {
    const s = loadAudioSettings();
    setSound(s);
    audio.setSettings(s);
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

  const levels = mode === "speedrun" ? WORLDS : PRACTICE_LEVELS;
  const level = levels[levelIdx] ?? TEST_ROOM;
  const doneFrames = splits.reduce((a, s) => a + s.frames, 0);
  const doneDeaths = splits.reduce((a, s) => a + s.deaths, 0);

  const loadLevel = useCallback((lv: Level) => {
    levelRef.current = lv;
    simRef.current = createSim(lv);
    recRef.current = new InputRecorder();
    rendererRef.current = new Renderer(skinRef.current);
    keysRef.current = 0;
    runningRef.current = true;
    setHud({ frames: 0, deaths: 0 });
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
      setSplits((prev) => [...prev, split]);
      const isLast = mode === "speedrun" && levelIdx === WORLDS.length - 1;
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
      const sc = screenRef.current.kind;
      if (e.code === "Escape") {
        actionsRef.current.toMenu();
        return;
      }
      if (
        e.code === "KeyR" &&
        sc !== "menu" &&
        sc !== "select" &&
        sc !== "top" &&
        sc !== "contest" &&
        sc !== "settings" &&
        sc !== "skins"
      ) {
        actionsRef.current.restart();
        return;
      }
      if (e.code === "Enter") {
        if (sc === "levelDone") actionsRef.current.nextLevel();
        else if (sc === "runDone") void actionsRef.current.startSpeedrun();
        return;
      }
      const bit = KEYMAP[e.code];
      if (bit !== undefined) {
        keysRef.current |= bit;
        if (sc === "play") e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      const bit = KEYMAP[e.code];
      if (bit !== undefined) keysRef.current &= ~bit;
    };
    const blur = () => {
      keysRef.current = 0;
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
      if (runningRef.current) {
        acc += dt;
        const { steps, rest } = consumeSteps(acc);
        acc = rest;
        for (let i = 0; i < steps; i++) {
          if (s.finished) break;
          const input = keysRef.current | touchRef.current;
          recRef.current.push(input);
          step(lv, s, input);
          rendererRef.current.onEvents(s, reduced);
          const ev = s.events;
          if (ev & EV_BOMB) audio.sfx("boom");
          else if (ev & (EV_JUMP | EV_WALLJUMP)) audio.sfx("jump");
          if (ev & EV_DASH) audio.sfx("dash");
          if (ev & EV_DIE) audio.sfx("die");
          if (ev & EV_SPRING) audio.sfx("spring");
          if (ev & EV_CHECKPOINT) audio.sfx("checkpoint");
          if (ev & EV_FINISH) audio.sfx("finish");
          if (s.events & EV_FINISH) {
            onFinishRef.current({
              name: lv.name,
              frames: s.finishFrame,
              deaths: s.deaths,
              verified: verifyReplay(lv, recRef.current.frames, hashState(s)),
            });
          }
        }
        if (++hudTick % 6 === 0) setHud({ frames: s.frame, deaths: s.deaths });
      } else acc = 0;
      rendererRef.current.draw(ctx, lv, s);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Fit the play field to the largest 16:9 box the page can offer, so the game fills the screen
  // without stretching the pixel art.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const w = Math.max(1, Math.min(r.width, (r.height * VIEW_W) / VIEW_H));
      setBox({ w, h: (w * VIEW_H) / VIEW_W });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  const touchBtn = (bit: number, label: string, cls = "") => (
    <button
      type="button"
      aria-label={label}
      className={`flex h-14 min-w-12 touch-none select-none items-center justify-center rounded-xl border-2 border-primary/60 bg-card/70 px-2 text-base font-bold text-foreground active:bg-primary active:text-primary-foreground ${cls}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        touchRef.current |= bit;
      }}
      onPointerUp={() => (touchRef.current &= ~bit)}
      onPointerCancel={() => (touchRef.current &= ~bit)}
      onLostPointerCapture={() => (touchRef.current &= ~bit)}
    >
      {label}
    </button>
  );

  const bigBtn =
    "rounded-xl bg-primary px-8 py-3 text-2xl font-black text-primary-foreground hover:brightness-110";
  const ghostBtn =
    "rounded-xl border-2 border-primary/50 bg-card/60 px-6 py-3 text-xl font-bold hover:bg-card";
  const menuBtn =
    "rounded-xl border-2 border-primary/50 bg-card/80 px-2 py-2 text-sm font-bold hover:border-primary hover:bg-card md:py-3 md:text-lg";
  const panel =
    "absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-xl bg-background/85 p-3 text-center backdrop-blur-sm";
  const playing = screen.kind === "play";
  const totalFrames = mode === "speedrun" ? doneFrames + (playing ? hud.frames : 0) : hud.frames;
  const totalDeaths = (mode === "speedrun" ? doneDeaths : 0) + (playing ? hud.deaths : 0);
  const showHud =
    screen.kind === "play" || screen.kind === "levelDone" || screen.kind === "runDone";
  const levelLabel =
    mode === "speedrun"
      ? `${AR.level} ${levelIdx + 1}/${WORLDS.length} · ${level.name}`
      : level.name;
  statsRef.current = { baseFrames: doneFrames, baseDeaths: doneDeaths, levelLabel };

  return (
    <div className="flex h-full w-full min-h-0 flex-col gap-2">
      <div ref={areaRef} className="relative flex min-h-0 flex-1 items-center justify-center">
        <div
          className="relative aspect-video max-h-full max-w-full w-full overflow-hidden rounded-xl border-4 border-primary/40 bg-black shadow-[0_0_60px_-10px_var(--primary)]"
          style={box.w > 0 ? { width: box.w, height: box.h } : undefined}
        >
          <canvas
            ref={canvasRef}
            width={VIEW_W}
            height={VIEW_H}
            className="absolute inset-0 block h-full w-full bg-black [image-rendering:pixelated]"
            aria-label="ساحة اللعب"
          />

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
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "skins" && (
            <div className={panel}>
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
          )}

          {screen.kind === "select" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-xl bg-background/75 p-4 text-center backdrop-blur-sm">
              <p className="text-2xl font-black text-accent md:text-4xl">{AR.chooseLevel}</p>
              <div className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-3">
                {PRACTICE_LEVELS.map((lv, i) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => startPractice(i)}
                    className="rounded-xl border-2 border-primary/50 bg-card/80 px-3 py-4 text-lg font-bold hover:border-primary hover:bg-card"
                  >
                    {i > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {AR.level} {i}
                      </span>
                    )}
                    {lv.name}
                  </button>
                ))}
              </div>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.back}
              </button>
            </div>
          )}

          {screen.kind === "levelDone" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-background/80 text-center">
              <p className="text-3xl font-black text-primary md:text-4xl">{AR.levelDone}</p>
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
                  <button type="button" onClick={nextLevel} className={bigBtn}>
                    {AR.next}
                  </button>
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
                  جارٍ رفع الفيديو والتحقق من المراحل الخمس...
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
              <div
                className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center md:bottom-3"
                data-testid="hud-level"
              >
                <span className="rounded-lg bg-background/70 px-2 py-0.5 text-xs font-bold text-muted-foreground md:text-sm">
                  {mode === "speedrun" && submission === "recording" ? "● REC · " : ""}
                  {levelLabel}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
      <p className="hidden text-center text-xs text-muted-foreground md:block">{AR.controls}</p>
      {/* Touch controls: left cluster = movement, right cluster = actions (screen order in LTR). */}
      <div dir="ltr" className="flex w-full items-end justify-between gap-1 px-1 pb-1 md:hidden">
        <div className="flex gap-2">
          {touchBtn(IN_LEFT, "←")}
          {touchBtn(IN_DOWN, "↓")}
          {touchBtn(IN_UP, "↑")}
          {touchBtn(IN_RIGHT, "→")}
        </div>
        <div className="flex gap-2">
          {touchBtn(IN_DASH, "⚡")}
          {touchBtn(IN_JUMP, "قفز", "px-4")}
        </div>
      </div>
    </div>
  );
}
