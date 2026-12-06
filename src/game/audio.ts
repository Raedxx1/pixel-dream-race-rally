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

class GameAudio {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO };
  private track: Track | null = null;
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
    if (this.musicGain) this.musicGain.gain.value = this.settings.music * 0.18;
    if (this.sfxGain) this.sfxGain.gain.value = this.settings.sfx * 0.35;
  }

  playMusic(id: ThemeId | "menu") {
    const t = TRACKS[id];
    if (this.track === t) return;
    this.track = t;
    this.stepIdx = 0;
    if (!this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.05;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 50);
  }

  stopMusic() {
    this.track = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = this.ctx;
    const t = this.track;
    if (!ctx || !t || !this.musicGain) return;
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
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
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

  sfx(kind: "jump" | "dash" | "boom" | "die" | "spring" | "checkpoint" | "finish" | "punch" | "kill" | "shot" | "charge" | "finisher" | "chestOpen" | "cardFlip" | "rareReveal" | "legendary" | "cardPick" | "shield" | "earthquake" | "fallSave") {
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
    }
  }
}

export const audio = new GameAudio();
