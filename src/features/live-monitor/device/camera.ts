import type { GrayFrame } from "../lib/frame";

export type CameraError = "insecure" | "unsupported" | "denied" | "not-found" | "failed";

/** 분석 해상도(긴 변). 높이면 정확해지지만 폰이 60fps를 따라가지 못한다 */
const ANALYSIS_SIZE = 640;

export async function openCamera(): Promise<MediaStream> {
  if (!window.isSecureContext) throw "insecure" satisfies CameraError;
  if (!navigator.mediaDevices?.getUserMedia || !("requestVideoFrameCallback" in HTMLVideoElement.prototype)) {
    throw "unsupported" satisfies CameraError;
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "environment",
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 120 }, // 지원하는 가장 가까운 값(대부분 60)으로 열린다
      },
    });
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    throw (name === "NotAllowedError" ? "denied" : name === "NotFoundError" ? "not-found" : "failed") satisfies CameraError;
  }
}

type ExposureCapabilities = { exposureMode?: string[]; exposureTime?: { min: number; max: number } };
/** 100µs 단위. 5 = 1/2000초 */
const FAST_EXPOSURE = 5;

/** 셔터를 직접 정할 수 있는 카메라인지 (주로 안드로이드 Chrome) */
export function canSetShutter(stream: MediaStream) {
  const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as ExposureCapabilities | undefined;
  return !!caps?.exposureMode?.includes("manual") && !!caps.exposureTime && caps.exposureTime.min <= FAST_EXPOSURE * 4;
}

export async function setFastShutter(stream: MediaStream, fast: boolean) {
  const track = stream.getVideoTracks()[0];
  const caps = track.getCapabilities() as ExposureCapabilities;
  const setting = fast
    ? { exposureMode: "manual", exposureTime: Math.max(FAST_EXPOSURE, caps.exposureTime!.min) }
    : { exposureMode: "continuous" };
  await track.applyConstraints({ advanced: [setting as MediaTrackConstraintSet] });
}

export const analysisSize = (width: number, height: number) => {
  const k = Math.min(1, ANALYSIS_SIZE / Math.max(width, height));
  return { width: Math.round(width * k), height: Math.round(height * k) };
};

/** 카메라 프레임마다 흑백 이미지로 바꿔 넘긴다. 반환한 함수를 부르면 멈춘다 */
export function readFrames(video: HTMLVideoElement, onFrame: (frame: GrayFrame) => void): () => void {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let handle = 0;
  let stopped = false;

  const next: VideoFrameRequestCallback = (_, info) => {
    if (stopped) return;
    handle = video.requestVideoFrameCallback(next);
    if (!video.videoWidth) return;
    const { width, height } = analysisSize(video.videoWidth, video.videoHeight);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(video, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const data = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < data.length; i++, p += 4) data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
    // 촬영 시각이 있으면 그것을 쓴다. 화면 표시 시각은 흔들림이 크다
    const time = info.captureTime !== undefined ? info.captureTime / 1000 : info.mediaTime;
    onFrame({ time, width, height, data });
  };
  handle = video.requestVideoFrameCallback(next);
  return () => {
    stopped = true;
    video.cancelVideoFrameCallback(handle);
  };
}
