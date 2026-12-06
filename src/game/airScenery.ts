// Endless-loop pixel-art New York harbor skyline for Solatri's 3-phase aerial battle:
// Phase 1: vivid blue sky, pastel rainbow, fluffy clouds, intact skyline & sea.
// Phase 2: dark wartime sky, burning/exploding skyline, rising smoke & embers.
// Phase 3: apocalyptic storm sky, collapsed ruins, heavy smoke, ash & lightning.
import type { AirBossPhase } from "./airBoss";
import {
  drawLibertyLandmark,
  drawPixelCloud,
  drawRainbow,
  drawTower,
  drawUsFlag,
  drawWater,
  FAR_TOWERS,
  MAIN_TOWERS,
  SKYLINE_SPAN,
  type SceneryStage,
} from "./airSceneryArt";

function phaseStage(phase: AirBossPhase): SceneryStage {
  if (phase === "p3" || phase === "t23") return 3;
  if (phase === "p2" || phase === "t12") return 2;
  return 1;
}

export function drawAirScenery(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: number,
  phase: AirBossPhase,
  dodging: boolean,
  reducedMotion: boolean,
): void {
  const stage = phaseStage(phase);
  const waterY = h - 24;
  // Keep the flight readable with gentle drift when motion reduction is enabled;
  // flashes, explosions and dodge streaks remain disabled below.
  const animFrame = reducedMotion ? frame * 0.2 : frame;

  // 1. Sky gradient by phase
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (stage === 3) {
    grad.addColorStop(0, "#090a16");
    grad.addColorStop(0.55, "#1f192b");
    grad.addColorStop(1, "#521c22");
  } else if (stage === 2) {
    grad.addColorStop(0, "#14162e");
    grad.addColorStop(0.55, "#4d1e32");
    grad.addColorStop(1, "#a83824");
  } else {
    grad.addColorStop(0, "#0582e6");
    grad.addColorStop(0.65, "#1296f2");
    grad.addColorStop(1, "#3eb6ff");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft lightning flash in phase 3 (<= 3 Hz, respects reducedMotion)
  if (stage === 3 && !reducedMotion && frame % 180 >= 174 && frame % 180 <= 176) {
    ctx.fillStyle = "rgba(220, 235, 255, 0.16)";
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Rainbow arch on the right (bright in phase 1, faded ghost in phase 2, gone in phase 3)
  if (stage === 1) {
    drawRainbow(ctx, w * 0.72, waterY - 22, Math.min(w, h) * 0.56, 0.88);
  } else if (stage === 2) {
    drawRainbow(ctx, w * 0.72, waterY - 22, Math.min(w, h) * 0.56, 0.16);
  }

  // 3. Endless drifting upper & mid-sky cloud layers
  const hiSpan = w + 180;
  const hiOff = (animFrame * (stage === 1 ? 0.32 : 0.58)) % hiSpan;
  for (let i = 0; i < 8; i++) {
    const cx = ((i * (hiSpan / 8) - hiOff) % hiSpan + hiSpan) % hiSpan - 90;
    const cy = 22 + (i % 4) * 20;
    drawPixelCloud(ctx, cx, cy, i % 3 === 0 ? 1.5 : 1.1, stage);
  }

  // 4. Far silhouette skyline (endless slow parallax loop)
  const reps = Math.ceil(w / SKYLINE_SPAN) + 2;
  const farOff = (animFrame * (stage === 1 ? 0.38 : 0.58)) % SKYLINE_SPAN;
  for (let rep = 0; rep < reps; rep++) {
    for (const t of FAR_TOWERS) {
      const bx = t.x + rep * SKYLINE_SPAN - farOff;
      if (bx + t.w < -16 || bx > w + 16) continue;
      drawTower(ctx, bx, waterY, t, stage, animFrame, reducedMotion);
    }
  }

  // 4b. Mid-altitude clouds drifting behind the main skyline
  const midSpan = w + 200;
  const midOff = (animFrame * (stage === 1 ? 0.55 : 0.88)) % midSpan;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * (midSpan / 6) - midOff) % midSpan + midSpan) % midSpan - 100;
    const cy = 88 + (i % 3) * 26;
    drawPixelCloud(ctx, cx, cy, i % 2 === 0 ? 1.7 : 1.3, stage);
  }

  // 5. Main New York skyline + Statue of Liberty (endless parallax loop)
  const mainOff = (animFrame * (stage === 1 ? 0.8 : 1.15)) % SKYLINE_SPAN;
  for (let rep = 0; rep < reps; rep++) {
    for (const t of MAIN_TOWERS) {
      const bx = t.x + rep * SKYLINE_SPAN - mainOff;
      if (bx + t.w < -24 || bx > w + 24) continue;
      drawTower(ctx, bx, waterY, t, stage, animFrame, reducedMotion);
    }
    const libX = 218 + rep * SKYLINE_SPAN - mainOff;
    if (libX > -30 && libX < w + 30) {
      drawLibertyLandmark(ctx, libX, waterY, stage, animFrame, reducedMotion);
    }
  }

  // 6. Endless scrolling foreground horizon cloud bank
  const lowSpan = w + 240;
  const lowOff = (animFrame * (stage === 1 ? 1.15 : 1.65)) % lowSpan;
  for (let i = 0; i < 9; i++) {
    const cx = ((i * (lowSpan / 9) - lowOff) % lowSpan + lowSpan) % lowSpan - 120;
    const cy = waterY - 6 - (i % 3) * 8;
    drawPixelCloud(ctx, cx, cy, i % 2 === 0 ? 2.2 : 1.7, stage);
  }

  // 7. Animated harbor water
  drawWater(ctx, w, h, waterY, stage, animFrame, reducedMotion);

  // 8. Flags travel with the skyline and re-enter in the same seamless loop.
  for (let rep = 0; rep < reps; rep++) {
    const flagX = 34 + rep * SKYLINE_SPAN - mainOff;
    if (flagX < -48 || flagX > w + 8) continue;
    drawUsFlag(ctx, h, stage, animFrame, reducedMotion, flagX);
  }

  // 9. Wartime embers (p2) and falling ash + glowing sparks (p3)
  if (stage >= 2) {
    const count = stage === 3 ? 28 : 18;
    for (let i = 0; i < count; i++) {
      const px = ((i * 53 - animFrame * (0.7 + (i % 3) * 0.35)) % w + w) % w;
      const py =
        stage === 2
          ? ((h - ((i * 37 + animFrame * (0.6 + (i % 2) * 0.4)) % h)) + h) % h
          : ((i * 29 + animFrame * (0.45 + (i % 3) * 0.25)) % h);
      ctx.fillStyle =
        stage === 2
          ? i % 3 === 0 ? "#ffd166" : "#ff6b35"
          : i % 4 === 0 ? "#ff5c38" : "rgba(210, 214, 224, 0.65)";
      ctx.fillRect(Math.round(px), Math.round(py), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
  }

  // 10. Speed streaks during dodge roll
  if (dodging && !reducedMotion) {
    ctx.fillStyle = "rgba(62, 232, 255, 0.35)";
    for (let i = 0; i < 6; i++) {
      const sy = 24 + ((i * 43 + frame * 7) % (h - 48));
      ctx.fillRect(0, sy, w, 1);
    }
  }
}