import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_LEVELS,
  PRACTICE_LEVELS,
  SOLATRI_TRIAL,
  WORLDS,
} from "../game/level";
import { chooseChest, createSim, hashState, step } from "../game/sim";
import { IN_ATTACK, IN_DASH, IN_DOWN, IN_JUMP, IN_RANGED, IN_UP } from "../game/input";
import { InputRecorder, encodeRLE } from "../game/recorder";
import { GAME_VERSION, verifySegment } from "../game/run";
import { CARD_DEFS, emptyLoadout, type CardId } from "../game/cards";
import { AIR_SUB, SOLATRI_TUNING } from "../game/airBoss";
import {
  BOSS_SEEN_KEYS,
  CINEMATIC_LINE_COUNT,
  advanceCinematic,
  cinematicLine,
  createCinematic,
  recordGameplayStep,
} from "../game/bossCinematic";
import { BOSS_TRACKS } from "../game/audio";
import { PLANE_THEMES } from "../game/airArt";
import { SKINS } from "../game/skins";

function loadoutWith(...ids: CardId[]) {
  const l = emptyLoadout();
  for (const id of ids) {
    const idx = CARD_DEFS.findIndex(c => c.id === id);
    if (idx >= 0) l[idx] = (l[idx] ?? 0) + 1;
  }
  return l;
}

describe("Solatri aerial boss fight", () => {
  it("places Solatri after world 4 in both speedrun and practice", () => {
    expect(CAMPAIGN_LEVELS.map(l => l.id)).toEqual(["w1", "w2", "khashmrita", "w3", "w4", "solatri", "w5", "xdream_dark"]);
    expect(PRACTICE_LEVELS.map(l => l.id)).toContain("solatri");
    expect(GAME_VERSION).toBe("19");
  });

  it("has a cosmetic plane theme for every playable skin", () => {
    for (const skin of SKINS) {
      expect(PLANE_THEMES[skin.id]).toBeDefined();
    }
  });

  it("is strictly deterministic across identical runs", () => {
    const a = createSim(SOLATRI_TRIAL);
    const b = createSim(SOLATRI_TRIAL);
    for (let f = 0; f < 300; f++) {
      const input = IN_RANGED | (f % 40 < 20 ? IN_UP : IN_DOWN) | (f % 60 === 0 ? IN_DASH : 0);
      step(SOLATRI_TRIAL, a, input);
      step(SOLATRI_TRIAL, b, input);
    }
    expect(hashState(a)).toBe(hashState(b));
    expect(a.air!.boss.bullets.length).toBeLessThanOrEqual(SOLATRI_TUNING.maxEnemyBullets);
  });

  it("applies card mappings: shields, bossBarrier, Second Wind, fast_strike, extended_dash, earthquake, and Mega-Rocket rule", () => {
    // Shields absorb before hearts
    const sShield = createSim(SOLATRI_TRIAL, loadoutWith("energy_shield"));
    sShield.air!.boss.phase = "p1";
    sShield.air!.boss.bullets.push({
      x: sShield.air!.plane.x, y: sShield.air!.plane.y, vx: 0, vy: 0, r: 6,
      shootable: false, hp: 1, life: 20, homing: 0, angle: 0, kind: "slug", targetX: 0, targetY: 0,
    });
    step(SOLATRI_TRIAL, sShield, 0);
    expect(sShield.shields).toBe(0);
    expect(sShield.air!.plane.hearts).toBe(3);

    // bossBarrier absorbs every 2nd hit
    const sBar = createSim(SOLATRI_TRIAL, loadoutWith("boss_barrier"));
    sBar.air!.boss.phase = "p1";
    sBar.air!.boss.bullets.push({
      x: sBar.air!.plane.x, y: sBar.air!.plane.y, vx: 0, vy: 0, r: 6,
      shootable: false, hp: 1, life: 20, homing: 0, angle: 0, kind: "slug", targetX: 0, targetY: 0,
    });
    step(SOLATRI_TRIAL, sBar, 0);
    expect(sBar.air!.plane.hearts).toBe(2);
    sBar.invuln = 0;
    sBar.air!.boss.bullets.push({
      x: sBar.air!.plane.x, y: sBar.air!.plane.y, vx: 0, vy: 0, r: 6,
      shootable: false, hp: 1, life: 20, homing: 0, angle: 0, kind: "slug", targetX: 0, targetY: 0,
    });
    step(SOLATRI_TRIAL, sBar, 0);
    expect(sBar.air!.plane.hearts).toBe(2); // 2nd hit absorbed!

    // Second Wind (fall_save) leaves player at 1 heart once per phase
    const sWind = createSim(SOLATRI_TRIAL, loadoutWith("fall_save"));
    sWind.air!.boss.phase = "p1";
    sWind.air!.plane.hearts = 1;
    sWind.air!.boss.bullets.push({
      x: sWind.air!.plane.x, y: sWind.air!.plane.y, vx: 0, vy: 0, r: 6,
      shootable: false, hp: 1, life: 20, homing: 0, angle: 0, kind: "slug", targetX: 0, targetY: 0,
    });
    step(SOLATRI_TRIAL, sWind, 0);
    expect(sWind.air!.plane.hearts).toBe(1);
    expect(sWind.air!.plane.secondWindReady).toBe(false);
    expect(sWind.invuln).toBe(SOLATRI_TUNING.secondWindInvuln);

    // Mega-Rocket ignores regular bullets and is destroyed only by charged rocket
    const sMega = createSim(SOLATRI_TRIAL);
    sMega.air!.boss.phase = "p3";
    sMega.air!.boss.megaRocket = { x: 200 * AIR_SUB, y: 135 * AIR_SUB, angle: 128, life: 300, active: true };
    sMega.air!.playerBullets.push({ x: 196 * AIR_SUB, y: 135 * AIR_SUB, vx: 1536, r: 3, life: 20 });
    step(SOLATRI_TRIAL, sMega, 0);
    expect(sMega.air!.boss.megaRocket).not.toBeNull();
    sMega.air!.rockets.push({ x: 190 * AIR_SUB, y: 135 * AIR_SUB, vx: 1536, life: 20, blastR: 28 });
    step(SOLATRI_TRIAL, sMega, 0);
    expect(sMega.air!.boss.megaRocket).toBeNull();
  });

  it("heuristic bot defeats Solatri and replay verifies cleanly", () => {
    const s = createSim(SOLATRI_TRIAL);
    const rec = new InputRecorder();
    let maxFrames = 14000;
    while (!s.finished && s.frame < maxFrames) {
      const p = s.air!.plane;
      const b = s.air!.boss;
      let input = IN_RANGED;
      // Track boss Y while dodging bullets
      const targetY = b.y;
      if (p.y > targetY + 10 * AIR_SUB) input |= IN_UP;
      else if (p.y < targetY - 10 * AIR_SUB) input |= IN_DOWN;
      // Charge rocket whenever cooldown is 0, release at full charge
      if (p.rocketCooldown === 0 && p.charge < SOLATRI_TUNING.chargeFrames) input |= IN_ATTACK;
      // Dodge roll when bullets are nearby
      const nearBullet = b.bullets.some(u =>
        Math.abs(u.x - p.x) < 26 * AIR_SUB && Math.abs(u.y - p.y) < 18 * AIR_SUB,
      );
      if (nearBullet && p.dodgeCooldown === 0) input |= IN_DASH;
      // Focus if laser warning is near
      if (b.lasers.some(l => l.warnTimer > 0 && Math.abs(l.y - Math.floor(p.y / AIR_SUB)) < 16)) {
        input |= IN_JUMP | (p.y > 135 * AIR_SUB ? IN_UP : IN_DOWN);
      }
      rec.push(input);
      step(SOLATRI_TRIAL, s, input);
    }
    expect(s.finished).toBe(true);
    expect(s.air!.boss.hp).toBe(0);
    expect(s.pendingChest).toBe(1);
    expect(s.pendingOffer).toHaveLength(5);
    const finishFrame = s.finishFrame;
    chooseChest(s, 0);
    expect(s.pendingChest).toBe(1);
    expect(() => chooseChest(s, 0)).toThrow("غير معروض");
    chooseChest(s, 1);
    expect(s.pendingChest).toBe(-1);
    expect(s.loadout.reduce((a, b) => a + b, 0)).toBe(2);
    expect(s.finishFrame).toBe(finishFrame);
    const payload = { levelId: "solatri", inputRle: encodeRLE(rec.frames), finalHash: hashState(s), picks: [], exitPick: [0, 1] };
    expect(() => verifySegment(SOLATRI_TRIAL, { ...payload, exitPick: [0] }, 5)).toThrow("ناقص");
    expect(() => verifySegment(SOLATRI_TRIAL, { ...payload, exitPick: [0, 1, 2] }, 5)).toThrow();
    const verified = verifySegment(
      SOLATRI_TRIAL,
      payload,
      5,
    );
    expect(verified.finishFrame).toBe(s.finishFrame);
    expect(verified.loadout).toEqual(s.loadout);
    const nextLevel = WORLDS[4];
    if (!nextLevel) throw new Error("Missing final world");
    expect(createSim(nextLevel, verified.loadout).loadout).toEqual(s.loadout);
  });

  it("generalizes cinematics for Solatri without touching sim state or Khashmrita", () => {
    expect(BOSS_SEEN_KEYS.solatri).toBe("xdm-solatri-intro-seen-v1");
    expect(CINEMATIC_LINE_COUNT.solatri).toEqual({ intro: 6, defeat: 5 });
    const intro = createCinematic("intro", "اكس دريم", false, "solatri");
    expect(intro.canSkip).toBe(false);
    expect(cinematicLine(intro).speaker).toBe("سولاتري");
    expect(advanceCinematic(intro)).toBe(false);
    expect(cinematicLine(intro).speaker).toBe("اكس دريم");

    const s = createSim(SOLATRI_TRIAL);
    const before = hashState(s);
    const rec = new InputRecorder();
    expect(recordGameplayStep(SOLATRI_TRIAL, s, rec, IN_RANGED, intro)).toBe(false);
    expect(hashState(s)).toBe(before);
    expect(rec.frames.length).toBe(0);
  });

  it("validates Solatri boss music tracks structure", () => {
    const ids = ["solatri_intro", "solatri_p1", "solatri_p2", "solatri_p3", "solatri_outro"] as const;
    for (const id of ids) {
      const tr = BOSS_TRACKS[id];
      expect(tr.lengthSteps % 16).toBe(0);
      expect(tr.bpm).toBeGreaterThanOrEqual(80);
      for (const [st, , len] of tr.lead) {
        expect(st).toBeGreaterThanOrEqual(0);
        expect(st).toBeLessThan(tr.lengthSteps);
        expect(len).toBeGreaterThan(0);
      }
    }
  });
});