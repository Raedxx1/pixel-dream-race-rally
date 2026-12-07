import { describe, expect, it } from "vitest";
import { CARD_DEFS, CARD_SEASON_SEED, cardSeedForRun, lootWeights, addCard, cardIndex, cardStats, cardValueText, emptyLoadout, rollOffer } from "../game/cards";
import { KHASHMRITA_TRIAL, WORLDS, type Level } from "../game/level";
import { chooseChest, createSim, EV_EARTHQUAKE, EV_SHIELD_ABSORB, hashState, step, SUB, type Enemy } from "../game/sim";
import { IN_ATTACK, IN_DASH, IN_DOWN, IN_RIGHT } from "../game/input";

import { encodeRLE, verifyReplay } from "../game/recorder";
import { verifySegment } from "../game/run";

const flat: Level = {
  id: "cards-test", name: "اختبار البطاقات", theme: "desert", width: 30, height: 8,
  tiles: Array.from({ length: 8 }, (_, y) => y >= 6 ? "#".repeat(30) : y === 5 ? `..C${".".repeat(26)}G` : ".".repeat(30)),
  startX: 2, startY: 5, signs: [], enemies: [],
};

function withCard(id: (typeof CARD_DEFS)[number]["id"], stacks = 1) {
  let loadout = emptyLoadout();
  for (let i = 0; i < stacks; i++) loadout = addCard(loadout, cardIndex(id));
  return loadout;
}

function enemyAt(x: number, y: number): Enemy {
  return { kind: "brute", state: "patrol", x: x * SUB, y: y * SUB, w: 24, h: 26, minX: (x - 20) * SUB, maxX: (x + 20) * SUB, baseY: (y + 26) * SUB, facing: -1, timer: 0, cooldown: 80, aimX: 0, aimY: 0 };
}

describe("official roguelike cards", () => {
  it("randomizes Solatri tiers instead of guaranteeing the same legendary set", () => {
    const offers = Array.from({ length: 100 }, (_, seed) => rollOffer(seed, 5, 1, 5, emptyLoadout(), "solatri"));
    expect(new Set(offers.map(offer => offer.join(","))).size).toBeGreaterThan(90);
    expect(offers.every(offer => new Set(offer).size === 5)).toBe(true);
    expect(offers.some(offer => offer.every(index => CARD_DEFS[index]?.rarity !== "legendary"))).toBe(true);
    expect(offers.some(offer => offer.some(index => CARD_DEFS[index]?.rarity === "legendary"))).toBe(true);
  });

  it("renormalizes available boss tiers when legendary cards are maxed", () => {
    const loadout = CARD_DEFS.map(card => card.rarity === "legendary" ? 2 : 0);
    const offer = rollOffer(CARD_SEASON_SEED, 5, 1, 5, loadout, "solatri");
    expect(offer).toHaveLength(5);
    expect(offer.every(index => ["rare", "epic"].includes(CARD_DEFS[index]?.rarity ?? ""))).toBe(true);
    expect(offer.every(index => (loadout[index] ?? 0) < 2)).toBe(true);
  });

  it("raises good-luck odds with every world and the stronger boss", () => {
    const positions = [0, 1, 3, 4, 6];
    let priorGood = 0;
    let priorLegendary = 0;
    for (const position of positions) {
      const weights = lootWeights(position);
      expect(weights.reduce((a, b) => a + b, 0)).toBe(1000);
      const good = (weights[2] ?? 0) + (weights[3] ?? 0);
      expect(good).toBeGreaterThan(priorGood);
      expect(weights[3]).toBeGreaterThan(priorLegendary);
      priorGood = good; priorLegendary = weights[3] ?? 0;
    }
    expect(lootWeights(2, true)).toEqual([0, 400, 450, 150]);
    expect(lootWeights(5, "solatri")).toEqual([0, 200, 500, 300]);
  });

  it("draws cards according to the stated rarity odds", () => {
    for (const [position, boss] of [[0, false], [6, false], [2, true], [5, "solatri"]] as const) {
      const counts = [0, 0, 0, 0];
      const rarities = ["common", "rare", "epic", "legendary"];
      const samples = 5000;
      for (let seed = 0; seed < samples; seed++) {
        const index = rollOffer(seed, position, 1, 1, emptyLoadout(), boss)[0]!;
        const tier = rarities.indexOf(CARD_DEFS[index]!.rarity);
        counts[tier] = (counts[tier] ?? 0) + 1;
      }
      lootWeights(position, boss).forEach((weight, index) => {
        expect(Math.abs((counts[index] ?? 0) / samples - weight / 1000)).toBeLessThan(0.025);
      });
    }
  });

  it.each([
    ["fleet_step", { runPct: 3, attackCooldown: 23 }],
    ["quick_hands", { attackCooldown: 22, reachPx: 46 }],
    ["burst_fan", { halfWidthPx: 12, reachPx: 47 }],
    ["duelist", { attackCooldown: 23, halfWidthPx: 12 }],
    ["wind_runner", { runPct: 8, dashFrames: 11 }],
    ["long_lance", { reachPx: 54, halfWidthPx: 12 }],
    ["guard_runner", { shieldCapacity: 1, runPct: 4 }],
    ["bounty_hunter", { killBoostPct: 6, reachPx: 48 }],
    ["dash_duelist", { dashFrames: 11, attackCooldown: 21 }],
    ["storm_hunter", { electricDash: true, killBoostPct: 6 }],
    ["rescue_guard", { fallSave: true, shieldCapacity: 1 }],
    ["combo_master", { chain: true, reachPx: 52 }],
    ["thunder_fist", { attackCooldown: 19, halfWidthPx: 14 }],
    ["siege_breaker", { reachPx: 60, shieldCapacity: 1 }],
    ["storm_king", { electricDash: true, runPct: 12, dashFrames: 12 }],
    ["phoenix", { fallSave: true, bossBarrier: true, shieldCapacity: 1 }],
    ["titan", { earthquake: true, reachPx: 56, halfWidthPx: 14 }],
    ["dream_core", { chain: true, runPct: 10, killBoostPct: 7 }],
  ] as const)("applies every feature of new card %s", (id, expected) => {
    expect(cardStats(withCard(id))).toMatchObject(expected);
  });

  it("combines new and old cards with shared stacking and caps", () => {
    let loadout = withCard("guard_runner", 2);
    loadout = addCard(loadout, cardIndex("lightness"));
    expect(cardStats(loadout)).toMatchObject({ runPct: 12, shieldCapacity: 1 });
    const maxed = CARD_DEFS.map(() => 2);
    expect(cardStats(maxed)).toMatchObject({ runPct: 35, dashFrames: 12, shieldCapacity: 3, attackCooldown: 4 });
  });

  it("replays a seeded completed stage and rejects a different run's seed", () => {
    const level = { ...flat, id: "w1" };
    const seed = cardSeedForRun("00000000-0000-4000-8000-000000000001");
    const otherSeed = cardSeedForRun("00000000-0000-4000-8000-000000000002");
    expect(seed).not.toBe(otherSeed);
    const state = createSim(level, emptyLoadout(), seed);
    const frames: number[] = [];
    for (let i = 0; i < 1000 && !state.finished; i++) { step(level, state, IN_RIGHT); frames.push(IN_RIGHT); }
    expect(state.finished).toBe(true);
    expect(state.pendingChest).toBe(1);
    chooseChest(state, 0);
    const payload = { levelId: level.id, inputRle: encodeRLE(frames), finalHash: hashState(state), picks: [], exitPick: [0] };
    expect(verifySegment(level, payload, 0, emptyLoadout(), seed).loadout).toEqual(state.loadout);
    expect(verifyReplay(level, frames, hashState(state), emptyLoadout(), [], [0], seed)).toBe(true);
    expect(() => verifySegment(level, payload, 0, emptyLoadout(), otherSeed)).toThrow("الإعادة لا تطابق");
  });
  it("uses a stable seed, unique offers and exact rarity tables", () => {
    const a = rollOffer(CARD_SEASON_SEED, 1, 0, 3, emptyLoadout());
    expect(a).toEqual(rollOffer(CARD_SEASON_SEED, 1, 0, 3, emptyLoadout()));
    expect(new Set(a).size).toBe(3);
    expect(a).toHaveLength(3);
    const boss = rollOffer(CARD_SEASON_SEED, 2, 1, 5, emptyLoadout(), true);
    expect(boss).toHaveLength(5);
    expect(boss.every(index => CARD_DEFS[index]?.rarity !== "common")).toBe(true);
  });

  it("excludes maxed cards and falls to a lower rarity when needed", () => {
    const loadout = emptyLoadout();
    for (const rarity of ["legendary", "epic"] as const) {
      CARD_DEFS.forEach((card, index) => { if (card.rarity === rarity) loadout[index] = 2; });
    }
    const offer = rollOffer(CARD_SEASON_SEED, 0, 1, 3, loadout);
    expect(offer).toHaveLength(3);
    expect(offer.every(index => CARD_DEFS[index]?.rarity === "common" || CARD_DEFS[index]?.rarity === "rare")).toBe(true);
    const maxed = Array<number>(CARD_DEFS.length).fill(2);
    expect(rollOffer(CARD_SEASON_SEED, 0, 1, 3, maxed)).toEqual([]);
  });

  it("halves second stacks and caps run and dash bonuses", () => {
    const speed = withCard("lightness", 2);
    expect(cardStats(speed).runPct).toBe(9);
    const dash = withCard("extended_dash", 2);
    expect(cardStats(dash).dashFrames).toBe(12);
    const maxed = Array<number>(CARD_DEFS.length).fill(2);
    expect(cardStats(maxed).shieldCapacity).toBe(3);
    expect(cardStats(maxed).runPct).toBeLessThanOrEqual(35);
    expect(cardStats(maxed).dashFrames).toBe(12);
  });

  it("gives each card a replay-visible loadout and state hash", () => {
    const plain = createSim(flat);
    const loaded = createSim(flat, withCard("energy_shield"));
    expect(loaded.shields).toBe(1);
    expect(hashState(loaded)).not.toBe(hashState(plain));
    const before = hashState(loaded);
    loaded.invuln = 72;
    expect(hashState(loaded)).not.toBe(before);
  });

  it("absorbs only one hit per shield and holds further hits for 72 frames", () => {
    const s = createSim(flat, withCard("energy_shield"));
    s.enemies = [];
    s.player.y = 64 * SUB;
    const shot = () => ({ x: s.player.x + 5 * SUB, y: s.player.y + 8 * SUB, vx: 0, vy: 0, life: 100 });
    s.shots = [shot()];
    step(flat, s, 0);
    expect(s.shields).toBe(0); expect(s.invuln).toBe(72); expect(s.deaths).toBe(0);
    s.shots = [shot()];
    step(flat, s, 0);
    expect(s.shields).toBe(0); expect(s.deaths).toBe(0);
    for (let i = 0; i < 71; i++) step(flat, s, 0);
    s.shots = [shot()];
    step(flat, s, 0);
    expect(s.deaths).toBe(1);
  });

  it("never lets shields absorb spikes, lasers, saws or falls", () => {
    const s = createSim(flat, withCard("two_shields"));
    s.player.y = 1000 * SUB;
    step(flat, s, 0);
    expect(s.deaths).toBe(1); expect(s.shields).toBe(2);
  });

  it("refills shields at a new checkpoint and on respawn", () => {
    const s = createSim(flat, withCard("energy_shield"));
    s.shields = 0;
    step(flat, s, 0);
    expect(s.checkpointTile).toBeGreaterThanOrEqual(0); expect(s.shields).toBe(1);
    s.shields = 0; s.deadTimer = 1;
    step(flat, s, 0);
    expect(s.shields).toBe(1);
  });

  it("freezes an arena chest and never reopens a claimed chest after death", () => {
    const world = WORLDS[1]!;
    const s = createSim(world);
    for (const enemy of s.enemies) if (enemy.arenaId === 2) enemy.state = "dead";
    step(world, s, 0);
    expect(s.pendingChest).toBe(0); expect(s.pendingOffer).toHaveLength(3);
    const frame = s.frame;
    step(world, s, 0);
    expect(s.frame).toBe(frame);
    chooseChest(s, 0);
    expect(s.pendingChest).toBe(-1);
    s.deadTimer = 1; s.checkpointCombatMask = 0;
    step(world, s, 0);
    expect(s.claimedChestMask & 1).toBe(1);
    expect(s.pendingChest).toBe(-1);
  });

  it("makes electric dash kill ordinary enemies and break projectiles", () => {
    const s = createSim(flat, withCard("electric_dash"));
    s.enemies = [enemyAt(Math.floor(s.player.x / SUB) + 12, 70)];
    s.shots = [{ x: s.player.x + 5 * SUB, y: s.player.y + 8 * SUB, vx: 0, vy: 0, life: 100 }];
    step(flat, s, IN_DASH);
    expect(s.enemies[0]?.state).toBe("dead"); expect(s.shots).toHaveLength(0); expect(s.deaths).toBe(0);
  });

  it("resets melee cooldown on every kill with chain", () => {
    const s = createSim(flat, withCard("chain"));
    s.enemies = [enemyAt(Math.floor(s.player.x / SUB) + 20, 70)];
    step(flat, s, IN_ATTACK); step(flat, s, 0);
    expect(s.enemies[0]?.state).toBe("dead"); expect(s.player.attackCooldown).toBe(0);
  });

  it("lands a 64px earthquake beyond ordinary melee reach", () => {
    const s = createSim(flat, withCard("earthquake"));
    s.player.y = 30 * SUB; s.player.onGround = false;
    s.enemies = [enemyAt(Math.floor(s.player.x / SUB) + 57, 70)];
    let waved = false;
    step(flat, s, IN_ATTACK | IN_DOWN);
    expect(s.quakeArmed).toBe(true);
    for (let i = 0; i < 45 && !waved; i++) { step(flat, s, 0); waved = (s.events & EV_EARTHQUAKE) !== 0; }
    expect(waved).toBe(true); expect(s.enemies[0]?.state).toBe("dead");
  });

  it("absorbs every second boss hit with boss barrier and shields before boss health", () => {
    const barrier = createSim(KHASHMRITA_TRIAL, withCard("boss_barrier"));
    const boss = barrier.boss!;
    boss.phase = "slam"; boss.timer = 30;
    barrier.player.x = boss.x; barrier.player.y = boss.y;
    step(KHASHMRITA_TRIAL, barrier, 0);
    expect(boss.playerHp).toBe(2); expect(barrier.bossHits).toBe(1);
    boss.invuln = 0; barrier.invuln = 0; boss.phase = "slam"; boss.timer = 30;
    barrier.player.x = boss.x; barrier.player.y = boss.y;
    step(KHASHMRITA_TRIAL, barrier, 0);
    expect(boss.playerHp).toBe(2); expect(barrier.bossHits).toBe(2);
    expect(barrier.events & EV_SHIELD_ABSORB).toBe(EV_SHIELD_ABSORB);

    const shielded = createSim(KHASHMRITA_TRIAL, withCard("energy_shield"));
    const other = shielded.boss!; other.phase = "slam"; other.timer = 30;
    shielded.player.x = other.x; shielded.player.y = other.y;
    step(KHASHMRITA_TRIAL, shielded, 0);
    expect(shielded.shields).toBe(0); expect(other.playerHp).toBe(3);
  });

  it("keeps lasers lethal with the maximum loadout", () => {
    const loadout = Array<number>(CARD_DEFS.length).fill(2);
    const laser: Level = { ...flat, mechanics: { lasers: [{ x: 32, y: 0, w: 20, h: 96, period: 60, on: 60, warning: 0, offset: 0 }], saws: [], switches: [], gates: [] } };
    const s = createSim(laser, loadout);
    step(laser, s, 0);
    expect(s.deaths).toBe(1); expect(s.fallSaveReady).toBe(true);
  });

  it("saves the first spike fall to stable ground but not a second one", () => {
    const s = createSim(flat, withCard("fall_save"));
    s.lastSafeX = 48 * SUB; s.lastSafeY = 64 * SUB;
    s.player.y = 1000 * SUB;
    step(flat, s, 0);
    expect(s.deaths).toBe(0); expect(s.player.x).toBe(48 * SUB); expect(s.fallSaveReady).toBe(false);
    s.player.y = 1000 * SUB;
    step(flat, s, 0);
    expect(s.deaths).toBe(1);
  });
});

describe("chest card text", () => {
  it("does not throw for a card already at its stack limit", () => {
    const index = 0;
    const maxed = addCard(addCard(emptyLoadout(), index), index);
    expect(() => cardValueText(index, maxed)).not.toThrow();
  });
});
