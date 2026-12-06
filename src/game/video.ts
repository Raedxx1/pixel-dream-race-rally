import { formatTime } from "./sim";

export interface VideoMeta {
  frames: number;
  deaths: number;
  level: string;
}

const MIME_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

/** Records the actual canvas into a WebM/MP4 while the official run is played. */
export class RunVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private raf = 0;
  private active = false;
  private mimeType = "video/webm";

  constructor(
    private readonly source: HTMLCanvasElement,
    private readonly meta: () => VideoMeta,
  ) {}

  static supported(): boolean {
    return typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  }

  start(): void {
    if (this.active) return;
    const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("المتصفح لا يدعم تسجيل فيديو الجولة");
    this.mimeType = mimeType;
    const output = document.createElement("canvas");
    output.width = 960;
    output.height = 540;
    const ctx = output.getContext("2d");
    if (!ctx) throw new Error("تعذر تجهيز فيديو الجولة");
    // The source already contains crisp pixel art and high-density Arabic text.
    // Smooth downsampling preserves glyph dots when fitting the recording to 960px.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const background = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
    this.stream = output.captureStream(30);
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 1_500_000 });
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };
    this.active = true;
    const draw = () => {
      if (!this.active) return;
      const scale = Math.min(output.width / this.source.width, output.height / this.source.height);
      const width = this.source.width * scale;
      const height = this.source.height * scale;
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, output.width, output.height);
      ctx.drawImage(this.source, (output.width - width) / 2, (output.height - height) / 2, width, height);
      const current = this.meta();
      ctx.fillStyle = "rgba(18, 10, 35, 0.82)";
      ctx.fillRect(16, 16, 250, 56);
      ctx.fillRect(output.width - 180, 16, 164, 56);
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      ctx.font = "bold 26px Cairo, sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText(formatTime(current.frames), 28, 53);
      ctx.textAlign = "right";
      ctx.fillText(`☠ ${current.deaths}`, output.width - 28, 53);
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(18, 10, 35, 0.78)";
      ctx.fillRect(output.width / 2 - 180, output.height - 54, 360, 38);
      ctx.fillStyle = "#f7f2ff";
      ctx.font = "bold 20px Cairo, sans-serif";
      ctx.fillText(current.level, output.width / 2, output.height - 27);
      this.raf = requestAnimationFrame(draw);
    };
    draw();
    this.recorder.start(1000);
  }

  pause(): void {
    if (this.active && this.recorder?.state === "recording") this.recorder.pause();
  }

  resume(): void {
    if (this.active && this.recorder?.state === "paused") this.recorder.resume();
  }

  async stop(): Promise<{ blob: Blob; extension: "webm" | "mp4" }> {
    const recorder = this.recorder;
    if (!recorder || !this.active) throw new Error("لا يوجد تسجيل شغال");
    this.active = false;
    cancelAnimationFrame(this.raf);
    const stopped = new Promise<void>((resolve) =>
      recorder.addEventListener("stop", () => resolve(), { once: true }),
    );
    recorder.stop();
    await stopped;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.recorder = null;
    this.stream = null;
    return {
      blob: new Blob(this.chunks, { type: this.mimeType }),
      extension: this.mimeType.includes("mp4") ? "mp4" : "webm",
    };
  }

  cancel(): void {
    this.active = false;
    cancelAnimationFrame(this.raf);
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
  }
}
