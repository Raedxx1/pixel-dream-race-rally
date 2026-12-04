import { useCallback, useEffect, useRef, useState } from "react";

import { IN_BOMB, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "@/game/input";
import { TEST_ROOM, WORLDS, type Level } from "@/game/level";
import { InputRecorder, verifyReplay } from "@/game/recorder";
import { Renderer, VIEW_H, VIEW_W } from "@/game/render";
import { consumeSteps, createSim, formatTime, hashState, step, EV_FINISH, type SimState } from "@/game/sim";
import { AR } from "@/game/strings.ar";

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
  KeyZ: IN_BOMB,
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
  | { kind: "play" }
  | { kind: "levelDone"; split: Split }
  | { kind: "runDone" };

interface Hud {
  frames: number;
  deaths: number;
}

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef(0);
  const touchRef = useRef(0);
  const levelRef = useRef<Level>(WORLDS[0] ?? TEST_ROOM);
  const simRef = useRef<SimState>(createSim(levelRef.current));
  const recRef = useRef(new InputRecorder());
  const rendererRef = useRef(new Renderer());
  const runningRef = useRef(false);
  const [mode, setMode] = useState<Mode>("speedrun");
  const [levelIdx, setLevelIdx] = useState(0);
  const [splits, setSplits] = useState<Split[]>([]);
  const [screen, setScreen] = useState<Screen>({ kind: "menu" });
  const [hud, setHud] = useState<Hud>({ frames: 0, deaths: 0 });

  const levels = mode === "speedrun" ? WORLDS : PRACTICE_LEVELS;
  const level = levels[levelIdx] ?? TEST_ROOM;
  const doneFrames = splits.reduce((a, s) => a + s.frames, 0);
  const doneDeaths = splits.reduce((a, s) => a + s.deaths, 0);

  const loadLevel = useCallback((lv: Level) => {
    levelRef.current = lv;
    simRef.current = createSim(lv);
    recRef.current = new InputRecorder();
    rendererRef.current = new Renderer();
    keysRef.current = 0;
    runningRef.current = true;
    setHud({ frames: 0, deaths: 0 });
    setScreen({ kind: "play" });
  }, []);

  const startSpeedrun = useCallback(() => {
    setMode("speedrun");
    setSplits([]);
    setLevelIdx(0);
    loadLevel(WORLDS[0] ?? TEST_ROOM);
  }, [loadLevel]);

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
    setScreen({ kind: "menu" });
  }, []);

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
    if (mode === "speedrun") startSpeedrun();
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
      setScreen(isLast ? { kind: "runDone" } : { kind: "levelDone", split });
    },
    [mode, levelIdx],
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
      if (e.code === "KeyR" && sc !== "menu" && sc !== "select") {
        actionsRef.current.restart();
        return;
      }
      if (e.code === "Enter") {
        if (sc === "levelDone") actionsRef.current.nextLevel();
        else if (sc === "runDone") actionsRef.current.startSpeedrun();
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

  const touchBtn = (bit: number, label: string, cls = "") => (
    <button
      type="button"
      aria-label={label}
      className={`flex h-14 min-w-14 touch-none select-none items-center justify-center rounded-xl border-2 border-primary/60 bg-card/70 px-3 text-lg font-bold text-foreground active:bg-primary active:text-primary-foreground ${cls}`}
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

  const bigBtn = "rounded-xl bg-primary px-8 py-3 text-2xl font-black text-primary-foreground hover:brightness-110";
  const ghostBtn = "rounded-xl border-2 border-primary/50 bg-card/60 px-6 py-3 text-xl font-bold hover:bg-card";
  const playing = screen.kind === "play";
  const totalFrames = mode === "speedrun" ? doneFrames + (playing ? hud.frames : 0) : hud.frames;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="grid w-full max-w-[960px] grid-cols-3 items-center gap-4 font-bold">
        <div className="text-lg" data-testid="hud-time">
          {mode === "speedrun" ? AR.total : AR.time}:{" "}
          <span className="tabular-nums text-primary" dir="ltr">
            {formatTime(totalFrames)}
          </span>
        </div>
        <div className="text-center text-lg" data-testid="hud-level">
          {screen.kind === "menu" || screen.kind === "select"
            ? ""
            : mode === "speedrun"
              ? `${AR.level} ${levelIdx + 1}/${WORLDS.length} · ${level.name}`
              : level.name}
        </div>
        <div className="text-end text-lg" data-testid="hud-deaths">
          {AR.deaths}:{" "}
          <span className="tabular-nums text-primary">{(mode === "speedrun" ? doneDeaths : 0) + (playing ? hud.deaths : 0)}</span>
        </div>
      </div>
      <div className="relative w-full max-w-[960px]">
        <canvas
          ref={canvasRef}
          width={VIEW_W}
          height={VIEW_H}
          className="block aspect-video w-full rounded-xl border-4 border-primary/40 bg-black shadow-[0_0_60px_-10px_var(--primary)] [image-rendering:pixelated]"
          aria-label="ساحة اللعب"
        />

        {screen.kind === "menu" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-xl bg-background/70 p-4 text-center backdrop-blur-sm">
            <p className="text-3xl font-black text-primary md:text-5xl">{AR.title}</p>
            <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
              <button type="button" onClick={startSpeedrun} className="rounded-2xl border-4 border-primary bg-primary/90 p-5 text-primary-foreground hover:brightness-110">
                <span className="block text-3xl font-black">{AR.speedrun}</span>
                <span className="mt-1 block text-sm font-bold">{AR.speedrunDesc}</span>
              </button>
              <button type="button" onClick={() => setScreen({ kind: "select" })} className="rounded-2xl border-4 border-accent bg-card/80 p-5 hover:bg-card">
                <span className="block text-3xl font-black text-accent">{AR.practice}</span>
                <span className="mt-1 block text-sm font-bold text-muted-foreground">{AR.practiceDesc}</span>
              </button>
            </div>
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
                  {i > 0 && <span className="block text-xs text-muted-foreground">{AR.level} {i}</span>}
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
              {AR.split}: <span dir="ltr" className="tabular-nums">{formatTime(screen.split.frames)}</span>
            </p>
            {mode === "speedrun" && (
              <p className="text-2xl font-black text-accent">
                {AR.total}: <span dir="ltr" className="tabular-nums">{formatTime(doneFrames)}</span>
              </p>
            )}
            <p className={screen.split.verified ? "text-sm text-accent" : "text-sm text-destructive"}>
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
              <span dir="ltr" className="tabular-nums">{formatTime(doneFrames)}</span>
            </p>
            <ol className="w-full max-w-sm text-sm md:text-base">
              {splits.map((sp, i) => (
                <li key={sp.name + i} className="flex justify-between border-b border-border py-0.5">
                  <span>
                    {i + 1}. {sp.name}
                  </span>
                  <span dir="ltr" className="tabular-nums">{formatTime(sp.frames)}</span>
                </li>
              ))}
            </ol>
            <p className="text-sm">
              {AR.deaths}: {doneDeaths} · {splits.every((sp) => sp.verified) ? AR.verified : AR.mismatch}
            </p>
            <div className="mt-1 flex gap-3">
              <button type="button" onClick={startSpeedrun} className={bigBtn}>
                {AR.again}
              </button>
              <button type="button" onClick={toMenu} className={ghostBtn}>
                {AR.menu}
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="hidden text-sm text-muted-foreground md:block">{AR.controls}</p>
      {/* Touch controls: left cluster = movement, right cluster = actions (screen order in LTR). */}
      <div dir="ltr" className="flex w-full max-w-[960px] items-end justify-between gap-4 md:hidden">
        <div className="flex gap-2">
          {touchBtn(IN_LEFT, "←")}
          {touchBtn(IN_DOWN, "↓")}
          {touchBtn(IN_UP, "↑")}
          {touchBtn(IN_RIGHT, "→")}
        </div>
        <div className="flex gap-2">
          {touchBtn(IN_BOMB, "💥")}
          {touchBtn(IN_DASH, "⚡")}
          {touchBtn(IN_JUMP, "قفز", "min-w-20")}
        </div>
      </div>
    </div>
  );
}
