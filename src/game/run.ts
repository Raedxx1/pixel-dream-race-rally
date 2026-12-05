import { IN_MASK } from "./input";
import { CAMPAIGN_LEVELS, type Level } from "./level";
import { decodeRLE } from "./recorder";
import { createSim, hashState, step } from "./sim";

export const MAX_LEVEL_FRAMES = 36_000; // ten minutes per world
export const MAX_RLE_VALUES = 200_000;
export const GAME_VERSION = "8";

export function assertCurrentGameVersion(version: string) {
  if (version !== GAME_VERSION) throw new Error("تغيّرت قواعد اللعبة؛ حدّث الصفحة وابدأ جولة جديدة");
}

export interface SegmentPayload {
  levelId: string;
  inputRle: number[];
  finalHash: string;
}

export interface VerifiedSegment extends SegmentPayload {
  levelIndex: number;
  finishFrame: number;
  deaths: number;
}

export interface VerifiedRun {
  totalFrames: number;
  deaths: number;
  segments: VerifiedSegment[];
}

export function decodeCheckedRle(rle: number[]): number[] {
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
    if (length > MAX_LEVEL_FRAMES) throw new Error("مدة المرحلة تجاوزت الحد المسموح");
  }
  return decodeRLE(rle);
}

export function verifySegment(
  level: Level,
  payload: SegmentPayload,
  levelIndex: number,
): VerifiedSegment {
  if (payload.levelId !== level.id) throw new Error("ترتيب مراحل السبيد رن غير صحيح");
  const frames = decodeCheckedRle(payload.inputRle);
  const finalState = createSim(level);
  for (const input of frames) step(level, finalState, input);
  if (
    !finalState.finished ||
    finalState.finishFrame !== frames.length ||
    finalState.frame !== frames.length
  ) {
    throw new Error("المرحلة لم تُنهَ في نهاية السجل");
  }
  const actualHash = hashState(finalState);
  if (actualHash !== payload.finalHash) throw new Error("الإعادة لا تطابق نتيجة المرحلة");
  return {
    ...payload,
    inputRle: [...payload.inputRle],
    levelIndex,
    finishFrame: finalState.finishFrame,
    deaths: finalState.deaths,
  };
}

/** Replays every official world and derives the result entirely from the inputs. */
export function verifySpeedrun(payloads: SegmentPayload[]): VerifiedRun {
  if (payloads.length !== CAMPAIGN_LEVELS.length) throw new Error("السبيد رن يجب أن يحتوي المراحل الخمس ومواجهة أبوخشم");
  const segments = payloads.map((payload, index) => {
    const level = CAMPAIGN_LEVELS[index];
    if (!level) throw new Error("المرحلة غير موجودة");
    return verifySegment(level, payload, index);
  });
  return {
    segments,
    totalFrames: segments.reduce((sum, segment) => sum + segment.finishFrame, 0),
    deaths: segments.reduce((sum, segment) => sum + segment.deaths, 0),
  };
}
