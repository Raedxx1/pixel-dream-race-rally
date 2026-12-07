// Browser-only chiptune audio (WebAudio synth). Cosmetic: never read by the sim.
import type { ThemeId } from "./level";

export interface AudioSettings {
  music: number; // 0..1
  sfx: number; // 0..1
}
const KEY = "xdm-audio";
export const DEFAULT_AUDIO: AudioSettings = { music: 0.6, sfx: 0.8 };

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<AudioSettings>;
      return { music: clamp(v.music ?? DEFAULT_AUDIO.music), sfx: clamp(v.sfx ?? DEFAULT_AUDIO.sfx) };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_AUDIO };
}
function clamp(n: number) {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
}

// Per-world tracks: tempo, wave, bass line and melody (semitones from root, -99 = rest).
interface Track {
  bpm: number;
  root: number; // midi
  lead: OscillatorType;
  bass: number[];
  mel: number[];
}
const R = -99;
const TRACKS: Record<ThemeId | "menu", Track> = {
  menu: { bpm: 100, root: 57, lead: "triangle", bass: [0, 0, 7, 7, 5, 5, 3, 3], mel: [12, R, 15, R, 19, 17, 15, R, 12, R, 10, 12, 15, R, R, R] },
  desert: { bpm: 128, root: 50, lead: "square", bass: [0, 0, 1, 1, 0, 0, -2, -2], mel: [12, 13, 16, R, 17, 16, 13, 12, 13, R, 12, 10, 12, R, 7, R] },
  arcade: { bpm: 150, root: 52, lead: "square", bass: [0, 12, 0, 12, 5, 17, 7, 19], mel: [12, 16, 19, 24, 19, 16, 12, R, 14, 17, 21, 26, 21, 17, 14, R] },
  forest: { bpm: 112, root: 55, lead: "triangle", bass: [0, 0, -5, -5, -3, -3, -7, -7], mel: [7, R, 9, 12, R, 9, 7, 4, 5, R, 7, 9, 7, R, 4, R] },
  factory: { bpm: 140, root: 45, lead: "sawtooth", bass: [0, 0, 0, 3, 0, 0, 6, 5], mel: [12, R, 12, 15, R, 12, 18, 17, 12, R, 12, 15, R, 10, 12, R] },
  sky: { bpm: 120, root: 60, lead: "triangle", bass: [0, 0, 4, 4, 9, 9, 5, 7], mel: [12, 16, 19, 16, 21, 19, 16, 12, 14, 17, 21, 24, 23, 19, 16, R] },
};

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export type BossTrackId = "solatri_intro" | "solatri_p1" | "solatri_p2" | "solatri_p3" | "solatri_outro" | "dark_intro" | "dark_p1" | "dark_p2" | "dark_p3" | "dark_reveal" | "dark_black_sun" | "dark_good" | "dark_bad";
export type MusicId = ThemeId | "menu" | BossTrackId;

export interface BossTrack {
  id: BossTrackId;
  bpm: number;
  root: number; // midi
  lengthSteps: number; // multiple of 16
  leadWave: OscillatorType;
  lead: readonly (readonly [number, number, number])[]; // [step, semitone, lenSteps]
  bassRoots: readonly number[]; // per bar (4 bars)
  arp?: readonly number[]; // semitones on 16th notes
  doubleHats?: boolean;
  octaveLead?: boolean;
  /** "heartbeat": a soft double kick on beats 1 and 3, no snare or hats (final boss). */
  drums?: "full" | "heartbeat" | "none";
  /** Low sustained drone on the bar root. */
  drone?: boolean;
}

/** Final boss hook: a descending music-box lullaby in D minor (root D = midi 50). */
const DARK_HOOK: readonly (readonly [number, number, number])[] = [
  [0, 19, 4], [4, 15, 4], [8, 17, 4], [12, 14, 4],
  [16, 15, 4], [20, 12, 4], [24, 14, 6], [30, 7, 2],
  [32, 19, 4], [36, 15, 4], [40, 17, 4], [44, 20, 4],
  [48, 19, 4], [52, 17, 4], [56, 15, 4], [60, 14, 2], [62, 12, 2],
];

const SOLATRI_HOOK_MINOR: readonly (readonly [number, number, number])[] = [
  // Bar 1
  [0, 12, 2], [2, 12, 2], [4, 15, 4], [8, 14, 2], [10, 12, 2], [12, 10, 4],
  // Bar 2
  [16, 7, 2], [18, 10, 2], [20, 12, 2], [22, 15, 2], [24, 19, 4], [28, 17, 2], [30, 15, 2],
  // Bar 3
  [32, 12, 2], [34, 12, 2], [36, 15, 4], [40, 17, 2], [42, 15, 2], [44, 14, 4],
  // Bar 4
  [48, 12, 2], [50, 14, 2], [52, 15, 2], [54, 17, 2], [56, 19, 4], [60, 17, 2], [62, 19, 2],
];

const SOLATRI_HOOK_MAJOR: readonly (readonly [number, number, number])[] = SOLATRI_HOOK_MINOR.map(
  ([st, semi, len]) => [st, semi === 15 ? 16 : semi === 10 ? 11 : semi, len] as const,
);

export const BOSS_TRACKS: Record<BossTrackId, BossTrack> = {
  solatri_intro: {
    id: "solatri_intro", bpm: 88, root: 57, lengthSteps: 64, leadWave: "triangle",
    lead: [[0, 12, 4], [8, 15, 4], [16, 14, 4], [24, 12, 4], [32, 12, 4], [40, 15, 4], [48, 19, 6], [56, 17, 6]],
    bassRoots: [0, -4, -2, -5],
  },
  solatri_p1: {
    id: "solatri_p1", bpm: 156, root: 57, lengthSteps: 64, leadWave: "square",
    lead: SOLATRI_HOOK_MINOR,
    bassRoots: [0, -4, -2, 0],
  },
  solatri_p2: {
    id: "solatri_p2", bpm: 164, root: 59, lengthSteps: 64, leadWave: "square",
    lead: SOLATRI_HOOK_MINOR,
    bassRoots: [0, -4, -2, -5],
    arp: [0, 3, 7, 12],
    doubleHats: true,
  },
  solatri_p3: {
    id: "solatri_p3", bpm: 172, root: 61, lengthSteps: 64, leadWave: "square",
    lead: SOLATRI_HOOK_MINOR,
    bassRoots: [0, -4, -2, -5],
    arp: [0, 3, 7, 12, 15, 12, 7, 3],
    doubleHats: true,
    octaveLead: true,
  },
  dark_intro: {
    id: "dark_intro", bpm: 70, root: 50, lengthSteps: 64, leadWave: "sine",
    lead: [[0, 19, 4], [4, 15, 4], [8, 17, 6], [32, 19, 4], [36, 15, 4], [40, 17, 4], [44, 20, 8]],
    bassRoots: [0, -4, -7, -5], drums: "heartbeat", drone: true,
  },
  dark_p1: {
    id: "dark_p1", bpm: 92, root: 50, lengthSteps: 64, leadWave: "sine",
    lead: DARK_HOOK, bassRoots: [0, -4, -7, -5], drums: "heartbeat", drone: true,
  },
  // Dungeon: chains-and-metal drive, pulsing bass, a 16th arp and the hook on a square lead.
  dark_p2: {
    id: "dark_p2", bpm: 124, root: 50, lengthSteps: 64, leadWave: "square",
    lead: DARK_HOOK, bassRoots: [0, -4, -7, -5], arp: [0, 3, 7, 12, 7, 3, 0, -5], doubleHats: true, drums: "full",
  },
  // Abyss: full intensity, the hook in octaves over a fast arp and a descending bass run.
  dark_p3: {
    id: "dark_p3", bpm: 168, root: 50, lengthSteps: 64, leadWave: "square",
    lead: DARK_HOOK, bassRoots: [0, -2, -4, -5], arp: [0, 3, 7, 12, 15, 12, 7, 3], doubleHats: true, octaveLead: true, drums: "full",
  },
  // Reveal sting: a low saw hit and the hook's first notes, held over a drone.
  dark_reveal: {
    id: "dark_reveal", bpm: 80, root: 38, lengthSteps: 64, leadWave: "sawtooth",
    lead: [[0, 12, 8], [8, 7, 8], [16, 19, 4], [20, 15, 4], [24, 17, 8], [32, 12, 16], [48, 11, 16]],
    bassRoots: [0, 0, -1, -1], drums: "heartbeat", drone: true,
  },
  // Black Sun: a rising tension loop with a low pulse.
  dark_black_sun: {
    id: "dark_black_sun", bpm: 140, root: 45, lengthSteps: 64, leadWave: "sawtooth",
    lead: [[0, 12, 2], [4, 13, 2], [8, 14, 2], [12, 15, 2], [16, 16, 2], [20, 17, 2], [24, 18, 2], [28, 19, 2], [32, 20, 2], [36, 21, 2], [40, 22, 2], [44, 23, 2], [48, 24, 4], [56, 24, 8]],
    bassRoots: [0, 0, 0, 0], arp: [0, 1, 0, 1], drums: "heartbeat", drone: true,
  },
  // Good ending: the lullaby in D major, warm and unhurried.
  dark_good: {
    id: "dark_good", bpm: 100, root: 50, lengthSteps: 64, leadWave: "triangle",
    lead: DARK_HOOK.map(([step, semi, len]) => [step, semi === 15 ? 16 : semi === 20 ? 21 : semi === 12 ? 12 : semi, len] as [number, number, number]),
    bassRoots: [0, -5, -3, 0], arp: [0, 4, 7, 12],
  },
  // Bad ending: the lullaby slowed, an octave down and detuned by a semitone under a drone.
  dark_bad: {
    id: "dark_bad", bpm: 60, root: 37, lengthSteps: 64, leadWave: "sawtooth",
    lead: DARK_HOOK, bassRoots: [0, -1, -4, -5], drums: "heartbeat", drone: true,
  },
  solatri_outro: {
    id: "solatri_outro", bpm: 120, root: 57, lengthSteps: 64, leadWave: "triangle",
    lead: SOLATRI_HOOK_MAJOR,
    bassRoots: [0, -4, -2, 0],
  },
};

class GameAudio {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO };
  private track: Track | null = null;
  private bossTrack: BossTrack | null = null;
  private pendingBossTrack: BossTrack | null = null;
  private ducked = false;
  private noiseCache = new Map<number, AudioBuffer>();
  private stepIdx = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Must be called from a user gesture at least once (browser autoplay rules). */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.apply();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setSettings(s: AudioSettings) {
    this.settings = s;
    this.apply();
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }

  private apply() {
    if (this.musicGain) this.musicGain.gain.value = this.settings.music * 0.18 * (this.ducked ? 0.7 : 1);
    if (this.sfxGain) this.sfxGain.gain.value = this.settings.sfx * 0.35;
  }

  setDuck(ducked: boolean) {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.apply();
  }

  playMusic(id: MusicId) {
    if (id in BOSS_TRACKS) {
      const bt = BOSS_TRACKS[id as BossTrackId];
      if (this.bossTrack === bt && !this.pendingBossTrack) return;
      // Bar-aligned switch between combat phases (p1 <-> p2 <-> p3)
      if (this.bossTrack && (((id === "solatri_p2" || id === "solatri_p3") && this.bossTrack.id.startsWith("solatri_p")) || (id === "dark_p2" && this.bossTrack.id === "dark_p1") || ((id === "dark_p3" || id === "dark_black_sun") && (this.bossTrack.id === "dark_p3" || this.bossTrack.id === "dark_black_sun")))) {
        this.pendingBossTrack = bt;
        return;
      }
      this.track = null;
      this.bossTrack = bt;
      this.pendingBossTrack = null;
      this.stepIdx = 0;
      if (!this.ctx) return;
      this.nextTime = this.ctx.currentTime + 0.05;
      if (!this.timer) this.timer = setInterval(() => this.schedule(), 50);
      return;
    }
    const t = TRACKS[id as ThemeId | "menu"];
    if (this.track === t && !this.bossTrack) return;
    this.bossTrack = null;
    this.pendingBossTrack = null;
    this.track = t;
    this.stepIdx = 0;
    if (!this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.05;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 50);
  }

  stopMusic() {
    this.track = null;
    this.bossTrack = null;
    this.pendingBossTrack = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    if (this.bossTrack) {
      this.scheduleBoss(ctx, this.musicGain);
      return;
    }
    const t = this.track;
    if (!t) return;
    const stepDur = 60 / t.bpm / 2; // eighth notes
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.02;
    while (this.nextTime < ctx.currentTime + 0.2) {
      const i = this.stepIdx;
      const m = t.mel[i % t.mel.length] ?? R;
      if (m !== R) this.note(this.musicGain, t.lead, hz(t.root + m), this.nextTime, stepDur * 0.9, 0.5);
      if (i % 2 === 0) {
        const b = t.bass[(i >> 1) % t.bass.length] ?? 0;
        this.note(this.musicGain, "triangle", hz(t.root - 12 + b), this.nextTime, stepDur * 1.8, 0.9);
      }
      if (i % 4 === 0) this.noise(this.musicGain, this.nextTime, 0.06, 0.35, 120); // kick-ish
      if (i % 4 === 2) this.noise(this.musicGain, this.nextTime, 0.04, 0.2, 4000); // hat
      this.nextTime += stepDur;
      this.stepIdx++;
    }
  }

  private scheduleBoss(ctx: AudioContext, out: GainNode) {
    if (!this.bossTrack) return;
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.02;
    while (this.nextTime < ctx.currentTime + 0.2 && this.bossTrack) {
      if (this.pendingBossTrack && this.stepIdx % 16 === 0) {
        this.bossTrack = this.pendingBossTrack;
        this.pendingBossTrack = null;
        this.stepIdx = 0;
      }
      const bt = this.bossTrack;
      const stepDur = 60 / bt.bpm / 4; // 16th-note grid
      const s = this.stepIdx % bt.lengthSteps;
      const bar = Math.floor(s / 16);
      const inBar = s % 16;
      // Lead events
      for (const [evStep, semi, len] of bt.lead) {
        if (evStep === s) {
          const f = hz(bt.root + semi);
          this.note(out, bt.leadWave, f, this.nextTime, stepDur * len * 0.9, 0.42);
          if (bt.octaveLead) this.note(out, "triangle", f * 2, this.nextTime, stepDur * len * 0.8, 0.2);
        }
      }
      // Driving 8th bass with octave jump on off-beats
      if (inBar % 2 === 0) {
        const rootOff = bt.bassRoots[bar % bt.bassRoots.length] ?? 0;
        const oct = inBar % 4 === 2 ? 0 : -12;
        this.note(out, "triangle", hz(bt.root + rootOff + oct), this.nextTime, stepDur * 1.7, 0.72);
      }
      // 16th arp in p2/p3
      if (bt.arp && bt.arp.length > 0) {
        const aSemi = bt.arp[s % bt.arp.length] ?? 0;
        this.note(out, "square", hz(bt.root + aSemi + 12), this.nextTime, stepDur * 0.65, 0.16);
      }
      if (bt.drone && inBar === 0) {
        const rootOff = bt.bassRoots[bar % bt.bassRoots.length] ?? 0;
        this.note(out, "sawtooth", hz(bt.root + rootOff - 12), this.nextTime, stepDur * 15, 0.12);
      }
      if (bt.drums === "heartbeat") {
        if (inBar === 0 || inBar === 8) this.noise(out, this.nextTime, 0.07, 0.5, 90);
        if (inBar === 2 || inBar === 10) this.noise(out, this.nextTime, 0.05, 0.3, 90);
      } else if (bt.id !== "solatri_intro" && bt.drums !== "none") {
        if (inBar === 0 || inBar === 6 || inBar === 10) this.noise(out, this.nextTime, 0.06, 0.45, 110);
        if (inBar === 4 || inBar === 12) this.noise(out, this.nextTime, 0.07, 0.35, 1400);
        if (bt.doubleHats || inBar % 2 === 0) this.noise(out, this.nextTime, 0.03, 0.14, 4800);
        if (inBar === 14) this.noise(out, this.nextTime, 0.08, 0.18, 3600);
      }
      this.nextTime += stepDur;
      this.stepIdx++;
    }
  }

  private note(out: AudioNode, type: OscillatorType, f: number, at: number, dur: number, vol: number, slideTo?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  private noise(out: AudioNode, at: number, dur: number, vol: number, freq: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const bucket = Math.max(256, Math.min(24000, Math.round(len / 256) * 256));
    let buf = this.noiseCache.get(bucket);
    if (!buf) {
      buf = ctx.createBuffer(1, bucket, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bucket; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bucket);
      this.noiseCache.set(bucket, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = freq < 1000 ? "lowpass" : "highpass";
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(out);
    src.start(at);
  }

  sfx(kind: "jump" | "dash" | "boom" | "die" | "spring" | "checkpoint" | "finish" | "punch" | "kill" | "shot" | "charge" | "finisher" | "chestOpen" | "cardFlip" | "rareReveal" | "legendary" | "cardPick" | "shield" | "earthquake" | "fallSave" | "phase" | "platform" | "plume" | "airGun" | "airRocket" | "airBlastSm" | "airBlastMd" | "airBlastLg" | "airPhase" | "airOverheat" | "airSiren" | "airLaser" | "airDefeat" | "darkFloor" | "darkKill") {
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || this.settings.sfx === 0) return;
    const t = ctx.currentTime;
    switch (kind) {
      case "chestOpen":
        this.noise(out, t, 0.18, 0.45, 900);
        this.note(out, "square", 180, t, 0.16, 0.35, 520);
        this.note(out, "triangle", 520, t + 0.12, 0.18, 0.35, 1040);
        break;
      case "cardFlip":
        [660, 880, 1100].forEach((f, i) => this.note(out, "square", f, t + i * 0.045, 0.08, 0.18));
        break;
      case "rareReveal":
        [523, 784, 1175].forEach((f, i) => this.note(out, "triangle", f, t + i * 0.06, 0.16, 0.28));
        break;
      case "legendary":
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.note(out, i % 2 ? "square" : "triangle", f, t + i * 0.07, 0.22, 0.35));
        this.noise(out, t + 0.12, 0.22, 0.22, 3000);
        break;
      case "cardPick":
        [740, 990, 1480].forEach((f, i) => this.note(out, "square", f, t + i * 0.035, 0.12, 0.26, f * 1.2));
        break;
      case "shield":
        this.note(out, "sine", 340, t, 0.2, 0.5, 1100);
        this.note(out, "square", 880, t + 0.03, 0.12, 0.18, 440);
        break;
      case "earthquake":
        this.noise(out, t, 0.36, 0.8, 500);
        this.note(out, "sawtooth", 110, t, 0.32, 0.55, 38);
        break;
      case "fallSave":
        this.note(out, "triangle", 220, t, 0.3, 0.45, 1320);
        this.note(out, "sine", 880, t + 0.1, 0.2, 0.3, 1760);
        break;
      case "shot":
        this.note(out, "square", 1200, t, 0.10, 0.25, 320);
        break;
      case "charge":
        this.note(out, "triangle", 480, t, 0.18, 0.4, 960);
        this.note(out, "sine", 960, t + 0.10, 0.15, 0.3, 1440);
        break;
      case "finisher":
        this.noise(out, t, 0.32, 0.8, 1800);
        this.note(out, "sawtooth", 240, t, 0.30, 0.5, 45);
        this.note(out, "square", 1500, t, 0.16, 0.2, 300);
        break;
      case "jump":
        this.note(out, "square", 330, t, 0.12, 0.5, 660);
        break;
      case "dash":
        this.noise(out, t, 0.18, 0.7, 2500);
        this.note(out, "sawtooth", 900, t, 0.15, 0.25, 200);
        break;
      case "darkFloor":
        // Floor-break stinger: low crack, falling rumble and a dark minor sting.
        this.noise(out, t, 0.9, 1, 300);
        this.note(out, "sawtooth", 110, t, 0.9, 0.5, 30);
        this.note(out, "square", 233, t + 0.08, 0.5, 0.25, 220);
        this.note(out, "square", 277, t + 0.08, 0.5, 0.2, 260);
        break;
      case "darkKill":
        // Final blow: heavy impact then a long, ringing tail.
        this.noise(out, t, 0.6, 1, 900);
        this.note(out, "square", 90, t, 0.8, 0.7, 25);
        this.note(out, "triangle", 880, t + 0.1, 1.4, 0.3, 440);
        break;
      case "boom":
        this.noise(out, t, 0.4, 1, 600);
        this.note(out, "square", 160, t, 0.3, 0.6, 40);
        break;
      case "die":
        this.noise(out, t, 0.5, 0.9, 400);
        this.note(out, "square", 400, t, 0.45, 0.4, 60);
        break;
      case "spring":
        this.note(out, "triangle", 300, t, 0.25, 0.7, 1200);
        break;
      case "phase":
        this.note(out, "square", 520, t, 0.07, 0.16, 780);
        break;
      case "platform":
        this.note(out, "triangle", 220, t, 0.09, 0.18, 330);
        break;
      case "plume":
        this.noise(out, t, 0.16, 0.24, 500);
        this.note(out, "sawtooth", 90, t, 0.16, 0.2, 180);
        break;
      case "checkpoint":
        this.note(out, "square", 784, t, 0.08, 0.4);
        this.note(out, "square", 1046, t + 0.08, 0.15, 0.4);
        break;
      case "finish":
        [523, 659, 784, 1046].forEach((f, i) => this.note(out, "square", f, t + i * 0.1, 0.2, 0.45));
        break;
      case "punch":
        // A short air swish layered with a warm, descending impact thump.
        this.noise(out, t, 0.14, 0.65, 700);
        this.noise(out, t, 0.07, 0.2, 3200);
        this.note(out, "triangle", 125, t, 0.14, 0.8, 42);
        this.note(out, "sine", 290, t + 0.008, 0.06, 0.24, 110);
        break;
      case "kill":
        // Bright two-note arcade chime with a small sparkle.
        this.noise(out, t, 0.075, 0.18, 2200);
        this.note(out, "triangle", 520, t, 0.11, 0.48, 780);
        this.note(out, "square", 880, t + 0.045, 0.12, 0.2, 1320);
        break;
      case "airGun":
        this.note(out, "square", 760, t, 0.04, 0.16, 380);
        break;
      case "airRocket":
        this.noise(out, t, 0.22, 0.55, 1100);
        this.note(out, "sawtooth", 220, t, 0.22, 0.4, 540);
        break;
      case "airBlastSm":
        this.noise(out, t, 0.14, 0.4, 900);
        break;
      case "airBlastMd":
        this.noise(out, t, 0.26, 0.65, 650);
        this.note(out, "square", 150, t, 0.2, 0.35, 55);
        break;
      case "airBlastLg":
        this.noise(out, t, 0.42, 0.85, 420);
        this.note(out, "sawtooth", 120, t, 0.36, 0.5, 36);
        break;
      case "airPhase":
        this.note(out, "sawtooth", 330, t, 0.12, 0.4, 660);
        this.note(out, "square", 440, t + 0.12, 0.2, 0.45, 880);
        break;
      case "airOverheat":
        this.noise(out, t, 0.35, 0.35, 2400);
        break;
      case "airSiren":
        this.note(out, "sawtooth", 520, t, 0.22, 0.35, 780);
        this.note(out, "sawtooth", 780, t + 0.22, 0.22, 0.35, 520);
        break;
      case "airLaser":
        this.noise(out, t, 0.2, 0.5, 1800);
        this.note(out, "sawtooth", 980, t, 0.22, 0.4, 240);
        break;
      case "airDefeat":
        [440, 415, 392, 349].forEach((f, i) => this.note(out, "triangle", f, t + i * 0.14, 0.16, 0.45));
        this.note(out, "sine", 880, t + 0.6, 0.32, 0.25, 320);
        break;
    }
  }
}

export const audio = new GameAudio();
