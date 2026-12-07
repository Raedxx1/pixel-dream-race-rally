import { describe, expect, it } from "vitest";
import { BOSS_RULES, EV_BOSS_DEFEAT, createBoss, updateBoss, bossNose, hashBoss } from "../game/boss";
import { KHASHMRITA_TRIAL, WORLDS, CAMPAIGN_LEVELS } from "../game/level";
import { chooseChest, createSim, step, hashState, SUB, EV_PHASE } from "../game/sim";
import { InputRecorder, decodeRLE } from "../game/recorder";
import { createCinematic, advanceCinematic, cinematicLine, recordGameplayStep } from "../game/bossCinematic";
import { GAME_VERSION, assertCurrentGameVersion, verifySegment } from "../game/run";
import bossReplay from "./fixtures/boss-replay.json";
import world1Replay from "./fixtures/world-1-replay.json";

const arena = KHASHMRITA_TRIAL.boss;
if (!arena) throw new Error("Missing boss arena");
describe("Khashmrita boss encounter", () => {
  it("places only the first of the planned three bosses after world two for now", () => {
    expect(WORLDS.map(w => !!w.boss)).toEqual([false, false, false, false, false]);
    expect(CAMPAIGN_LEVELS.map(w => w.id)).toEqual(["w1", "w2", "khashmrita", "w3", "w4", "solatri", "w5", "xdream_dark"]);
  });
  it("never advances the timer or input recording during either cinematic", () => {
    for (const kind of ["intro", "defeat"] as const) {
      const s = createSim(KHASHMRITA_TRIAL); const rec = new InputRecorder(); const before = hashState(s);
      const scene = createCinematic(kind, "اكس دريم", false);
      for (let i = 0; i < 1080; i++) recordGameplayStep(KHASHMRITA_TRIAL, s, rec, 2, scene);
      expect(s.frame).toBe(0); expect(rec.frames).toHaveLength(0); expect(hashState(s)).toBe(before);
      recordGameplayStep(KHASHMRITA_TRIAL, s, rec, 2, null);
      expect(s.frame).toBe(1); expect(rec.frames).toEqual([2]);
    }
  });
  it("locks first-view intro and allows skipping only once seen", () => {
    expect(createCinematic("intro", "اكس دريم", false).canSkip).toBe(false);
    expect(createCinematic("intro", "بطوط", true).canSkip).toBe(true);
  });
  it("keeps dialogue on the same line indefinitely without player confirmation", () => {
    for (const kind of ["intro", "defeat"] as const) {
      const scene = createCinematic(kind, "اكس دريم", false);
      const initial = cinematicLine(scene);
      scene.elapsed = 600_000;
      expect(cinematicLine(scene)).toEqual(initial);
      expect(scene.lineIndex).toBe(0);
      expect(advanceCinematic(scene)).toBe(false);
      expect(scene.lineIndex).toBe(1);
      expect(cinematicLine(scene)).not.toEqual(initial);
    }
  });
  it("requires five intro confirmations or three defeat confirmations to end the scene", () => {
    const intro = createCinematic("intro", "اكس دريم", false);
    for (let i = 0; i < 4; i++) expect(advanceCinematic(intro)).toBe(false);
    expect(intro.lineIndex).toBe(4); expect(advanceCinematic(intro)).toBe(true);
    const defeat = createCinematic("defeat", "بطوط", false);
    expect(advanceCinematic(defeat)).toBe(false); expect(advanceCinematic(defeat)).toBe(false);
    expect(defeat.lineIndex).toBe(2); expect(advanceCinematic(defeat)).toBe(true);
  });
  it("has distinct nose rush, aimed leap/slam and parryable sneeze attacks", () => {
    const s = createSim(KHASHMRITA_TRIAL); const b = createBoss(arena);
    b.phase = "recover";
    const attacks = new Set<string>();
    for (let i = 0; i < 700; i++) { updateBoss(arena, b, s.player, () => false); attacks.add(b.phase); b.playerHp = 3; }
    expect(attacks.has("rush")).toBe(true); expect(attacks.has("leap")).toBe(true); expect(attacks.has("slam")).toBe(true); expect(attacks.has("sneeze")).toBe(true);
  });
  it("uses the same warned nose box and active hitbox, with a safe invulnerable dash", () => {
    const s = createSim(KHASHMRITA_TRIAL); const b = createBoss(arena);
    b.phase = "windup"; b.attack = 0; b.timer = 30;
    const warning = bossNose(b, true); b.phase = "rush";
    expect(bossNose(b)).toEqual(warning);
    if (!warning) throw new Error("Missing warning");
    s.player.x = (warning.x + 10) * SUB; s.player.y = warning.y * SUB; s.player.dashTimer = 5;
    updateBoss(arena, b, s.player, () => false); expect(b.playerHp).toBe(3);
    s.player.dashTimer = 0; b.timer = 30;
    updateBoss(arena, b, s.player, () => false); expect(b.playerHp).toBe(2);
    updateBoss(arena, b, s.player, () => false); expect(b.playerHp).toBe(2);
  });
  it("resets health and boss progress after death instead of granting a shortcut", () => {
    const s = createSim(KHASHMRITA_TRIAL);
    if (!s.boss) throw new Error("Missing boss");
    s.boss.hp = 1; s.boss.playerHp = 0; s.deadTimer = 1;
    step(KHASHMRITA_TRIAL, s, 0);
    expect(s.boss.hp).toBe(BOSS_RULES.health); expect(s.boss.playerHp).toBe(3);
    expect(s.boss.phase).toBe("dormant");
  });
  it("cannot finish by running through the arena before defeating the boss", () => {
    const s = createSim(KHASHMRITA_TRIAL); s.player.x = 31 * 16 * SUB;
    step(KHASHMRITA_TRIAL, s, 0); expect(s.finished).toBe(false);
  });
  it("includes attack clocks, health and projectiles in replay integrity", () => {
    const b = createBoss(arena); const initial = hashBoss(b);
    b.hp--; expect(hashBoss(b)).not.toBe(initial);
    const changed = hashBoss(b); b.projectiles.push({ x: 0, y: 0, vx: 1, vy: 0, life: 100, kind: "wave" }); expect(hashBoss(b)).not.toBe(changed);
  });
  it("completes the separate official boss entry and verifies its replay", () => {
    const world = CAMPAIGN_LEVELS[2]; if (!world) throw new Error("Missing boss entry");
    const s = createSim(world); const phases = new Set<string>();
    for (const input of decodeRLE(bossReplay.inputRle)) { step(world, s, input); if (s.boss) phases.add(s.boss.phase); }
    expect(s.boss?.hp).toBe(0); expect(s.boss?.phase).toBe("defeated"); expect(s.deaths).toBe(0);
    expect(phases.has("sneeze")).toBe(true); expect(phases.has("leap")).toBe(true);
    for (const pick of bossReplay.exitPick) if (s.pendingChest >= 0) chooseChest(s, pick);
    verifySegment(CAMPAIGN_LEVELS[0]!, world1Replay, 0);
    expect(verifySegment(world, bossReplay, 2).finishFrame).toBe(s.frame);
  });
  it("does not mistake a desert phase change for the boss defeat jingle", () => {
    expect(EV_PHASE & EV_BOSS_DEFEAT).toBe(0);
  });
  it("rejects recordings from the previous boss-free rules", () => {
    expect(GAME_VERSION).toBe("19"); expect(() => assertCurrentGameVersion("13")).toThrow("تغيّرت قواعد اللعبة");
  });
});