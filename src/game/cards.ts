// Pure, replay-safe card rules. All gameplay values are integers.
export type CardRarity = "common" | "rare" | "epic" | "legendary";
export type CardId =
  | "lightness" | "far_burst" | "fast_strike" | "wide_burst"
  | "energy_shield" | "extended_dash" | "large_reach" | "hunter"
  | "electric_dash" | "fall_save" | "two_shields" | "chain"
  | "earthquake" | "boss_barrier"
  | "fleet_step" | "quick_hands" | "burst_fan" | "duelist"
  | "wind_runner" | "long_lance" | "guard_runner" | "bounty_hunter" | "dash_duelist"
  | "storm_hunter" | "rescue_guard" | "combo_master" | "thunder_fist" | "siege_breaker"
  | "storm_king" | "phoenix" | "titan" | "dream_core";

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
  { id: "fleet_step", name: "خطوة رشيقة", rarity: "common", maxStacks: 2, effect: { runPct: 3, cooldownFrames: 1 } },
  { id: "quick_hands", name: "قبضة خاطفة", rarity: "common", maxStacks: 2, effect: { cooldownFrames: 2, reachPx: 2 } },
  { id: "burst_fan", name: "مروحة اللهب", rarity: "common", maxStacks: 2, effect: { halfWidthPx: 2, reachPx: 3 } },
  { id: "duelist", name: "مبارز", rarity: "common", maxStacks: 2, effect: { cooldownFrames: 1, halfWidthPx: 2 } },
  { id: "wind_runner", name: "عدّاء الريح", rarity: "rare", maxStacks: 2, effect: { runPct: 8, dashFrames: 1 } },
  { id: "long_lance", name: "رمح الطاقة", rarity: "rare", maxStacks: 2, effect: { reachPx: 10, halfWidthPx: 2 } },
  { id: "guard_runner", name: "عدّاء مدرّع", rarity: "rare", maxStacks: 2, effect: { shields: 1, runPct: 4 } },
  { id: "bounty_hunter", name: "صيّاد المكافآت", rarity: "rare", maxStacks: 2, effect: { killBoostDelta: 2, reachPx: 4 } },
  { id: "dash_duelist", name: "مبارز الاندفاع", rarity: "rare", maxStacks: 2, effect: { dashFrames: 1, cooldownFrames: 3 } },
  { id: "storm_hunter", name: "صيّاد العاصفة", rarity: "epic", maxStacks: 2, effect: { electricDash: 1, killBoostDelta: 2 } },
  { id: "rescue_guard", name: "حارس النجاة", rarity: "epic", maxStacks: 2, effect: { fallSave: 1, shields: 1 } },
  { id: "combo_master", name: "سيّد الكومبو", rarity: "epic", maxStacks: 2, effect: { chain: 1, reachPx: 8 } },
  { id: "thunder_fist", name: "قبضة الرعد", rarity: "epic", maxStacks: 2, effect: { cooldownFrames: 5, halfWidthPx: 4 } },
  { id: "siege_breaker", name: "كاسر الحصار", rarity: "epic", maxStacks: 2, effect: { reachPx: 16, shields: 1 } },
  { id: "storm_king", name: "ملك العاصفة", rarity: "legendary", maxStacks: 2, effect: { electricDash: 1, runPct: 12, dashFrames: 2 } },
  { id: "phoenix", name: "العنقاء", rarity: "legendary", maxStacks: 2, effect: { fallSave: 1, bossBarrier: 1, shields: 1 } },
  { id: "titan", name: "قبضة العملاق", rarity: "legendary", maxStacks: 2, effect: { earthquake: 1, reachPx: 12, halfWidthPx: 4 } },
  { id: "dream_core", name: "نواة دريم", rarity: "legendary", maxStacks: 2, effect: { chain: 1, runPct: 10, killBoostDelta: 3 } },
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
  const totals: Record<keyof CardDefinition["effect"], number> = {
    runPct: 0, reachPx: 0, cooldownFrames: 0, halfWidthPx: 0, shields: 0,
    dashFrames: 0, killBoostDelta: 0, electricDash: 0, fallSave: 0, chain: 0, earthquake: 0, bossBarrier: 0,
  };
  CARD_DEFS.forEach((card, index) => {
    if ((loadout[index] ?? 0) <= 0) return;
    for (const key of Object.keys(card.effect) as Array<keyof CardDefinition["effect"]>) {
      totals[key] += stacked(loadout, index, card.effect[key]);
    }
  });
  const value = (key: keyof CardDefinition["effect"]) => totals[key];
  return {
    runPct: Math.min(MAX_RUN_BONUS_PCT, value("runPct")),
    reachPx: 44 + value("reachPx"),
    attackCooldown: Math.max(1, 24 - value("cooldownFrames")),
    halfWidthPx: 10 + value("halfWidthPx"),
    shieldCapacity: Math.min(MAX_SHIELDS, value("shields")),
    dashFrames: 10 + Math.min(MAX_DASH_BONUS_FRAMES, value("dashFrames")),
    killBoostPct: 4 + value("killBoostDelta"),
    electricDash: value("electricDash") > 0,
    fallSave: value("fallSave") > 0,
    chain: value("chain") > 0,
    earthquake: value("earthquake") > 0,
    bossBarrier: value("bossBarrier") > 0,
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
/** Server-created run IDs select the seed; clients cannot submit a replacement seed. */
export function cardSeedForRun(runId: string): number {
  let seed = CARD_SEASON_SEED;
  for (const char of runId) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed >>> 0;
}

/** Per draw, before excluding unavailable cards; campaign positions preserve authored difficulty. */
export function lootWeights(levelIndex: number, bossChest: boolean | "solatri" = false): readonly number[] {
  if (bossChest === "solatri") return [0, 200, 500, 300];
  if (bossChest) return [0, 400, 450, 150];
  const difficulty = Math.max(0, Math.min(4, Math.trunc(levelIndex - (levelIndex > 2 ? 1 : 0) - (levelIndex > 5 ? 1 : 0))));
  return [650 - difficulty * 80, 250 + difficulty * 30, 85 + difficulty * 35, 15 + difficulty * 15];
}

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
  const weights = lootWeights(levelIndex, bossChest);
  while (offer.length < count) {
    const pools = RARITIES.map(rarity => CARD_DEFS.flatMap((card, index) =>
      !picked.has(index) && card.rarity === rarity && (loadout[index] ?? 0) < card.maxStacks ? [index] : [],
    ));
    const availableWeights = weights.map((weight, index) => pools[index]?.length ? weight : 0);
    let total = availableWeights.reduce((sum, weight) => sum + weight, 0);
    // If only zero-weight tiers remain (e.g. all boss-tier cards maxed), still offer remaining cards.
    if (total === 0) {
      for (let i = 0; i < pools.length; i++) availableWeights[i] = pools[i]?.length ? 1 : 0;
      total = availableWeights.reduce((sum, weight) => sum + weight, 0);
    }
    if (!total) break;
    let roll = random() * total;
    let rarity = 0;
    for (let i = 0; i < availableWeights.length; i++) {
      roll -= availableWeights[i] ?? 0;
      if (roll < 0) { rarity = i; break; }
    }
    const candidates = pools[rarity] ?? [];
    const index = candidates[Math.floor(random() * candidates.length)];
    if (index === undefined) break;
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
  const parts: string[] = [];
  const percent = (ratio: number) => `${Number((ratio * 100).toFixed(1))}%`;
  const increase = (label: string, old: number, next: number) => {
    if (next > old) parts.push(`${label} +${percent(next / old - 1)}`);
  };
  increase("سرعة الجري", 100 + before.runPct, 100 + after.runPct);
  increase("مدى الضربة", before.reachPx, after.reachPx);
  increase("سرعة تكرار الضربات", after.attackCooldown, before.attackCooldown);
  increase("عرض الضربة", before.halfWidthPx, after.halfWidthPx);
  increase("مدة ومسافة الداش", before.dashFrames, after.dashFrames);
  increase("مكافأة سرعة القتل", before.killBoostPct, after.killBoostPct);
  if (after.shieldCapacity > before.shieldCapacity) parts.push(`دروع إضافية: ${after.shieldCapacity - before.shieldCapacity}`);
  if (after.electricDash && !before.electricDash) parts.push("الداش يقتل الأعداء ويكسر القذائف");
  if (after.fallSave && !before.fallSave) parts.push("نجاة واحدة من السقوط لكل نقطة حفظ");
  if (after.chain && !before.chain) parts.push("كل قتل يلغي انتظار الضربة بالكامل");
  if (after.earthquake && !before.earthquake) parts.push("ضربة لأسفل ثم هبوط تطلق موجة أرضية");
  if (after.bossBarrier && !before.bossBarrier) parts.push("امتصاص 50% من ضربات البوس بالتناوب");
  return parts.join(" · ") || "القدرة مفعّلة أو وصلت لسقف الزيادة";
}
