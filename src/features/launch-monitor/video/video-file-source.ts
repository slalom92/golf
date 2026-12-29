import { estimateFps, median } from "./frame-rate";
import type { FrameSource } from "./frame-source";
import { readMp4CaptureFps, readMp4FrameTimes } from "./mp4-times";

export class VideoOpenError extends Error {
  constructor(readonly reason: "unsupported" | "unreadable") {
    super(reason);
  }
}

function once(video: HTMLVideoElement, event: string, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const done = (error?: Error) => {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener("error", bad);
      if (error) reject(error);
      else resolve();
    };
    const ok = () => done();
    const bad = () => done(new VideoOpenError("unsupported"));
    const timer = setTimeout(() => done(new VideoOpenError("unreadable")), timeoutMs);
    video.addEventListener(event, ok);
    video.addEventListener("error", bad);
  });
}

/** 컨테이너를 읽지 못할 때: 느리게 재생하면서 프레임 간격을 잰다 */
async function measureFpsByPlaying(video: HTMLVideoElement) {
  if (!("requestVideoFrameCallback" in video)) return 30;
  const seen: number[] = [];
  video.currentTime = 0;
  try {
    video.playbackRate = 0.1;
  } catch {
    // 느린 재생을 지원하지 않으면 원래 속도로 잰다
  }
  await video.play().catch(() => {});
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 2500);
    const onFrame: VideoFrameRequestCallback = (_, info) => {
      seen.push(info.mediaTime);
      if (seen.length > 24) {
        clearTimeout(timer);
        resolve();
      } else video.requestVideoFrameCallback(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
  });
  video.pause();
  return estimateFps(seen);
}

async function durationOf(video: HTMLVideoElement) {
  if (Number.isFinite(video.duration)) return video.duration;
  // 길이가 기록되지 않은 파일은 끝으로 이동해야 길이가 정해진다
  video.currentTime = 1e7;
  await once(video, "seeked", 8000).catch(() => {});
  return Number.isFinite(video.duration) ? video.duration : video.currentTime;
}

export async function openVideoFile(file: File): Promise<FrameSource> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  const dispose = () => {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  };
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const ready = once(video, "loadeddata", 20000);
    video.src = url;
    // iOS Safari는 한 번 재생해야 프레임을 내준다
    video.play().then(() => video.pause()).catch(() => {});
    await ready;
    video.pause();
    if (!video.videoWidth) throw new VideoOpenError("unsupported");

    let times = await readMp4FrameTimes(file).catch(() => null);
    if (!times) {
      const fps = await measureFpsByPlaying(video);
      const count = Math.max(2, Math.floor((await durationOf(video)) * fps));
      times = Array.from({ length: count }, (_, i) => i / fps);
    }
    const captureFps = await readMp4CaptureFps(file).catch(() => null);
    return new VideoFileSource(video, times, captureFps, dispose);
  } catch (error) {
    dispose();
    throw error;
  }
}

class VideoFileSource implements FrameSource {
  readonly isSample = false;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  private readonly step: number;

  constructor(
    private readonly video: HTMLVideoElement,
    readonly times: readonly number[],
    readonly captureFps: number | null,
    readonly dispose: () => void,
  ) {
    this.width = video.videoWidth;
    this.height = video.videoHeight;
    this.step = median(times.slice(1).map((t, i) => t - times[i]));
    this.fps = 1 / this.step;
  }

  async draw(ctx: CanvasRenderingContext2D, frame: number) {
    const { video, times, step } = this;
    // 경계에서 옆 프레임이 나오지 않도록 프레임 구간의 한가운데로 이동한다
    const next = times[frame + 1] ?? times[frame] + step;
    const target = Math.min((times[frame] + next) / 2, video.duration || Infinity);
    if (Math.abs(video.currentTime - target) > 1e-5) {
      const painted = "requestVideoFrameCallback" in video
        ? new Promise<void>((r) => video.requestVideoFrameCallback(() => r()))
        : null;
      const seeked = once(video, "seeked", 8000);
      video.currentTime = target;
      await seeked;
      if (painted) await Promise.race([painted, new Promise((r) => setTimeout(r, 120))]);
    }
    ctx.drawImage(video, 0, 0, this.width, this.height);
  }
}
