import type { Level } from "./level";
import type { InputRecorder } from "./recorder";
import { step, type SimState } from "./sim";

export const BOSS_SEEN_KEY = "xdm-khashmrita-intro-seen-v1";
export const BOSS_SEEN_KEYS = {
  khashmrita: "xdm-khashmrita-intro-seen-v1",
  solatri: "xdm-solatri-intro-seen-v1",
  xdream_dark: "xdm-xdream-dark-intro-seen-v1",
} as const;
export type BossId = "khashmrita" | "solatri" | "xdream_dark";
/** "fall1" is the finale's P1→P2 transition: three lines, then the floor-break fall (a timed visual, still untimed for the replay). */
/** "fall2" is the P2→P3 reveal: four lines (the name card slams in on the third), then the fall into the Abyss. */
export type CinematicKind = "intro" | "defeat" | "fall1" | "fall2" | "ending_good" | "ending_bad";
export const FALL_SCENE_MS = 3400;
export interface BossCinematic {
  kind: CinematicKind;
  elapsed: number;
  lineIndex: number;
  playerName: string;
  canSkip: boolean;
  bossId?: BossId;
  /** `elapsed` when the current line began; animation-only. */
  lineStart?: number;
}
export const CINEMATIC_LINE_COUNT = {
  intro: 5,
  defeat: 3,
  khashmrita: { intro: 5, defeat: 3 },
  // The last line of Solatri's defeat is the teaser for the final boss.
  solatri: { intro: 6, defeat: 5 },
  // "defeat" is the kneeling scene (6.3): two lines, then the choice slot. Each ending is three lines and its cards.
  xdream_dark: { intro: 3, defeat: 3, fall1: 4, fall2: 5, ending_good: 4, ending_bad: 5 },
} as const;
/** Lines in a scene; only the final boss has the "fall1" transition. */
export function cinematicLineCount(bossId: BossId, kind: CinematicKind): number {
  const table: Partial<Record<CinematicKind, number>> = CINEMATIC_LINE_COUNT[bossId];
  return table[kind] ?? 1;
}
export function createCinematic(
  kind: CinematicKind,
  playerName: string,
  seen: boolean,
  bossId: BossId = "khashmrita",
): BossCinematic {
  return { kind, elapsed: 0, lineIndex: 0, playerName, canSkip: kind !== "intro" || seen, bossId, lineStart: 0 };
}
/** Returns true only when the player confirms the last line. Elapsed time is animation-only. */
export function advanceCinematic(scene: BossCinematic): boolean {
  const count = cinematicLineCount(scene.bossId ?? "khashmrita", scene.kind);
  if (scene.lineIndex >= count - 1) return true;
  scene.lineIndex++; scene.lineStart = scene.elapsed; return false;
}
/** True while the wordless fall plays (the last slot of "fall1"). */
export function cinematicFalling(scene: BossCinematic): boolean {
  return (scene.kind === "fall1" && scene.lineIndex >= 3) || (scene.kind === "fall2" && scene.lineIndex >= 4);
}
/** The reveal: from the third line of "fall2" on he is no longer veiled. */
export function cinematicRevealed(scene: BossCinematic): boolean {
  return scene.kind === "fall2" ? scene.lineIndex >= 2 : scene.kind === "defeat" || scene.kind === "ending_good" || scene.kind === "ending_bad";
}
/** The final boss's defeat scene ends on a choice: it waits for one of two buttons, never for a confirm press. */
export function cinematicChoice(scene: BossCinematic): boolean {
  return scene.bossId === "xdream_dark" && scene.kind === "defeat" && scene.lineIndex >= 2;
}
/** Jumps a skipped defeat scene to its choice, so an ending is always chosen. Returns false when there is none. */
export function skipToChoice(scene: BossCinematic): boolean {
  if (scene.bossId !== "xdream_dark" || scene.kind !== "defeat") return false;
  if (scene.lineIndex < 2) { scene.lineIndex = 2; scene.lineStart = scene.elapsed; }
  return true;
}
export function endingScene(ending: "good" | "bad", playerName: string): BossCinematic {
  return createCinematic(ending === "good" ? "ending_good" : "ending_bad", playerName, true, "xdream_dark");
}
/** Title card shown on the wordless last slots of an ending, or null while a line is spoken. */
export function cinematicCard(scene: BossCinematic): { title: string; note: string } | null {
  if (scene.kind === "ending_good" && scene.lineIndex >= 3) return { title: "طلع الفجر", note: "انفتحت شخصية: اكس دريم الذهبي" };
  if (scene.kind === "ending_bad" && scene.lineIndex === 3) return { title: "حكم الظل", note: "انفتحت شخصية: اكس دريم الأسود" };
  if (scene.kind === "ending_bad" && scene.lineIndex >= 4) return { title: "", note: "…هل انتهت القصة؟" };
  return null;
}
/** The fall ends on its own; a confirm press may end it early. Wall-clock only, never the replay clock. */
export function cinematicAutoDone(scene: BossCinematic): boolean {
  return cinematicFalling(scene) && scene.elapsed - (scene.lineStart ?? 0) >= FALL_SCENE_MS;
}
/** Untimed scenes never enter the official input log or advance the replay clock. */
export function recordGameplayStep(level: Level, state: SimState, recorder: InputRecorder, input: number, scene: BossCinematic | null): boolean {
  if (scene) return false;
  recorder.push(input); step(level, state, input); return true;
}
/** Completion UI and official submission wait for the untimed boss outro. */
export function canCompleteAfterCinematic(state: SimState, scene: BossCinematic | null, defeatPlayed: boolean): boolean {
  if (!state.finished || state.pendingChest >= 0 || scene) return false;
  const defeated = state.air?.boss.phase === "defeated" || state.boss?.phase === "defeated" || !!state.dark?.cleared;
  return !defeated || defeatPlayed;
}
export function cinematicLine(scene: BossCinematic): { speaker: string; text: string } {
  const name = scene.playerName;
  if (scene.bossId === "xdream_dark") {
    const lines = scene.kind === "intro" ? [
      { speaker: "مجهول", text: "وصلت أخيراً… كنت أنتظرك من زمان." },
      { speaker: name, text: "مين انت؟ وليش مغطّي وجهك؟" },
      { speaker: "مجهول", text: "الأسئلة تجي بعدين… الحين خلّني أشوف وش تسوّي." },
    ] : scene.kind === "fall1" ? [
      { speaker: "مجهول", text: "مو سيّئ… بس هذا لسا الإحماء." },
      { speaker: name, text: "إحماء؟ كل هالقصر انكسر عليك!" },
      { speaker: "مجهول", text: "قصر؟ ههه… انزل معي، أبي أوريك وين صرت." },
      { speaker: "", text: "" },
    ] : scene.kind === "fall2" ? [
      { speaker: name, text: "هالصوت… أنا أعرفه!" },
      { speaker: "مجهول", text: "طبعاً تعرفه… لأني أنت. النسخة اللي دفنتها من خوفك." },
      { speaker: "اكس دريم الأسود", text: "اكس دريم الأسود… هذا اسمي الحين." },
      { speaker: "اكس دريم الأسود", text: "وما راح تطلع من هنا بنفس الوجه!" },
      { speaker: "", text: "" },
    ] : scene.kind === "ending_good" ? [
      { speaker: name, text: "لا… أنا ما أبي أحكم أحد. أبي أرجّع كل واحد لمكانه." },
      { speaker: "اكس دريم الأسود", text: "حتى بعد كل اللي سويته؟… طيب. خذ النور اللي بقى مني." },
      { speaker: name, text: "ما راح أنساك. بس المرة الجاية كون صديق." },
      { speaker: "", text: "" },
    ] : scene.kind === "ending_bad" ? [
      { speaker: name, text: "…يمكن عندك حق. الخوف هو اللي كان يحدّني." },
      { speaker: "اكس دريم الأسود", text: "تعال… وانسَ كل شي خلفك." },
      { speaker: name, text: "من اليوم… الظل هو اللي يحكم." },
      { speaker: "", text: "" },
      { speaker: "", text: "" },
    ] : [
      { speaker: "اكس دريم الأسود", text: "كفاية… خلاص… خسرت." },
      { speaker: "اكس دريم الأسود", text: "بس قبل لا أختفي… ليش ما تصير شرير معي؟ ندمج ونحكم كل شي سوا." },
      { speaker: "", text: "" },
    ];
    return lines[scene.lineIndex] ?? lines[0] ?? { speaker: "مجهول", text: "" };
  }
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
      { speaker: "؟؟؟", text: "…وفي آخر السما، والدنيا تظلم، ظل أسود واقف يراقب كل شي بصمت." },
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