import { useCallback, useEffect, useRef, useState } from "react";

import { IN_BOMB, IN_DASH, IN_DOWN, IN_JUMP, IN_LEFT, IN_RIGHT, IN_UP } from "@/game/input";
import { TEST_ROOM, TEST_ROOM_SIGNS } from "@/game/level";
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

interface Result {
  frames: number;
  deaths: number;
  verified: boolean;
  rleLength: number;
}

interface Hud {
  frames: number;
  deaths: number;
}

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef(0);
  const touchRef = useRef(0);
  const simRef = useRef<SimState>(createSim(TEST_ROOM));
  const recRef = useRef(new InputRecorder());
  const rendererRef = useRef(new Renderer());
  const [hud, setHud] = useState<Hud>({ frames: 0, deaths: 0 });
  const [result, setResult] = useState<Result | null>(null);

  const restart = useCallback(() => {
    simRef.current = createSim(TEST_ROOM);
    recRef.current = new InputRecorder();
    rendererRef.current = new Renderer();
    setResult(null);
    setHud({ frames: 0, deaths: 0 });
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "KeyR") {
        restart();
        return;
      }
      const bit = KEYMAP[e.code];
      if (bit !== undefined) {
        keysRef.current |= bit;
        e.preventDefault();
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
  }, [restart]);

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
      acc += Math.min(250, now - last);
      last = now;
      const { steps, rest } = consumeSteps(acc);
      acc = rest;
      const s = simRef.current;
      for (let i = 0; i < steps; i++) {
        if (s.finished) break;
        const input = keysRef.current | touchRef.current;
        recRef.current.push(input);
        step(TEST_ROOM, s, input);
        rendererRef.current.onEvents(s, reduced);
        if (s.events & EV_FINISH) {
          const frames = recRef.current.frames;
          setResult({
            frames: s.finishFrame,
            deaths: s.deaths,
            verified: verifyReplay(TEST_ROOM, frames, hashState(s)),
            rleLength: recRef.current.encode().length,
          });
        }
      }
      rendererRef.current.draw(ctx, TEST_ROOM, TEST_ROOM_SIGNS, s);
      if (++hudTick % 6 === 0) setHud({ frames: s.frame, deaths: s.deaths });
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

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex w-full max-w-[960px] items-center justify-between gap-4 font-bold">
        <div className="text-lg" data-testid="hud-time">
          {AR.time}: <span className="tabular-nums text-primary" dir="ltr">{formatTime(hud.frames)}</span>
        </div>
        <div className="text-lg" data-testid="hud-deaths">
          {AR.deaths}: <span className="tabular-nums text-primary">{hud.deaths}</span>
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
        {result && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-background/85 text-center">
            <p className="text-4xl font-black text-primary">{AR.finish}</p>
            <p className="text-2xl font-bold">
              {AR.time}: <span dir="ltr" className="tabular-nums">{formatTime(result.frames)}</span>
            </p>
            <p className="text-lg">
              {AR.deaths}: {result.deaths}
            </p>
            <p className={result.verified ? "text-accent" : "text-destructive"}>
              {result.verified ? AR.verified : AR.mismatch}
            </p>
            <p className="text-sm text-muted-foreground">
              {AR.replaySize}: {result.rleLength} · {result.frames} {AR.frames}
            </p>
            <button
              type="button"
              onClick={restart}
              className="mt-2 rounded-xl bg-primary px-8 py-3 text-2xl font-black text-primary-foreground hover:brightness-110"
            >
              {AR.again}
            </button>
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
