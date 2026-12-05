import type { Level } from "./level";
import type { InputRecorder } from "./recorder";
import { step, type SimState } from "./sim";

export const BOSS_SEEN_KEY = "xdm-khashmrita-intro-seen-v1";
export type CinematicKind = "intro" | "defeat";
export interface BossCinematic { kind: CinematicKind; elapsed: number; lineIndex: number; playerName: string; canSkip: boolean }
export const CINEMATIC_LINE_COUNT = { intro: 5, defeat: 3 } as const;
export function createCinematic(kind: CinematicKind, playerName: string, seen: boolean): BossCinematic {
  return { kind, elapsed: 0, lineIndex: 0, playerName, canSkip: kind === "defeat" || seen };
}
/** Returns true only when the player confirms the last line. Elapsed time is animation-only. */
export function advanceCinematic(scene: BossCinematic): boolean {
  if (scene.lineIndex >= CINEMATIC_LINE_COUNT[scene.kind] - 1) return true;
  scene.lineIndex++; return false;
}
/** Untimed scenes never enter the official input log or advance the replay clock. */
export function recordGameplayStep(level: Level, state: SimState, recorder: InputRecorder, input: number, scene: BossCinematic | null): boolean {
  if (scene) return false;
  recorder.push(input); step(level, state, input); return true;
}
export function cinematicLine(scene: BossCinematic): { speaker: string; text: string } {
  const name = scene.playerName;
  const lines = scene.kind === "intro" ? [
    { speaker: "خشمريتا", text: `هلا والله بـ${name}… توك تذكر إن لك خشمريتا؟` },
    { speaker: name, text: "يا شيخ وش ذا؟! خشم ولا مظلة؟ ظلّلت عليّ من الباب!" },
    { speaker: "خشمريتا", text: "عشر سنين وأنتم تتمسخرون: «خشمه يوصل قبله بربع ساعة»… اليوم يوم الحساب!" },
    { speaker: name, text: "والله ما قلتها… أنا قلت «يوصل قبله بعشر دقايق» بس." },
    { speaker: "خشمريتا", text: "خلاص! جهّز روحك… العطسة ذي محفوظة لك من رمضان!" },
  ] : [
    { speaker: "خشمريتا", text: "لا لا لا… مو عدل! أنا اليوم مزكوم، ما كنت بكامل قوتي!" },
    { speaker: name, text: "ولا يهمك، المرة الجاية جيب معك مناديل… كرتون كامل." },
    { speaker: "خشمريتا", text: "طيب… بس لا تصوّرني. وهالدموع ترى حساسية، مو بكا!" },
  ];
  return lines[scene.lineIndex] ?? lines[0] ?? { speaker: "خشمريتا", text: "" };
}