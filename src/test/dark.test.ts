import { describe, expect, it } from "vitest";
import { DARK_CYCLES, DARK_TUNING, EV_DARK_FLOOR, beamBox, breakCages, breakCrystal, cageBox, clonePosition, createDark, crystalBox, damageDark, damageMultiplier, darkAbyssBoxes, darkChains, darkCollisionTiles, darkMirror, darkPlatformBoxes, darkTangible, darkTide, hashDark, islandSolid, killCrow, reflectDarkShot, SHOT_REFLECTED, updateFinale, type DarkAttack } from "../game/dark";
import { PRACTICE_LEVELS, CAMPAIGN_LEVELS, XDREAM_DARK_P2, XDREAM_DARK_P3, XDREAM_DARK_TRIAL } from "../game/level";
import { IN_AIM_LEFT, IN_AIM_RIGHT, IN_AIM_UP, IN_RANGED } from "../game/input";
import { completeTransition, createSim, hashState, step, SUB, type SimState } from "../game/sim";
import { advanceCinematic, cinematicAutoDone, cinematicCard, cinematicChoice, cinematicFalling, cinematicLine, cinematicLineCount, cinematicRevealed, endingScene, skipToChoice, createCinematic, recordGameplayStep, canCompleteAfterCinematic, FALL_SCENE_MS } from "../game/bossCinematic";
import { InputRecorder, encodeRLE, replay } from "../game/recorder";
import { verifySegment, verifySpeedrun, GAME_VERSION } from "../game/run";
import { addCard, emptyLoadout } from "../game/cards";
import { ENDING_FLAGS_KEY, NO_ENDINGS, endingUnlocked, parseEndingFlags, serializeEndingFlags, withEnding } from "../game/progression";
import { BASE_SKINS, SKINS, isSkinId, paintSkin } from "../game/skins";
import { attackOverlay, darkBotInput, runDarkBot, sunTarget } from "./darkBot";

const L = XDREAM_DARK_TRIAL;
const L2 = XDREAM_DARK_P2;
const L3 = XDREAM_DARK_P3;
const arena = L.finale!;
// Bot runs are expensive (the phase-2 planner rolls the real sim forward), so each one is played once.
type Run = { s: SimState; frames: number; hurts: number; deaths: number; inputs: number[] };
const memo = new Map<string, Run>();
function botRun(key: "full" | "p1" | "p2" | "p3"): Run {
  let run = memo.get(key);
  if (!run) {
    // "p1" and "p2" stop at the halted transition that ends their phase; "full" and "p3" play to the end.
    const level = key === "p3" ? L3 : key === "p2" ? L2 : L; const s = createSim(level);
    run = { s, ...runDarkBot(level, s, 36_000, key === "p1" || key === "p2") }; memo.set(key, run);
  }
  return run;
}

describe("final boss xdream_dark — phase 1", () => {
  it("closes the official campaign and is listed once in practice", () => {
    expect(PRACTICE_LEVELS.filter(l => l.id === "xdream_dark")).toHaveLength(1);
    expect(CAMPAIGN_LEVELS[CAMPAIGN_LEVELS.length - 1]).toBe(L);
    expect(CAMPAIGN_LEVELS).toHaveLength(8);
  });
  it("is deterministic for identical inputs", () => {
    const a = createSim(L), b = createSim(L);
    for (let i = 0; i < 2400; i++) { step(L, a, darkBotInput(L, a)); step(L, b, darkBotInput(L, b)); }
    expect(hashState(a)).toBe(hashState(b));
    expect(hashState(a)).toContain(hashDark(a.dark!));
  });
  it("the bot beats phase 1 within the target time", () => {
    const { s, ...r } = botRun("p1");
    expect(s.pendingTransition).toBe(1);
    expect(s.finished).toBe(false);
    expect(s.dark?.hp).toBe(DARK_TUNING.phaseEnd[0]);
    expect(r.frames / 60).toBeGreaterThan(40);
    expect(r.frames / 60).toBeLessThan(110);
  }, 240_000);
  it("replays the whole bot fight, transition included, through the official verifier", () => {
    const { s, ...r } = botRun("full");
    expect(s.finished).toBe(true);
    expect(hashState(replay(L, r.inputs))).toBe(hashState(s));
    const v = verifySegment(L, { levelId: L.id, inputRle: encodeRLE(r.inputs), finalHash: hashState(s), picks: [], exitPick: [] }, 0);
    expect(v.finishFrame).toBe(r.frames);
  }, 240_000);
  it("doubles damage during the lazy stance and ignores the vanished boss", () => {
    const d = createDark(arena); d.started = true; d.attack = "lazy";
    damageDark(d, 1); expect(d.hp).toBe(DARK_TUNING.phaseHp[0]! - 2);
    d.attack = "slash"; d.t = 5; expect(darkTangible(d)).toBe(false); damageDark(d, 6); expect(d.hp).toBe(DARK_TUNING.phaseHp[0]! - 2);
  });
  it("reflects a pale dagger back for four damage", () => {
    const d = createDark(arena); d.started = true; d.attack = "fan"; d.t = 30;
    const p = createSim(L).player; p.x = 60 * SUB; p.y = 206 * SUB;
    d.shots.push({ kind: "paleDagger", x: 340 * SUB, y: 210 * SUB, vx: 0, vy: 0, life: 200, age: 0, tx: 0, ty: 0, flags: 0 });
    reflectDarkShot(d, d.shots[0]!); expect(d.shots[0]!.flags & SHOT_REFLECTED).toBe(SHOT_REFLECTED);
    const hp = d.hp;
    for (let i = 0; i < 200 && d.hp === hp; i++) updateFinale(arena, d, p, () => false);
    expect(hp - d.hp).toBe(DARK_TUNING.dmgReflect);
  });
  it("the throne slam drops a floor segment over the pit and re-forms it", () => {
    const d = createDark(arena); d.started = true; d.attack = "lazy"; d.cyclePos = 3; d.t = 999;
    const p = createSim(L).player; p.x = 150 * SUB; p.y = 206 * SUB;
    let events = 0;
    for (let i = 0; i < 120; i++) events |= updateFinale(arena, d, p, () => false).events;
    expect(events & EV_DARK_FLOOR).toBe(EV_DARK_FLOOR);
    expect(d.segMask).not.toBe(255);
    for (let i = 0; i < DARK_TUNING.pitFrames; i++) updateFinale(arena, d, { ...p, x: 30 * SUB }, () => false);
    expect(d.segTimers.every(t => t < DARK_TUNING.pitFrames)).toBe(true);
  });
  it("respawns at the start of the current phase after a death", () => {
    const s = createSim(L);
    for (let i = 0; i < 300; i++) step(L, s, 2);
    s.dark!.hp = 300; s.dark!.segMask = 0b11101111; s.dark!.playerHp = 0;
    s.dark!.invuln = 0;
    // Walk into the pit to die, then wait for the respawn.
    s.player.x = 250 * SUB; s.player.y = 236 * SUB;
    const deaths = s.deaths;
    for (let i = 0; i < 60; i++) step(L, s, 0);
    expect(s.deaths).toBeGreaterThan(deaths);
    expect(s.dark!.hp).toBe(DARK_TUNING.phaseHp[0]);
    expect(s.dark!.segMask).toBe(255);
    expect(s.dark!.playerHp).toBe(DARK_TUNING.playerHealth);
  });
  it("every telegraph is at least 18 frames (30 for big attacks)", () => {
    const T = DARK_TUNING;
    expect(T.slash.vanish + T.slash.ripple).toBeGreaterThanOrEqual(30);
    expect(T.fan.telegraph).toBeGreaterThanOrEqual(18);
    expect(T.pillars.marker).toBeGreaterThanOrEqual(30);
    expect(T.crows.diveAt - T.crows.lockAt).toBeGreaterThanOrEqual(18);
    expect(T.slam.crouch + T.slam.air).toBeGreaterThanOrEqual(30);
  });
  it("intro and phase-end scenes never step the sim and read in Arabic", () => {
    const s = createSim(L); const rec = new InputRecorder(); const before = hashState(s);
    const scene = createCinematic("intro", "اكس دريم", false, "xdream_dark");
    for (let i = 0; i < 600; i++) recordGameplayStep(L, s, rec, 2, scene);
    expect(s.frame).toBe(0); expect(rec.frames).toHaveLength(0); expect(hashState(s)).toBe(before);
    expect(cinematicLine(scene).speaker).toBe("مجهول");
    expect(advanceCinematic(scene)).toBe(false); expect(advanceCinematic(scene)).toBe(false); expect(advanceCinematic(scene)).toBe(true);
    const done = botRun("full").s;
    expect(canCompleteAfterCinematic(done, null, false)).toBe(false);
    expect(canCompleteAfterCinematic(done, null, true)).toBe(true);
  }, 240_000);
});

describe("final boss xdream_dark — phase 2 and the first fall", () => {
  const dungeon = () => { const d = createDark(arena, 1); return d; };
  const hero = (x: number, y = 206) => { const p = createSim(L2).player; p.x = x * SUB; p.y = y * SUB; p.onGround = true; return p; };

  it("offers a phase selector in practice; the phase-only entries stay out of the campaign", () => {
    expect(PRACTICE_LEVELS.map(l => l.id)).toEqual(expect.arrayContaining(["xdream_dark", "xdream_dark_p2"]));
    expect(CAMPAIGN_LEVELS.filter(l => l.finale).map(l => l.id)).toEqual(["xdream_dark"]);
    const s = createSim(L2);
    expect(s.dark).toMatchObject({ phase: 1, hp: DARK_TUNING.phaseHp[1], started: true, segMask: DARK_TUNING.pitMask });
  });
  it("halts on the transition, then lands for 45 counted frames with input ignored", () => {
    const run = botRun("p1"); const s = structuredClone(run.s);
    const frame = s.frame, hash = hashState(s);
    for (let i = 0; i < 30; i++) step(L, s, 2);
    expect(s.frame).toBe(frame); expect(hashState(s)).toBe(hash);
    expect(s.dark!.shots).toHaveLength(0);
    completeTransition(L, s);
    expect(s.pendingTransition).toBe(-1);
    expect(s.dark).toMatchObject({ phase: 1, hp: DARK_TUNING.phaseHp[1], landing: DARK_TUNING.landing, playerHp: DARK_TUNING.playerHealth });
    const x = s.player.x;
    for (let i = 0; i < DARK_TUNING.landing; i++) { step(L, s, 2); expect(darkTangible(s.dark!)).toBe(false); }
    expect(s.player.x).toBe(x); expect(s.frame).toBe(frame + DARK_TUNING.landing); expect(s.dark!.landing).toBe(0);
    expect(s.player.onGround).toBe(true);
    step(L, s, 2); step(L, s, 2); expect(s.player.x).toBeGreaterThan(x);
    expect(() => completeTransition(L, s)).toThrow();
  }, 240_000);
  it("the bot beats phase 2 without a hit: a no-hit path exists through every attack", () => {
    const { s, ...r } = botRun("p2");
    // Phase 3 is built, so phase 2 now ends on the halted transition into the Abyss instead of a clear.
    expect(s.finished).toBe(false); expect(s.pendingTransition).toBe(2);
    expect(s.dark?.hp).toBe(DARK_TUNING.phaseEnd[1]);
    expect(r.deaths).toBe(0); expect(r.hurts).toBe(0);
    expect(s.dark!.cycleIndex).toBeGreaterThanOrEqual(1); // every attack B1-B6 was faced at least once
    expect(r.frames / 60).toBeGreaterThan(15); expect(r.frames / 60).toBeLessThan(110);
    const again = createSim(L2); for (const input of r.inputs) step(L2, again, input);
    expect(hashState(again)).toBe(hashState(s));
  }, 240_000);
  it("is deterministic through the transition, the clones and the platforms", () => {
    const { inputs, s } = botRun("full");
    const a = replay(L, inputs), b = replay(L, inputs);
    expect(hashState(a)).toBe(hashState(b)); expect(hashState(a)).toBe(hashState(s));
    expect(hashState(a)).toContain(hashDark(a.dark!));
    const mid = createSim(L2); for (let i = 0; i < 500; i++) step(L2, mid, botRun("p2").inputs[i] ?? 0);
    const before = hashDark(mid.dark!); mid.dark!.hist[7] = (mid.dark!.hist[7] ?? 0) + 1;
    expect(hashDark(mid.dark!)).not.toBe(before);
  }, 240_000);
  it("a death in phase 2 restarts phase 2, and the pit is lethal", () => {
    const s = createSim(L2);
    for (let i = 0; i < 120; i++) step(L2, s, 0);
    s.dark!.hp = 200; s.dark!.flawlessMask = 1;
    s.player.x = 278 * SUB; s.player.y = 150 * SUB; s.player.vy = 0; // between the island and the lift
    const deaths = s.deaths;
    for (let i = 0; i < 120 && s.deaths === deaths; i++) step(L2, s, 0);
    expect(s.deaths).toBe(deaths + 1);
    for (let i = 0; i < 40; i++) step(L2, s, 0);
    expect(s.dark).toMatchObject({ phase: 1, hp: DARK_TUNING.phaseHp[1], playerHp: 3, flawlessMask: 1, segMask: DARK_TUNING.pitMask });
    expect(s.dark!.phaseFrame).toBeLessThan(20);
  });
  it("platforms move as a pure function of phaseFrame and carry the rider over the pit", () => {
    const d = dungeon(); const A = DARK_TUNING.platA, B = DARK_TUNING.platB;
    const at = (f: number) => { d.phaseFrame = f; return darkPlatformBoxes(d); };
    expect(at(0).a.x).toBe(A.x); expect(at(A.period / 2).a.x).toBe(A.endX); expect(at(A.period).a.x).toBe(A.x);
    expect(at(0).b.y).toBe(B.y); expect(at(B.period / 2).b.y).toBe(B.endY); expect(B.y - B.endY).toBe(80);
    for (let f = 1; f < 720; f++) { // never faster than a pixel per frame
      const p0 = at(f - 1), p1 = at(f);
      expect(Math.abs(p1.a.x - p0.a.x)).toBeLessThanOrEqual(1); expect(Math.abs(p1.b.y - p0.b.y)).toBeLessThanOrEqual(1);
    }
    // Walk off the left ledge onto platform A while it rests at the ledge, then ride it.
    const s = createSim(L2); s.dark!.attack = "lazy"; s.dark!.t = -100000;
    s.player.x = 150 * SUB; s.player.y = (A.y - 18) * SUB;
    let rode = false, minX = 1e9, maxX = 0;
    for (let i = 0; i < 200; i++) { step(L2, s, 0); rode ||= s.platform === 0; minX = Math.min(minX, s.player.x); maxX = Math.max(maxX, s.player.x); }
    expect(rode).toBe(true); expect(s.deaths).toBe(0); expect(s.player.onGround).toBe(true);
    expect((maxX - minX) / SUB).toBeGreaterThan(30);
  });
  it("the crumble island holds 120 frames, flickers 30, is gone 180, then returns", () => {
    const d = dungeon(); d.attack = "lazy"; d.t = -100000; const I = DARK_TUNING.island;
    const p = hero(I.x + 20, I.y - 18);
    expect(islandSolid(d)).toBe(true);
    for (let i = 0; i < I.stable + I.flicker - 1; i++) { updateFinale(arena, d, p, () => false); expect(islandSolid(d)).toBe(true); }
    updateFinale(arena, d, p, () => false); expect(islandSolid(d)).toBe(false);
    const away = hero(40);
    for (let i = 0; i < I.gone - 1; i++) { updateFinale(arena, d, away, () => false); expect(islandSolid(d)).toBe(false); }
    updateFinale(arena, d, away, () => false); expect(islandSolid(d)).toBe(true); expect(d.crumble).toBe(0);
  });
  it("echo clones replay the player's own path and punish standing still", () => {
    const d = dungeon(); d.attack = "echo"; d.t = 0; const E = DARK_TUNING.echo;
    const p = hero(40); const path: number[] = [];
    for (let i = 0; i < 260; i++) { p.x += 256; path.push(p.x); updateFinale(arena, d, p, () => false); if (d.attack !== "echo" && d.attack !== "lazy") { d.attack = "lazy"; d.t = -100000; } }
    expect(d.clones.map(c => c.delay)).toEqual([...E.delays]);
    expect(clonePosition(d, d.clones[0]!)?.x).toBe(path[path.length - 1 - 90]);
    expect(clonePosition(d, d.clones[1]!)?.x).toBe(path[path.length - 1 - 180]);
    expect(d.playerHp).toBe(3); // walking away from your own echo is safe
    for (let i = 0; i < 200; i++) updateFinale(arena, d, p, () => false);
    expect(d.playerHp).toBeLessThan(3); // standing still is not
    expect(d.clones.length).toBeLessThanOrEqual(E.max);
    for (let i = 0; i < E.life; i++) updateFinale(arena, d, hero(40 + (i % 2) * 300), () => false);
    expect(d.clones).toHaveLength(0);
  });
  it("orbs can be popped for a charged-wave refund and are harmless until fired", () => {
    const d = dungeon(); d.attack = "orbs"; d.t = 0; const p = hero(40); p.finisherCooldown = 150;
    updateFinale(arena, d, p, () => false);
    expect(d.shots.filter(s => s.kind === "orb")).toHaveLength(DARK_TUNING.orbs.count);
    for (let i = 0; i < DARK_TUNING.orbs.orbit - 2; i++) updateFinale(arena, d, hero(Math.floor(d.x / SUB) - 5, Math.floor(d.y / SUB) - 22), () => false);
    expect(d.playerHp).toBe(3);
    expect(killCrow(d.shots[0]!, p)).toBe(true); expect(p.finisherCooldown).toBe(0);
  });
  it("cages land as walls and a charged wave shatters them", () => {
    const d = dungeon(); d.attack = "cages"; d.t = 0; const G = DARK_TUNING.cages; const p = hero(40);
    const base = L2.tiles;
    for (let i = 0; i < G.marker + G.fall + 2; i++) updateFinale(arena, d, p, () => false);
    expect(d.cages).toHaveLength(3);
    const tiles = darkCollisionTiles(base, arena, d);
    expect(tiles[13]?.[G.cols[0]!]).toBe("#"); expect(tiles[12]?.[G.cols[2]!]).toBe("#"); expect(tiles[11]?.[G.cols[1]!]).toBe("#");
    expect(tiles[14]?.[10]).toBe("."); // the pit stays open
    const box = cageBox(arena, d.cages[0]!);
    expect(breakCages(arena, d, { x: box.x - 6, y: box.y + 8, w: 18, h: 18 })).toBe(true);
    expect(d.cages).toHaveLength(2);
    for (let i = 0; i < G.solid; i++) updateFinale(arena, d, p, () => false);
    expect(d.cages).toHaveLength(0);
  });
  it("every phase-2 telegraph is at least 18 frames (30 for big attacks) and stays under the projectile cap", () => {
    const T = DARK_TUNING;
    expect(T.whip.telegraph).toBeGreaterThanOrEqual(30);
    expect(T.orbs.orbit).toBeGreaterThanOrEqual(30);
    expect(T.echo.fade).toBeGreaterThanOrEqual(30);
    expect(T.cages.marker).toBeGreaterThanOrEqual(30);
    expect(T.dash.telegraph).toBeGreaterThanOrEqual(30);
    expect(T.nova.travel).toBeGreaterThanOrEqual(30);
    const d = dungeon(); d.attack = "whip"; d.t = 10;
    expect(darkChains(arena, d).every(c => !c.active)).toBe(true);
    const s = createSim(L2); let most = 0;
    for (let i = 0; i < 1500; i++) { step(L2, s, 0); most = Math.max(most, s.dark!.shots.length); if (s.dark!.playerHp < 3) s.dark!.playerHp = 3; }
    expect(most).toBeGreaterThan(8); expect(most).toBeLessThanOrEqual(T.maxShots);
  });
  it("the fall scene is untimed, reads in Arabic and ends on its own", () => {
    const s = structuredClone(botRun("p1").s); const rec = new InputRecorder(); const before = hashState(s);
    const scene = createCinematic("fall1", "اكس دريم", false, "xdream_dark");
    expect(scene.canSkip).toBe(true);
    for (let i = 0; i < 300; i++) recordGameplayStep(L, s, rec, 2, scene);
    expect(rec.frames).toHaveLength(0); expect(hashState(s)).toBe(before);
    expect(cinematicLine(scene).text).toContain("الإحماء");
    scene.elapsed = 5000;
    expect(advanceCinematic(scene)).toBe(false); expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicFalling(scene)).toBe(false); expect(cinematicAutoDone(scene)).toBe(false);
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicFalling(scene)).toBe(true); expect(cinematicLine(scene).text).toBe("");
    expect(cinematicAutoDone(scene)).toBe(false);
    scene.elapsed += FALL_SCENE_MS; expect(cinematicAutoDone(scene)).toBe(true);
    expect(advanceCinematic(scene)).toBe(true);
  }, 240_000);
});


describe("final boss xdream_dark — phase 3, the reveal and the Abyss", () => {
  const abyss = () => { const d = createDark(arena, 2); d.attack = "lazy"; d.t = -100000; return d; };
  const hero = (x: number, y = 206) => { const p = createSim(L3).player; p.x = x * SUB; p.y = y * SUB; p.onGround = true; return p; };
  const T = DARK_TUNING;

  it("adds phase 3 to the practice selector", () => {
    expect(PRACTICE_LEVELS.map(l => l.id)).toEqual(expect.arrayContaining(["xdream_dark", "xdream_dark_p2", "xdream_dark_p3"]));
    expect(new Set(PRACTICE_LEVELS.map(l => l.id)).size).toBe(PRACTICE_LEVELS.length);
    expect(T.builtPhases).toBe(3);
    expect(DARK_CYCLES[2]).toEqual(["combo", "hellfire", "storm", "meteor", "beam", "mirror", "lazy"]);
    const s = createSim(L3);
    expect(s.dark).toMatchObject({ phase: 2, hp: T.phaseHp[2], started: true, segMask: 255, crystals: 0, sunDone: false });
  });
  it("phase 2 hands over to the Abyss through a halted transition and a 45-frame landing", () => {
    const s = structuredClone(botRun("p2").s);
    const frame = s.frame, hash = hashState(s);
    for (let i = 0; i < 30; i++) step(L2, s, 2);
    expect(s.frame).toBe(frame); expect(hashState(s)).toBe(hash);
    completeTransition(L2, s);
    expect(s.pendingTransition).toBe(-1);
    expect(s.dark).toMatchObject({ phase: 2, hp: T.phaseHp[2], landing: T.landing, playerHp: T.playerHealth, segMask: 255, flawlessMask: 2 });
    for (let i = 0; i < T.landing; i++) { step(L2, s, 2); expect(darkTangible(s.dark!)).toBe(false); }
    expect(s.frame).toBe(frame + T.landing); expect(s.player.onGround).toBe(true);
  }, 240_000);
  it("the bot beats phase 3 without a hit, facing C1-C7, and the verifier agrees", () => {
    const { s, ...r } = botRun("p3");
    expect(s.finished).toBe(true); expect(s.dark).toMatchObject({ hp: 0, cleared: true, sunDone: true });
    expect(r.deaths).toBe(0); expect(r.hurts).toBe(0);
    expect(r.frames / 60).toBeGreaterThan(15); expect(r.frames / 60).toBeLessThan(110);
    // Replay the bot's inputs: every attack was faced, the crystals stopped the Black Sun, the mirror was never shot.
    const again = createSim(L3); const seen = new Set<DarkAttack>(); let mirrorShots = 0;
    for (const input of r.inputs) {
      seen.add(again.dark!.attack);
      if (darkMirror(again.dark!) && (input & IN_RANGED)) mirrorShots++;
      step(L3, again, input);
    }
    expect(hashState(again)).toBe(hashState(s));
    for (const attack of [...DARK_CYCLES[2]!.filter(a => a !== "lazy"), "blacksun", "stun"] as DarkAttack[]) expect(seen.has(attack), attack).toBe(true);
    expect(mirrorShots).toBe(0);
    const v = verifySegment(L3, { levelId: L3.id, inputRle: encodeRLE(r.inputs), finalHash: hashState(s), picks: [], exitPick: [] }, 0);
    expect(v.finishFrame).toBe(r.frames);
  }, 240_000);
  it("the whole fight clears all three phases with both transitions in one replay", () => {
    const { s, inputs } = botRun("full");
    expect(s.finished).toBe(true); expect(s.dark).toMatchObject({ phase: 2, hp: 0, cleared: true });
    expect(hashState(replay(L, inputs))).toBe(hashState(s));
  }, 240_000);
  it("the bot holds plain shots during the mirror guard and aims at the crystals during the Black Sun", () => {
    const s = createSim(L3); const d = s.dark!;
    s.player.x = (Math.floor(d.x / SUB) - 60) * SUB; s.player.y = 206 * SUB;
    d.attack = "lazy"; d.t = 1;
    expect(attackOverlay(s) & IN_RANGED).toBe(IN_RANGED);
    d.attack = "mirror"; d.t = 1;
    expect(darkMirror(d)).toBe(true); expect(attackOverlay(s) & IN_RANGED).toBe(0);
    d.t = T.mirror.frames; // the guard has dropped, the recovery is open
    expect(darkMirror(d)).toBe(false); expect(attackOverlay(s) & IN_RANGED).toBe(IN_RANGED);
    // Black Sun: stand under the top crystal; the aim goes straight up at it, not sideways at the boss.
    d.attack = "blacksun"; d.t = 10; d.crystals = 0b010;
    const top = crystalBox(1);
    s.player.x = (top.x + top.w / 2 - 5) * SUB;
    expect(sunTarget(d, top.x + top.w / 2, 215)).toEqual({ x: top.x + top.w / 2, y: top.y + top.h / 2 });
    const aim = attackOverlay(s);
    expect(aim & IN_AIM_UP).toBe(IN_AIM_UP); expect(aim & (IN_AIM_LEFT | IN_AIM_RIGHT)).toBe(0); expect(aim & IN_RANGED).toBe(IN_RANGED);
    // The nearest armed crystal wins.
    d.crystals = 0b101; s.player.x = 60 * SUB;
    expect(sunTarget(d, 65, 215)?.x).toBe(crystalBox(0).x + 6);
    d.crystals = 0; expect(sunTarget(d, 65, 215)).toBeNull();
  });
  it("the mirror guard throws plain shots back as daggers but melee and the charged wave still land", () => {
    const s = createSim(L3); const d = s.dark!;
    d.attack = "mirror"; d.t = 0;
    s.player.x = (Math.floor(d.x / SUB) - 45) * SUB; s.player.y = 206 * SUB;
    step(L3, s, IN_RANGED | IN_AIM_RIGHT);
    for (let i = 0; i < 12; i++) step(L3, s, IN_AIM_RIGHT);
    expect(d.hp).toBe(T.phaseHp[2]);
    expect(s.playerShots).toHaveLength(0);
    expect(d.shots.filter(x => x.kind === "dagger")).toHaveLength(1);
    expect(d.shots[0]!.vx).toBeLessThan(0); // it flies back at the player
    expect(damageDark(d, T.dmgMelee)).not.toBe(0); expect(d.hp).toBe(T.phaseHp[2]! - 1);
    damageDark(d, T.dmgCharged); expect(d.hp).toBe(T.phaseHp[2]! - 7);
  });
  it("the tide is a pure function of the phase clock: warning first, then lava that spares the high islands", () => {
    const d = abyss(); const at = (f: number) => { d.phaseFrame = f; return darkTide(d); };
    const period = T.tide.low + T.tide.rumble + T.tide.high + T.tide.recede;
    expect(at(0)).toMatchObject({ stage: "low", height: 0 });
    expect(at(T.tide.low)).toMatchObject({ stage: "rumble", height: 0, left: T.tide.rumble });
    expect(T.tide.rumble).toBeGreaterThanOrEqual(60);
    expect(at(T.tide.low + T.tide.rumble + T.tide.rise)).toMatchObject({ stage: "high", height: T.tide.top });
    expect(at(period - 1).stage).toBe("recede"); expect(at(period)).toMatchObject({ stage: "low", height: 0 });
    for (let f = 1; f < period * 2; f++) expect(Math.abs(at(f).height - at(f - 1).height)).toBeLessThanOrEqual(3);
    const phase2 = createDark(arena, 1); phase2.phaseFrame = T.tide.low + T.tide.rumble + 60;
    expect(darkTide(phase2).height).toBe(0);
    // High tide burns the floor…
    const low = abyss(); low.phaseFrame = T.tide.low + T.tide.rumble + 60;
    updateFinale(arena, low, hero(240), () => false);
    expect(low.playerHp).toBe(2);
    // …but every high island stays above it.
    for (const box of darkAbyssBoxes(abyss()).filter(b => b.y <= 160)) {
      const safe = abyss(); safe.phaseFrame = T.tide.low + T.tide.rumble + 60;
      updateFinale(arena, safe, hero(box.x + 10, box.y - 18), () => false);
      expect(safe.playerHp).toBe(3);
      expect(box.y).toBeLessThan(arena.floor - T.tide.top);
    }
    expect(darkAbyssBoxes(abyss())).toHaveLength(5);
  });
  it("the Black Sun interrupts once at low health; breaking all three crystals stuns him for triple damage", () => {
    const d = abyss(); d.hp = T.blackSun.atHp; d.t = 999; const p = hero(40, 142);
    updateFinale(arena, d, p, () => false);
    expect(d).toMatchObject({ attack: "blacksun", crystals: 7, sunDone: true });
    for (let i = 0; i < 40; i++) updateFinale(arena, d, p, () => false);
    expect(darkTangible(d)).toBe(false); expect(damageDark(d, T.dmgCharged)).toBe(0); expect(d.hp).toBe(T.blackSun.atHp);
    expect(breakCrystal(d, { x: 0, y: 0, w: 4, h: 4 })).toBe(false);
    expect(breakCrystal(d, crystalBox(0))).toBe(true); expect(breakCrystal(d, crystalBox(0))).toBe(false);
    expect(breakCrystal(d, crystalBox(2))).toBe(true); expect(d.attack).toBe("blacksun");
    expect(breakCrystal(d, crystalBox(1))).toBe(true);
    expect(d).toMatchObject({ attack: "stun", t: 0, crystals: 0 });
    expect(damageMultiplier(d)).toBe(T.stunMult);
    damageDark(d, 1); expect(d.hp).toBe(T.blackSun.atHp - T.stunMult);
    for (let i = 0; i < T.blackSun.stun; i++) updateFinale(arena, d, p, () => false);
    expect(d.attack).not.toBe("stun"); expect(d.attack).not.toBe("blacksun"); // it never comes back
  });
  it("a Black Sun that finishes charging sends three shock rings, then the cycle resumes", () => {
    const d = abyss(); d.hp = T.blackSun.atHp; d.t = 999; const p = hero(40, 142);
    updateFinale(arena, d, p, () => false);
    let waves = 0, before = 0;
    for (let i = 0; i < T.blackSun.charge + T.blackSun.ringEnd && d.attack === "blacksun"; i++) {
      updateFinale(arena, d, p, () => false);
      const now = d.shots.filter(x => x.kind === "wave").length;
      if (d.t <= T.blackSun.charge) expect(now).toBe(0);
      if (now > before) waves += now - before;
      before = now;
    }
    expect(waves).toBe(T.blackSun.rings.length * 2);
    expect(d.attack).not.toBe("blacksun"); expect(d.sunDone).toBe(true);
    expect(d.hp).toBe(T.blackSun.atHp);
  });
  it("a death in phase 3 restarts phase 3 with full health and a fresh Black Sun", () => {
    const s = createSim(L3);
    for (let i = 0; i < 120; i++) step(L3, s, 0);
    s.dark!.hp = 50; s.dark!.sunDone = true; s.dark!.flawlessMask = 3; s.dark!.playerHp = 1; s.dark!.invuln = 0;
    s.dark!.attack = "lazy"; s.dark!.t = -100000; s.dark!.shots = []; s.dark!.clones = [];
    s.dark!.phaseFrame = T.tide.low + T.tide.rumble + 40; // stand in the lava
    s.player.x = 60 * SUB; s.player.y = 206 * SUB;
    const deaths = s.deaths;
    for (let i = 0; i < 120 && s.deaths === deaths; i++) step(L3, s, 0);
    expect(s.deaths).toBe(deaths + 1);
    for (let i = 0; i < 40; i++) step(L3, s, 0);
    expect(s.dark).toMatchObject({ phase: 2, hp: T.phaseHp[2], playerHp: 3, flawlessMask: 3, sunDone: false, crystals: 0 });
    expect(s.dark!.phaseFrame).toBeLessThan(20);
  });
  it("every phase-3 telegraph is at least 18 frames (30 for big attacks), under the projectile cap, and hashed", () => {
    expect(T.combo.telegraph).toBeGreaterThanOrEqual(18);
    expect(T.hellfire.marker).toBeGreaterThanOrEqual(18);
    expect(T.storm.telegraph + T.echo.fade).toBeGreaterThanOrEqual(30);
    expect(T.meteor.marker).toBeGreaterThanOrEqual(30);
    expect(T.beam.warn).toBeGreaterThanOrEqual(30);
    expect(T.blackSun.charge).toBeGreaterThanOrEqual(240);
    const beam = abyss(); beam.attack = "beam"; beam.t = 0;
    updateFinale(arena, beam, hero(60, 142), () => false);
    expect(beamBox(arena, beam)).toMatchObject({ active: false, w: T.beam.w });
    const s = createSim(L3); let most = 0;
    for (let i = 0; i < 1500; i++) { step(L3, s, 0); most = Math.max(most, s.dark!.shots.length); if (s.dark!.playerHp < 3) s.dark!.playerHp = 3; }
    expect(most).toBeGreaterThan(8); expect(most).toBeLessThanOrEqual(T.maxShots);
    const d = abyss(); const a = hashDark(d);
    d.crystals = 5; const b = hashDark(d); d.sunDone = true; const c = hashDark(d);
    expect(new Set([a, b, c]).size).toBe(3);
  });
  it("the reveal scene is untimed: four Arabic lines, the name on the third, then the fall into the Abyss", () => {
    const s = structuredClone(botRun("p2").s); const rec = new InputRecorder(); const before = hashState(s);
    const scene = createCinematic("fall2", "اكس دريم", false, "xdream_dark");
    expect(cinematicLineCount("xdream_dark", "fall2")).toBe(5); expect(scene.canSkip).toBe(true);
    for (let i = 0; i < 300; i++) recordGameplayStep(L2, s, rec, 2, scene);
    expect(rec.frames).toHaveLength(0); expect(hashState(s)).toBe(before); expect(s.pendingTransition).toBe(2);
    expect(cinematicLine(scene).speaker).toBe("اكس دريم"); expect(cinematicRevealed(scene)).toBe(false);
    scene.elapsed = 9000; // reading speed never advances the scene
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicLine(scene).speaker).toBe("مجهول"); expect(cinematicRevealed(scene)).toBe(false);
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicRevealed(scene)).toBe(true);
    expect(cinematicLine(scene)).toMatchObject({ speaker: "اكس دريم الأسود" }); expect(cinematicLine(scene).text).toContain("اكس دريم الأسود");
    expect(advanceCinematic(scene)).toBe(false); expect(cinematicFalling(scene)).toBe(false);
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicFalling(scene)).toBe(true); expect(cinematicLine(scene).text).toBe(""); expect(cinematicAutoDone(scene)).toBe(false);
    scene.elapsed += FALL_SCENE_MS; expect(cinematicAutoDone(scene)).toBe(true);
    expect(advanceCinematic(scene)).toBe(true);
    const defeat = createCinematic("defeat", "اكس دريم", false, "xdream_dark");
    expect(cinematicRevealed(defeat)).toBe(true); expect(cinematicLine(defeat).text).toContain("خسرت");
  }, 240_000);
});

describe("final boss xdream_dark — endings and campaign integration", () => {
  it("is the eighth official entry, with no chest, and old recordings are rejected by version", () => {
    expect(CAMPAIGN_LEVELS.map(l => l.id)).toEqual(["w1", "w2", "khashmrita", "w3", "w4", "solatri", "w5", "xdream_dark"]);
    expect(GAME_VERSION).toBe("19");
    const { s, inputs, frames } = botRun("full");
    expect(s.finished).toBe(true); expect(s.finishFrame).toBe(frames); expect(s.pendingChest).toBe(-1);
    const payload = { levelId: "xdream_dark", inputRle: encodeRLE(inputs), finalHash: hashState(s), picks: [], exitPick: [] };
    const v = verifySegment(CAMPAIGN_LEVELS[7]!, payload, 7);
    expect(v).toMatchObject({ levelIndex: 7, finishFrame: frames, deaths: 0 });
    expect(() => verifySegment(CAMPAIGN_LEVELS[7]!, { ...payload, exitPick: [0] }, 7)).toThrow("زائد");
  }, 240_000);
  it("the official run needs all eight entries in order", () => {
    const { s, inputs } = botRun("full");
    const last = { levelId: "xdream_dark", inputRle: encodeRLE(inputs), finalHash: hashState(s), picks: [], exitPick: [] };
    expect(() => verifySpeedrun(Array.from({ length: 7 }, () => last))).toThrow("اكس دريم الأسود");
    // Eight entries pass the count check; the replay check then rejects the wrong first level.
    expect(() => verifySpeedrun(Array.from({ length: 8 }, () => last))).toThrow("ترتيب مراحل السبيد رن");
  }, 240_000);
  it("verifies the final fight with cards carried from earlier chests", () => {
    const loadout = addCard(addCard(emptyLoadout(), 0), 3);
    const s = createSim(L3, loadout); const r = runDarkBot(L3, s);
    expect(s.finished).toBe(true); expect(r.deaths).toBe(0);
    const payload = { levelId: L3.id, inputRle: encodeRLE(r.inputs), finalHash: hashState(s), picks: [], exitPick: [] };
    expect(verifySegment(L3, payload, 7, loadout).loadout).toEqual([...loadout]);
    // The same inputs do not verify against a different loadout unless the fight is identical.
    expect(hashState(replay(L3, r.inputs, loadout))).toBe(hashState(s));
  }, 240_000);
  it("the defeat scene stops on a choice that only a button can answer, even when skipped", () => {
    const scene = createCinematic("defeat", "اكس دريم", true, "xdream_dark");
    expect(cinematicLineCount("xdream_dark", "defeat")).toBe(3);
    expect(cinematicChoice(scene)).toBe(false);
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicLine(scene).text).toContain("ندمج"); expect(cinematicChoice(scene)).toBe(false);
    expect(advanceCinematic(scene)).toBe(false);
    expect(cinematicChoice(scene)).toBe(true); expect(cinematicLine(scene).text).toBe("");
    const skipped = createCinematic("defeat", "اكس دريم", true, "xdream_dark");
    expect(skipToChoice(skipped)).toBe(true); expect(cinematicChoice(skipped)).toBe(true);
    expect(skipToChoice(createCinematic("fall1", "اكس دريم", true, "xdream_dark"))).toBe(false);
    expect(skipToChoice(createCinematic("defeat", "اكس دريم", true, "solatri"))).toBe(false);
    expect(cinematicChoice(createCinematic("defeat", "اكس دريم", true, "khashmrita"))).toBe(false);
  });
  it("both endings are untimed, read in Arabic and end on their cards", () => {
    const s = structuredClone(botRun("full").s); const rec = new InputRecorder(); const before = hashState(s);
    const good = endingScene("good", "بطوط");
    expect(good.kind).toBe("ending_good"); expect(cinematicRevealed(good)).toBe(true);
    for (let i = 0; i < 200; i++) recordGameplayStep(L, s, rec, 2, good);
    expect(rec.frames).toHaveLength(0); expect(hashState(s)).toBe(before);
    expect(canCompleteAfterCinematic(s, good, true)).toBe(false);
    expect(cinematicLine(good)).toMatchObject({ speaker: "بطوط" }); expect(cinematicLine(good).text).toContain("أرجّع");
    expect(cinematicCard(good)).toBeNull();
    expect(advanceCinematic(good)).toBe(false); expect(cinematicLine(good).text).toContain("النور");
    expect(advanceCinematic(good)).toBe(false); expect(cinematicLine(good).text).toContain("صديق");
    expect(advanceCinematic(good)).toBe(false);
    expect(cinematicCard(good)).toEqual({ title: "طلع الفجر", note: "انفتحت شخصية: اكس دريم الذهبي" });
    expect(advanceCinematic(good)).toBe(true);
    const bad = endingScene("bad", "بطوط");
    expect(bad.kind).toBe("ending_bad"); expect(cinematicLine(bad).text).toContain("الخوف");
    expect(advanceCinematic(bad)).toBe(false); expect(cinematicLine(bad).speaker).toBe("اكس دريم الأسود");
    expect(advanceCinematic(bad)).toBe(false); expect(cinematicLine(bad).text).toContain("الظل");
    expect(advanceCinematic(bad)).toBe(false); expect(cinematicCard(bad)?.title).toBe("حكم الظل");
    expect(advanceCinematic(bad)).toBe(false); expect(cinematicCard(bad)).toEqual({ title: "", note: "…هل انتهت القصة؟" });
    expect(advanceCinematic(bad)).toBe(true);
    expect(canCompleteAfterCinematic(s, null, true)).toBe(true);
  }, 240_000);
  it("each ending saves its own flag and unlocks its own skin", () => {
    expect(parseEndingFlags(null)).toEqual(NO_ENDINGS);
    expect(parseEndingFlags("not json")).toEqual(NO_ENDINGS);
    expect(parseEndingFlags('{"good":"yes","bad":1}')).toEqual(NO_ENDINGS);
    const good = withEnding(NO_ENDINGS, "good");
    expect(good).toEqual({ good: true, bad: false }); expect(NO_ENDINGS).toEqual({ good: false, bad: false });
    const both = withEnding(parseEndingFlags(serializeEndingFlags(good)), "bad");
    expect(both).toEqual({ good: true, bad: true });
    expect(ENDING_FLAGS_KEY).toContain("endings");
    const gold = SKINS.find(k => k.id === "gold")!, shadow = SKINS.find(k => k.id === "shadow")!;
    expect(gold).toMatchObject({ name: "اكس دريم الذهبي", requires: "good" });
    expect(shadow).toMatchObject({ name: "اكس دريم الأسود", requires: "bad" });
    expect(endingUnlocked(gold.requires, NO_ENDINGS)).toBe(false); expect(endingUnlocked(shadow.requires, NO_ENDINGS)).toBe(false);
    expect(endingUnlocked(gold.requires, good)).toBe(true); expect(endingUnlocked(shadow.requires, good)).toBe(false);
    expect(endingUnlocked(shadow.requires, both)).toBe(true);
    for (const base of BASE_SKINS) expect(endingUnlocked(base.requires, NO_ENDINGS)).toBe(true);
    expect(BASE_SKINS).toHaveLength(SKINS.length - 2); expect(isSkinId("gold")).toBe(true);
    // Same silhouette as the hero, different colours.
    const cells = (id: string) => paintSkin(SKINS.find(k => k.id === id)!, { st: "idle", ph: 0 })!.d;
    expect(cells("gold").map(c => !!c)).toEqual(cells("dream").map(c => !!c));
    expect(cells("shadow")).not.toEqual(cells("dream"));
  });
});
