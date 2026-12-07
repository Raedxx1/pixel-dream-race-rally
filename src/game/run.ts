import { CARD_SEASON_SEED, emptyLoadout, normalizeLoadout, type Loadout } from "./cards";
import { IN_MASK } from "./input";
import { CAMPAIGN_LEVELS, type Level } from "./level";
import { decodeRLE } from "./recorder";
import { chooseChest, completeTransition, createSim, hashState, step, type SimState } from "./sim";

export const MAX_LEVEL_FRAMES = 36_000; // ten minutes per world
/** The three-phase final boss gets twenty minutes: retries restart a phase, not the fight. */
export const MAX_FINALE_FRAMES = 72_000;
export const MAX_RLE_VALUES = 200_000;
export const GAME_VERSION = "19";

export function assertCurrentGameVersion(version: string) {
  if (version !== GAME_VERSION) throw new Error("تغيّرت قواعد اللعبة؛ حدّث الصفحة وابدأ جولة جديدة");
}

export interface SegmentPayload {
  levelId: string;
  inputRle: number[];
  finalHash: string;
  /** One offered-index array per chest opened inside the level, in appearance order. */
  picks: number[][];
  /** Offered indices selected in the end/boss chest after the final recorded frame. */
  exitPick: number[];
}

export interface VerifiedSegment extends SegmentPayload {
  levelIndex: number;
  finishFrame: number;
  deaths: number;
  loadout: Loadout;
}

export interface VerifiedRun {
  totalFrames: number;
  deaths: number;
  segments: VerifiedSegment[];
}

export function decodeCheckedRle(rle: number[], maxFrames = MAX_LEVEL_FRAMES): number[] {
  if (
    !Array.isArray(rle) ||
    rle.length === 0 ||
    rle.length % 2 !== 0 ||
    rle.length > MAX_RLE_VALUES
  ) {
    throw new Error("سجل الإدخال غير صالح");
  }
  let length = 0;
  for (let i = 0; i < rle.length; i += 2) {
    const value = rle[i];
    const count = rle[i + 1];
    if (!Number.isInteger(value) || value === undefined || value < 0 || value > IN_MASK) {
      throw new Error("سجل الإدخال غير صالح");
    }
    if (!Number.isInteger(count) || count === undefined || count <= 0) {
      throw new Error("سجل الإدخال غير صالح");
    }
    length += count;
    if (length > maxFrames) throw new Error("مدة المرحلة تجاوزت الحد المسموح");
  }
  return decodeRLE(rle);
}

function applyPickGroup(s: SimState, choices: number[] | undefined) {
  if (!Array.isArray(choices) || choices.length === 0 || s.pendingChest < 0) {
    throw new Error("اختيار الصندوق ناقص أو زائد");
  }
  for (const index of choices) chooseChest(s, index);
  if (s.pendingChest >= 0) throw new Error("اختيار الصندوق ناقص");
}

export function verifySegment(
  level: Level,
  payload: SegmentPayload,
  levelIndex: number,
  initialLoadout: readonly number[] = emptyLoadout(),
  lootSeed = CARD_SEASON_SEED,
): VerifiedSegment {
  if (payload.levelId !== level.id) throw new Error("ترتيب مراحل السبيد رن غير صحيح");
  if (!Array.isArray(payload.picks) || !Array.isArray(payload.exitPick)) throw new Error("اختيارات البطاقات غير صالحة");
  const frames = decodeCheckedRle(payload.inputRle, level.finale ? MAX_FINALE_FRAMES : MAX_LEVEL_FRAMES);
  const finalState = createSim(level, initialLoadout, lootSeed);
  let pickCursor = 0;
  for (const input of frames) {
    if (finalState.pendingChest >= 0) {
      if (finalState.finished) throw new Error("صندوق النهاية يجب أن يكون بعد نهاية السجل");
      applyPickGroup(finalState, payload.picks[pickCursor++]);
    }
    // Finale transitions take no input and no picks.
    if (finalState.pendingTransition >= 0) completeTransition(level, finalState);
    step(level, finalState, input);
  }
  if (finalState.pendingChest >= 0 && !finalState.finished) {
    applyPickGroup(finalState, payload.picks[pickCursor++]);
  }
  if (
    !finalState.finished ||
    finalState.finishFrame !== frames.length ||
    finalState.frame !== frames.length
  ) {
    throw new Error("المرحلة لم تُنهَ في نهاية السجل");
  }
  if (finalState.pendingChest >= 0) applyPickGroup(finalState, payload.exitPick);
  else if (payload.exitPick.length !== 0) throw new Error("اختيار صندوق النهاية زائد");
  if (pickCursor !== payload.picks.length) throw new Error("اختيار صندوق داخل المرحلة زائد");
  const actualHash = hashState(finalState);
  if (actualHash !== payload.finalHash) throw new Error("الإعادة لا تطابق نتيجة المرحلة");
  return {
    ...payload,
    inputRle: [...payload.inputRle],
    picks: payload.picks.map(choices => [...choices]),
    exitPick: [...payload.exitPick],
    levelIndex,
    finishFrame: finalState.finishFrame,
    deaths: finalState.deaths,
    loadout: [...finalState.loadout],
  };
}

/** Replays every official entry and carries only verified card picks into the next one. */
export function verifySpeedrun(payloads: SegmentPayload[], lootSeed = CARD_SEASON_SEED): VerifiedRun {
  if (payloads.length !== CAMPAIGN_LEVELS.length) throw new Error("السبيد رن يجب أن يحتوي المراحل الخمس والمواجهات الثلاث: أبوخشم وسولاتري واكس دريم الأسود");
  const segments: VerifiedSegment[] = [];
  let loadout = normalizeLoadout();
  for (let index = 0; index < payloads.length; index++) {
    const payload = payloads[index];
    const level = CAMPAIGN_LEVELS[index];
    if (!payload || !level) throw new Error("المرحلة غير موجودة");
    const segment = verifySegment(level, payload, index, loadout, lootSeed);
    segments.push(segment);
    loadout = segment.loadout;
  }
  return {
    segments,
    totalFrames: segments.reduce((sum, segment) => sum + segment.finishFrame, 0),
    deaths: segments.reduce((sum, segment) => sum + segment.deaths, 0),
  };
}
