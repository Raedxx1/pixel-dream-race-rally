import type { Level } from "./level";
import type { InputRecorder } from "./recorder";
import { step, type SimState } from "./sim";

export const BOSS_SEEN_KEY = "xdm-khashmrita-intro-seen-v1";
export const BOSS_SEEN_KEYS = {
  khashmrita: "xdm-khashmrita-intro-seen-v1",
  solatri: "xdm-solatri-intro-seen-v1",
} as const;
export type BossId = "khashmrita" | "solatri";
export type CinematicKind = "intro" | "defeat";
export interface BossCinematic {
  kind: CinematicKind;
  elapsed: number;
  lineIndex: number;
  playerName: string;
  canSkip: boolean;
  bossId?: BossId;
}
export const CINEMATIC_LINE_COUNT = {
  intro: 5,
  defeat: 3,
  khashmrita: { intro: 5, defeat: 3 },
  solatri: { intro: 6, defeat: 4 },
} as const;
export function createCinematic(
  kind: CinematicKind,
  playerName: string,
  seen: boolean,
  bossId: BossId = "khashmrita",
): BossCinematic {
  return { kind, elapsed: 0, lineIndex: 0, playerName, canSkip: kind === "defeat" || seen, bossId };
}
/** Returns true only when the player confirms the last line. Elapsed time is animation-only. */
export function advanceCinematic(scene: BossCinematic): boolean {
  const count = CINEMATIC_LINE_COUNT[scene.bossId ?? "khashmrita"][scene.kind];
  if (scene.lineIndex >= count - 1) return true;
  scene.lineIndex++; return false;
}
/** Untimed scenes never enter the official input log or advance the replay clock. */
export function recordGameplayStep(level: Level, state: SimState, recorder: InputRecorder, input: number, scene: BossCinematic | null): boolean {
  if (scene) return false;
  recorder.push(input); step(level, state, input); return true;
}
/** Completion UI and official submission wait for the untimed boss outro. */
export function canCompleteAfterCinematic(state: SimState, scene: BossCinematic | null, defeatPlayed: boolean): boolean {
  if (!state.finished || state.pendingChest >= 0 || scene) return false;
  const defeated = state.air?.boss.phase === "defeated" || state.boss?.phase === "defeated";
  return !defeated || defeatPlayed;
}
export function cinematicLine(scene: BossCinematic): { speaker: string; text: string } {
  const name = scene.playerName;
  if (scene.bossId === "solatri") {
    const lines = scene.kind === "intro" ? [
      { speaker: "سولاتري", text: "وقّف عندك! هذي سمائي… وأي أحد يعبر منها لازم يمرّ عليّ أول." },
      { speaker: name, text: "سولاتري؟! نظارة شمس والسما غيم؟ وش هالستايل؟" },
      { speaker: "سولاتري", text: "هذي اسمها هيبة يا غالي… وما أحد يشوف وجهي، الغموض جزء من الشغلة." },
      { speaker: name, text: "لثام ونظارة وطيارة؟ ناقصك بس مانشيت: «ملثم يخوّف الغيم»!" },
      { speaker: "سولاتري", text: "كفاية سوالف! عندي صواريخ، وعندي قنابل… وعندي طيارة أضخم من طيارتك!" },
      { speaker: name, text: "أضخم؟ الحين نشوف مين يطير أحسن… ركّب الحزام يا ملثم!" },
    ] : [
      { speaker: "سولاتري", text: "مو معقول! طيارتي… وهي توها مغسولة من أمس!" },
      { speaker: name, text: "ولا يهمك يا ملثم، المرة الجاية جيب معك قطعة غيار." },
      { speaker: "سولاتري", text: "الله يخليك لا تقول لأحد… النظارة انكسرت وأنا بكامل أناقتي!" },
      { speaker: name, text: "سرّك في بير يا سولاتري… بس المرة الجاية خذ لك مظلة أكبر!" },
    ];
    return lines[scene.lineIndex] ?? lines[0] ?? { speaker: "سولاتري", text: "" };
  }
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