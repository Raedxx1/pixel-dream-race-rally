// Pure, replay-safe card rules. All gameplay values are integers.
export type CardRarity = "common" | "rare" | "epic" | "legendary";
export type CardId =
  | "lightness" | "far_burst" | "fast_strike" | "wide_burst"
  | "energy_shield" | "extended_dash" | "large_reach" | "hunter"
  | "electric_dash" | "fall_save" | "two_shields" | "chain"
  | "earthquake" | "boss_barrier";

export interface CardDefinition {
  id: CardId;
  name: string;
  rarity: CardRarity;
  maxStacks: 2;
  effect: {
    runPct?: number;
    reachPx?: number;
    cooldownFrames?: number;
    halfWidthPx?: number;
    shields?: number;
    dashFrames?: number;
    killBoostDelta?: number;
    electricDash?: 1;
    fallSave?: 1;
    chain?: 1;
    earthquake?: 1;
    bossBarrier?: 1;
  };
}

export const CARD_DEFS: readonly CardDefinition[] = [
  { id: "lightness", name: "خفّة", rarity: "common", maxStacks: 2, effect: { runPct: 6 } },
  { id: "far_burst", name: "انفجار بعيد", rarity: "common", maxStacks: 2, effect: { reachPx: 6 } },
  { id: "fast_strike", name: "ضربة سريعة", rarity: "common", maxStacks: 2, effect: { cooldownFrames: 3 } },
  { id: "wide_burst", name: "انفجار عريض", rarity: "common", maxStacks: 2, effect: { halfWidthPx: 3 } },
  { id: "energy_shield", name: "درع طاقة", rarity: "rare", maxStacks: 2, effect: { shields: 1 } },
  { id: "extended_dash", name: "داش ممتد", rarity: "rare", maxStacks: 2, effect: { dashFrames: 2 } },
  { id: "large_reach", name: "مدى كبير", rarity: "rare", maxStacks: 2, effect: { reachPx: 12 } },
  { id: "hunter", name: "صيّاد", rarity: "rare", maxStacks: 2, effect: { killBoostDelta: 2 } },
  { id: "electric_dash", name: "داش كهربائي", rarity: "epic", maxStacks: 2, effect: { electricDash: 1 } },
  { id: "fall_save", name: "نجاة من السقوط", rarity: "epic", maxStacks: 2, effect: { fallSave: 1 } },
  { id: "two_shields", name: "درعان", rarity: "epic", maxStacks: 2, effect: { shields: 2 } },
  { id: "chain", name: "سلسلة", rarity: "epic", maxStacks: 2, effect: { chain: 1 } },
  { id: "earthquake", name: "زلزال", rarity: "legendary", maxStacks: 2, effect: { earthquake: 1 } },
  { id: "boss_barrier", name: "حاجز البوس", rarity: "legendary", maxStacks: 2, effect: { bossBarrier: 1 } },
] as const;

export const CARD_COUNT = CARD_DEFS.length;
export const CARD_SEASON_SEED = 0x58d2026;
export const MAX_RUN_BONUS_PCT = 35;
export const MAX_DASH_BONUS_FRAMES = 2;
export const MAX_SHIELDS = 3;
export type Loadout = number[];

export function emptyLoadout(): Loadout {
  return Array<number>(CARD_COUNT).fill(0);
}

export function normalizeLoadout(loadout?: readonly number[]): Loadout {
  const result = emptyLoadout();
  for (let i = 0; i < result.length; i++) {
    const count = loadout?.[i] ?? 0;
    result[i] = Number.isInteger(count) ? Math.max(0, Math.min(2, count)) : 0;
  }
  return result;
}

export function cardIndex(id: CardId): number {
  return CARD_DEFS.findIndex(card => card.id === id);
}

export function addCard(loadout: readonly number[], index: number): Loadout {
  const next = normalizeLoadout(loadout);
  const card = CARD_DEFS[index];
  if (!card || next[index]! >= card.maxStacks) throw new Error("البطاقة بلغت الحد الأقصى");
  next[index] = next[index]! + 1;
  return next;
}

/** The second copy contributes exactly half the first, using integer division. */
function stacked(loadout: readonly number[], index: number, value = 0): number {
  const count = loadout[index] ?? 0;
  const first = count > 0 ? value : 0;
  return first + (count > 1 ? Math.trunc(value / 2) : 0);
}

export interface CardStats {
  runPct: number;
  reachPx: number;
  attackCooldown: number;
  halfWidthPx: number;
  shieldCapacity: number;
  dashFrames: number;
  killBoostPct: number;
  electricDash: boolean;
  fallSave: boolean;
  chain: boolean;
  earthquake: boolean;
  bossBarrier: boolean;
}

export function cardStats(loadout: readonly number[]): CardStats {
  const value = (id: CardId, key: keyof CardDefinition["effect"]): number => {
    const index = cardIndex(id);
    return stacked(loadout, index, CARD_DEFS[index]?.effect[key] ?? 0);
  };
  const runPct = Math.min(MAX_RUN_BONUS_PCT, value("lightness", "runPct"));
  return {
    runPct,
    reachPx: 44 + value("far_burst", "reachPx") + value("large_reach", "reachPx"),
    attackCooldown: Math.max(1, 24 - value("fast_strike", "cooldownFrames")),
    halfWidthPx: 10 + value("wide_burst", "halfWidthPx"),
    shieldCapacity: Math.min(MAX_SHIELDS, value("energy_shield", "shields") + value("two_shields", "shields")),
    dashFrames: 10 + Math.min(MAX_DASH_BONUS_FRAMES, value("extended_dash", "dashFrames")),
    killBoostPct: 4 + value("hunter", "killBoostDelta"),
    electricDash: (loadout[cardIndex("electric_dash")] ?? 0) > 0,
    fallSave: (loadout[cardIndex("fall_save")] ?? 0) > 0,
    chain: (loadout[cardIndex("chain")] ?? 0) > 0,
    earthquake: (loadout[cardIndex("earthquake")] ?? 0) > 0,
    bossBarrier: (loadout[cardIndex("boss_barrier")] ?? 0) > 0,
  };
}

/** Standard mulberry32: all state transitions use 32-bit integer operations. */
export function mulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RARITIES: CardRarity[] = ["common", "rare", "epic", "legendary"];
const NORMAL_WEIGHTS = [650, 250, 85, 15];
const BOSS_WEIGHTS = [0, 450, 400, 150];

export function rollOffer(
  seed: number,
  levelIndex: number,
  chestId: number,
  count: number,
  loadout: readonly number[],
  bossChest: boolean | "solatri" = false,
): number[] {
  const random = mulberry32((seed ^ Math.imul(levelIndex + 1, 0x9e3779b1) ^ Math.imul(chestId + 11, 0x85ebca6b)) | 0);
  const picked = new Set<number>();
  const offer: number[] = [];
  if (bossChest === "solatri") {
    // Offer the highest eligible tiers first; never downgrade while a higher card is available.
    for (const rarity of ["legendary", "epic", "rare", "common"] as const) {
      const candidates = CARD_DEFS.flatMap((card, index) =>
        card.rarity === rarity && (loadout[index] ?? 0) < card.maxStacks ? [index] : [],
      );
      while (candidates.length > 0 && offer.length < count) {
        const [index] = candidates.splice(Math.floor(random() * candidates.length), 1);
        if (index !== undefined) offer.push(index);
      }
      if (offer.length === count) break;
    }
    return offer;
  }
  const weights = bossChest ? BOSS_WEIGHTS : NORMAL_WEIGHTS;
  while (offer.length < count) {
    let rarity = 0;
    const roll = Math.floor(random() * 1000);
    let cursor = 0;
    for (let i = 0; i < weights.length; i++) {
      cursor += weights[i]!;
      if (roll < cursor) { rarity = i; break; }
    }
    let candidates: number[] = [];
    while (rarity >= 0) {
      candidates = CARD_DEFS.flatMap((card, index) =>
        !picked.has(index) && card.rarity === RARITIES[rarity] && (loadout[index] ?? 0) < card.maxStacks ? [index] : [],
      );
      if (candidates.length > 0) break;
      rarity--;
    }
    if (candidates.length === 0) break;
    const index = candidates[Math.floor(random() * candidates.length)]!;
    picked.add(index);
    offer.push(index);
  }
  return offer;
}

export function chestPickCount(levelId: string, chestId: number): number {
  return (levelId === "khashmrita" || levelId === "solatri") && chestId === 1 ? 2 : 1;
}

export function cardValueText(index: number, loadout: readonly number[]): string {
  const card = CARD_DEFS[index];
  if (!card) return "";
  if ((loadout[index] ?? 0) >= card.maxStacks) return "وصلت للحد الأقصى";
  const before = cardStats(loadout);
  const after = cardStats(addCard(loadout, index));
  switch (card.id) {
    case "lightness": return `سرعة الجري ${before.runPct}% ← ${after.runPct}%`;
    case "far_burst": case "large_reach": return `مدى الضربة ${before.reachPx}px ← ${after.reachPx}px`;
    case "fast_strike": return `الكولداون ${before.attackCooldown} ← ${after.attackCooldown} فريم`;
    case "wide_burst": return `عرض الضربة ${before.halfWidthPx}px ← ${after.halfWidthPx}px`;
    case "energy_shield": case "two_shields": return `سعة الدروع ${before.shieldCapacity} ← ${after.shieldCapacity}`;
    case "extended_dash": return `مدة الداش ${before.dashFrames} ← ${after.dashFrames} فريم`;
    case "hunter": return `سرعة كل قتل ${before.killBoostPct}% ← ${after.killBoostPct}%`;
    case "electric_dash": return "الداش يقتل الأعداء ويكسر القذائف";
    case "fall_save": return "نجاة واحدة ← آخر أرض آمنة";
    case "chain": return "كل قتل ← كولداون الضربة 0";
    case "earthquake": return "ضربة لأسفل + هبوط ← موجة 64px";
    case "boss_barrier": return "كل ضربة بوس ثانية ← امتصاص";
  }
}
