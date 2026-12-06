import { describe, expect, it } from "vitest";
import { CARD_DEFS, CARD_SEASON_SEED, addCard, cardIndex, cardStats, cardValueText, emptyLoadout, rollOffer } from "../game/cards";
import { KHASHMRITA_TRIAL, WORLDS, type Level } from "../game/level";
import { chooseChest, createSim, EV_EARTHQUAKE, EV_SHIELD_ABSORB, hashState, step, SUB, type Enemy } from "../game/sim";
import { IN_ATTACK, IN_DASH, IN_DOWN } from "../game/input";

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
  it("gives Solatri five unique higher-tier cards: both legendaries and three epics", () => {
    const offer = rollOffer(CARD_SEASON_SEED, 5, 1, 5, emptyLoadout(), "solatri");
    expect(offer).toEqual(rollOffer(CARD_SEASON_SEED, 5, 1, 5, emptyLoadout(), "solatri"));
    expect(new Set(offer).size).toBe(5);
    expect(offer.filter(index => CARD_DEFS[index]?.rarity === "legendary")).toHaveLength(2);
    expect(offer.filter(index => CARD_DEFS[index]?.rarity === "epic")).toHaveLength(3);
  });

  it("uses the highest remaining Solatri cards when higher-tier cards are maxed", () => {
    const loadout = CARD_DEFS.map(card => card.rarity === "legendary" ? 2 : 0);
    const offer = rollOffer(CARD_SEASON_SEED, 5, 1, 5, loadout, "solatri");
    expect(offer.filter(index => CARD_DEFS[index]?.rarity === "epic")).toHaveLength(4);
    expect(offer.filter(index => CARD_DEFS[index]?.rarity === "rare")).toHaveLength(1);
    expect(offer.every(index => (loadout[index] ?? 0) < 2)).toBe(true);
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
