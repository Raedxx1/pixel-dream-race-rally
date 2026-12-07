// Renderer for Solatri aerial fight, HUD, entrance banner, and story scenes.
import { AIR_SUB, SOLATRI_TUNING } from "./airBoss";
import type { AirState } from "./air";
import {
  drawAirBomb,
  drawAirHazard,
  drawAirMine,
  drawCharacterPlane,
  drawEnemyProjectile,
  drawMegaRocket,
  drawPlayerBullet,
  drawPlayerRocket,
  drawSolatriParachutist,
  drawSolatriPortrait,
  drawThunderRig,
  type SolatriExpr,
} from "./airArt";
import { drawAirScenery } from "./airScenery";
import { cinematicLine, cinematicLineCount, type BossCinematic } from "./bossCinematic";
import { AR } from "./strings.ar";
import type { SimState } from "./sim";
import type { SkinId } from "./skins";

export function drawAirBattle(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  air: AirState,
  skinId: SkinId,
  w: number,
  h: number,
  reducedMotion: boolean,
  sceneryFrame: number = s.frame,
): void {
  const b = air.boss;
  const p = air.plane;
  const frame = s.frame;

  // 1. Scenery
  drawAirScenery(ctx, w, h, sceneryFrame, b.phase, p.dodgeTimer > 0, reducedMotion);

  // 2. Shockwave ring (Mega-Rocket destroy or Earthquake card)
  if (air.shockwaveTimer > 0) {
    const prog = 1 - air.shockwaveTimer / 24;
    ctx.strokeStyle = "rgba(62, 232, 255, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(Math.floor(p.x / AIR_SUB), Math.floor(p.y / AIR_SUB), 24 + prog * 260, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Lasers (warning line -> 12 px beam)
  for (const l of b.lasers) {
    const bx = Math.floor(b.x / AIR_SUB);
    if (l.warnTimer > 0) {
      if (reducedMotion || l.warnTimer % 6 < 4) {
        ctx.fillStyle = "rgba(255, 68, 85, 0.75)";
        ctx.fillRect(0, l.y - 1, bx, 2);
      }
    } else if (l.activeTimer > 0) {
      ctx.fillStyle = "#ff3b5c";
      ctx.fillRect(0, l.y - 6, bx, 12);
      ctx.fillStyle = "#fff5f5";
      ctx.fillRect(0, l.y - 2, bx, 4);
    }
  }

  // 4. Crosshair lock (A2 Rocket Pods)
  if (b.lockTimer > 0) {
    const lx = Math.floor(b.lockX / AIR_SUB);
    const ly = Math.floor(b.lockY / AIR_SUB);
    ctx.strokeStyle = "#ff4455";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(lx, ly, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff4455";
    ctx.fillRect(lx - 13, ly - 1, 26, 2);
    ctx.fillRect(lx - 1, ly - 13, 2, 26);
  }

  // 5. Explosion hazards: layered pixel fire, sparks, and a fading blast radius.
  for (const hz of b.hazards) drawAirHazard(ctx, hz, reducedMotion);

  // 6. Mines (yellow corners = shootable)
  for (const m of b.mines) drawAirMine(ctx, m, reducedMotion);

  // 7. Bombs
  for (const bm of b.bombs) drawAirBomb(ctx, bm, reducedMotion);

  // 8. Drones
  for (const d of b.drones) {
    const dx = Math.floor(d.x / AIR_SUB);
    const dy = Math.floor(d.y / AIR_SUB);
    ctx.fillStyle = d.hitFlash > 0 ? "#ffffff" : "#2b3245";
    ctx.fillRect(dx - 9, dy - 7, 18, 14);
    ctx.strokeStyle = "#f2c12e";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx - 9.5, dy - 7.5, 19, 15);
    ctx.fillStyle = "#ff4455";
    ctx.fillRect(dx - 5, dy - 2, 4, 4);
  }

  // 9. Mega-Rocket (Phase 3)
  if (b.megaRocket?.active) drawMegaRocket(ctx, b.megaRocket, reducedMotion);

  // 10. Boss (Thunder Rig + Solatri)
  if (b.phase !== "defeated") {
    drawThunderRig(ctx, Math.floor(b.x / AIR_SUB), Math.floor(b.y / AIR_SUB), {
      frame,
      phase: b.phase,
      attack: b.attack,
      attackTimer: b.attackTimer,
      hitFlash: b.hitFlash,
      overheat: b.overheat,
      taunting: b.tauntTimer > 0,
    });
  }

  // 11. Player gun tracers and the large charged rocket
  for (const pb of air.playerBullets) drawPlayerBullet(ctx, pb, reducedMotion);
  for (const rk of air.rockets) drawPlayerRocket(ctx, rk, reducedMotion);

  // 12. Boss slugs, shrapnel, homing missiles, and rocket pods
  for (const eb of b.bullets) drawEnemyProjectile(ctx, eb, reducedMotion);

  // 13. Player plane
  if (s.deadTimer === 0) {
    const blinkHide = s.invuln > 0 && Math.floor(s.invuln / 4) % 2 === 1;
    if (!blinkHide) {
      drawCharacterPlane(ctx, skinId, Math.floor(p.x / AIR_SUB), Math.floor(p.y / AIR_SUB), {
        frame,
        vy: p.vy,
        vx: p.vx,
        dodgeTimer: p.dodgeTimer,
        fireFlash: p.fireFlash,
        rocketFlash: p.rocketFlash,
        charge: p.charge,
        hitFlash: p.hitFlash,
        secondWindFlash: p.secondWindFlash,
        focus: p.focus,
        hearts: p.hearts,
        spawnTimer: p.spawnTimer,
      });
    }
  } else {
    // A short spin gives way to a blocky cartoon explosion before the phase checkpoint.
    const crashAge = SOLATRI_TUNING.crashFrames - s.deadTimer;
    const crashX = Math.floor(p.x / AIR_SUB);
    const crashY = Math.floor(p.y / AIR_SUB);
    if (crashAge < 18) {
      ctx.save();
      ctx.translate(crashX, crashY);
      ctx.rotate(crashAge * 0.18);
      drawCharacterPlane(ctx, skinId, 0, 0, {
        frame,
        vy: p.vy,
        vx: p.vx,
        dodgeTimer: 0,
        fireFlash: 0,
        rocketFlash: 0,
        charge: 0,
        hitFlash: 0,
        secondWindFlash: 0,
        focus: false,
        hearts: 0,
        spawnTimer: 0,
      });
      ctx.restore();
    }
    const cr = 6 + crashAge;
    ctx.fillStyle = "rgba(255, 140, 46, 0.72)";
    ctx.beginPath();
    ctx.arc(crashX, crashY, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(crashX, crashY, Math.max(3, cr - 7), 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const distance = 8 + crashAge * 1.4;
      ctx.fillStyle = i % 2 ? "#ff8c2e" : "#f2c12e";
      ctx.fillRect(
        Math.round(crashX + Math.cos(a) * distance),
        Math.round(crashY + Math.sin(a) * distance),
        4,
        4,
      );
    }
  }

  // 14. Taunt speech bubble
  if (b.tauntTimer > 0 && b.phase !== "defeated") {
    const text = AR.solatriTaunts[b.tauntId] ?? AR.solatriTaunts[0];
    const tx = Math.min(w - 78, Math.floor(b.x / AIR_SUB) - 24);
    const ty = Math.max(42, Math.floor(b.y / AIR_SUB) - 52);
    ctx.fillStyle = "rgba(15, 18, 30, 0.9)";
    ctx.fillRect(tx - 54, ty - 14, 108, 20);
    ctx.strokeStyle = "#f2c12e";
    ctx.lineWidth = 1;
    ctx.strokeRect(tx - 54.5, ty - 14.5, 109, 21);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, tx, ty - 1);
  }

  // 15. Entrance "تحذير!" banner & name card
  if (b.phase === "entrance") {
    ctx.fillStyle = "rgba(14, 10, 24, 0.78)";
    ctx.fillRect(0, h / 2 - 34, w, 68);
    ctx.fillStyle = "#ff4455";
    ctx.fillRect(0, h / 2 - 34, w, 3);
    ctx.fillRect(0, h / 2 + 31, w, 3);
    ctx.fillStyle = "#f2c12e";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(AR.solatriWarning, w / 2, h / 2 - 10);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(`${AR.solatriName} — ${AR.solatriSubtitle}`, w / 2, h / 2 + 16);
  }

  // 16. HUD
  drawAirHud(ctx, s, air, w);
}

function drawAirHud(ctx: CanvasRenderingContext2D, s: SimState, air: AirState, w: number): void {
  const b = air.boss;
  const p = air.plane;

  // Top Boss HP Bar with 3 phase segments
  const barW = 240;
  const barX = Math.floor((w - barW) / 2);
  const barY = 10;
  ctx.fillStyle = "rgba(12, 14, 24, 0.82)";
  ctx.fillRect(barX - 2, barY - 2, barW + 4, 14);
  const ratio = Math.max(0, b.hp / SOLATRI_TUNING.bossHp);
  ctx.fillStyle = b.overheat ? "#f2c12e" : b.phase === "p3" ? "#ff3b5c" : "#e63946";
  ctx.fillRect(barX, barY, Math.round(barW * ratio), 10);
  // Phase segment ticks at 1/3 and 2/3
  ctx.fillStyle = "#0e101c";
  ctx.fillRect(barX + Math.floor(barW / 3), barY, 2, 10);
  ctx.fillRect(barX + Math.floor((barW * 2) / 3), barY, 2, 10);

  const phaseLabel =
    b.phase === "p3" || b.phase === "t23"
      ? AR.solatriPhases.p3
      : b.phase === "p2" || b.phase === "t12"
        ? AR.solatriPhases.p2
        : AR.solatriPhases.p1;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${AR.solatriName} · ${phaseLabel}${b.overheat ? "  x2!" : ""}`, w / 2, barY + 21);

  // Player Hearts & Shields (top-left)
  for (let i = 0; i < SOLATRI_TUNING.playerHearts; i++) {
    ctx.fillStyle = i < p.hearts ? "#ff4455" : "#3a2430";
    ctx.fillRect(10 + i * 14, 10, 10, 9);
  }
  for (let i = 0; i < s.shields; i++) {
    ctx.fillStyle = "#3ee8ff";
    ctx.fillRect(10 + (SOLATRI_TUNING.playerHearts + i) * 14 + 4, 10, 9, 9);
  }

  // Rocket & Dodge cooldown indicators (bottom-left)
  const rocketReady = p.rocketCooldown === 0;
  ctx.fillStyle = "rgba(12, 14, 24, 0.78)";
  ctx.fillRect(10, 244, 68, 16);
  ctx.fillStyle = rocketReady ? "#f2c12e" : "#475569";
  const rPct = 1 - p.rocketCooldown / SOLATRI_TUNING.rocketCooldown;
  ctx.fillRect(12, 246, Math.round(64 * rPct), 12);
  ctx.fillStyle = "#0e101c";
  ctx.font = "bold 8px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("صاروخ [E]", 44, 255);

  const dodgeReady = p.dodgeCooldown === 0;
  ctx.fillStyle = "rgba(12, 14, 24, 0.78)";
  ctx.fillRect(84, 244, 60, 16);
  ctx.fillStyle = dodgeReady ? "#3ee8ff" : "#475569";
  const dPct = 1 - p.dodgeCooldown / SOLATRI_TUNING.dodgeCooldown;
  ctx.fillRect(86, 246, Math.round(56 * dPct), 12);
  ctx.fillStyle = "#0e101c";
  ctx.fillText("مناورة [Shift]", 114, 255);
}

/** Renders Solatri's six-line intro and four-line defeat with renderer-only staging. */
export function drawSolatriCinematic(
  ctx: CanvasRenderingContext2D,
  scene: BossCinematic,
  skinId: SkinId,
  reducedMotion: boolean,
  w: number,
  h: number,
  sceneryFrame: number = scene.elapsed * 60 / 1000,
): void {
  const frame = Math.floor(scene.elapsed * 60 / 1000);
  drawAirScenery(ctx, w, h, sceneryFrame, scene.kind === "defeat" ? "p3" : "p1", false, reducedMotion);
  if (scene.kind === "defeat" && scene.lineIndex === 4) {
    // Teaser line: the sky darkens as the black shadow appears.
    ctx.fillStyle = "rgba(12, 6, 24, 0.45)";
    ctx.fillRect(0, 0, w, h);
  }

  let planeX = 110;
  let planeY = 118;
  let planeVx = 120;
  let planeVy = 0;
  if (scene.kind === "intro" && scene.lineIndex === 5) {
    const lift = Math.min(30, (frame % 100) * 0.35);
    planeY -= lift;
    planeVy = -180;
    planeVx = 240;
  } else if (scene.kind === "defeat") {
    if (scene.lineIndex === 3) {
      const loop = frame % 120;
      planeX = 92 + loop * 1.8;
      planeY = 116 - Math.sin((loop / 120) * Math.PI * 2) * 42;
      planeVy = -Math.cos((loop / 120) * Math.PI * 2) * 280;
      planeVx = 300;
    } else {
      planeX = 176 + Math.sin(frame / 35) * 65;
      planeY = 112 + Math.cos(frame / 35) * 28;
      planeVx = Math.cos(frame / 35) * 300;
      planeVy = -Math.sin(frame / 35) * 300;
    }
  }

  drawCharacterPlane(ctx, skinId, planeX, planeY, {
    frame,
    vy: planeVy,
    vx: planeVx,
    dodgeTimer: 0,
    fireFlash: 0,
    rocketFlash: 0,
    charge: 0,
    hitFlash: 0,
    secondWindFlash: 0,
    focus: false,
    hearts: 3,
    spawnTimer: 0,
  });

  if (scene.kind === "intro") {
    const rocketPose = scene.lineIndex === 4;
    drawThunderRig(ctx, 360, 108, {
      frame,
      phase: rocketPose ? "p3" : "p1",
      attack: rocketPose ? "a2_pods" : "none",
      attackTimer: rocketPose ? 40 : 0,
      hitFlash: 0,
      overheat: false,
      taunting: scene.lineIndex === 0 || scene.lineIndex === 2,
    });
  } else {
    // The damaged rig falls behind the skyline while Solatri ejects safely.
    ctx.save();
    ctx.translate(405, 142 + Math.min(48, frame * 0.12));
    ctx.rotate(0.18);
    drawThunderRig(ctx, 0, 0, {
      frame,
      phase: "p3",
      attack: "none",
      attackTimer: 0,
      hitFlash: 0,
      overheat: true,
      taunting: false,
      ejected: true,
    });
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const age = (frame + i * 9) % 36;
      ctx.fillStyle = i % 2 ? "#ff8c2e" : "#f2c12e";
      ctx.fillRect(380 + i * 15 - age / 3, 136 + age / 2, 5 + (i % 2) * 2, 5);
    }

    // The cracked sunglasses spin away as a tiny cosmetic prop.
    ctx.save();
    ctx.translate(330 + Math.min(80, frame * 0.25), 70 + Math.min(35, frame * 0.1));
    ctx.rotate(frame * 0.08);
    ctx.fillStyle = "#090b11";
    ctx.fillRect(-10, -3, 20, 6);
    ctx.fillStyle = "#e8f2ff";
    ctx.fillRect(2, -3, 1, 6);
    ctx.restore();

    const parachuteX =
      340 + Math.sin(frame / 24) * 10 + (scene.lineIndex === 3 ? Math.min(70, frame * 0.08) : 0);
    const parachuteY = 92 + Math.min(34, frame * 0.08);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(parachuteX, parachuteY - 30, 24, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#ff8c2e";
    ctx.fillRect(parachuteX - 3, parachuteY - 54, 6, 23);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(parachuteX - 22, parachuteY - 30);
    ctx.lineTo(parachuteX - 14, parachuteY - 8);
    ctx.moveTo(parachuteX + 22, parachuteY - 30);
    ctx.lineTo(parachuteX + 14, parachuteY - 8);
    ctx.stroke();
    drawSolatriParachutist(
      ctx,
      parachuteX,
      parachuteY,
      scene.lineIndex >= 2 ? "embarrassed" : "panicked",
      frame,
    );
  }

  // Dialogue box at bottom (RTL Arabic).
  const line = cinematicLine(scene);
  const isSolatri = line.speaker === AR.solatriName;
  const expr: SolatriExpr =
    scene.kind === "defeat"
      ? scene.lineIndex >= 2
        ? "embarrassed"
        : "panicked"
      : scene.lineIndex >= 4
        ? "angry"
        : "smug";

  ctx.fillStyle = "rgba(12, 14, 24, 0.9)";
  ctx.fillRect(16, h - 84, w - 32, 70);
  ctx.strokeStyle = isSolatri ? "#ff5c77" : "#3ee8ff";
  ctx.lineWidth = 2;
  ctx.strokeRect(16, h - 84, w - 32, 70);

  if (isSolatri) {
    drawSolatriPortrait(ctx, w - 74, h - 74, 50, expr, frame);
  } else {
    ctx.fillStyle = "#162038";
    ctx.fillRect(24, h - 74, 50, 50);
    drawCharacterPlane(ctx, skinId, 50, h - 47, {
      frame,
      vy: 0,
      vx: 0,
      dodgeTimer: 0,
      fireFlash: 0,
      rocketFlash: 0,
      charge: 0,
      hitFlash: 0,
      secondWindFlash: 0,
      focus: false,
      hearts: 3,
      spawnTimer: 0,
    });
  }

  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.fillStyle = isSolatri ? "#ff7b8a" : "#3ee8ff";
  ctx.font = "bold 11px sans-serif";
  const textRight = isSolatri ? w - 84 : w - 28;
  ctx.fillText(line.speaker, textRight, h - 64);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "11px sans-serif";
  ctx.fillText(line.text, textRight, h - 42, w - 116);

  const total = cinematicLineCount(scene.bossId ?? "solatri", scene.kind);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "9px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${scene.lineIndex + 1}/${total} · اضغط للمتابعة`, 26, h - 22);
  ctx.direction = "ltr";
}
