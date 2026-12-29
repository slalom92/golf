import type { FrameSource } from "../video/frame-source";
import { detectShot, toVideoScale, type DetectFailure } from "./detect-shot";

/** 분석 해상도(긴 변). 공 앞 촬영이면 공 지름이 50픽셀 안팎이 된다 */
const ANALYSIS_SIZE = 640;

export type Analysis = ({ ok: true } & ReturnType<typeof toVideoScale>) | DetectFailure;

/** 영상에서 공과 궤적을 자동으로 찾는다. 같은 source로 프레임을 옮기는 동안에는 부르지 않는다 */
export async function analyzeSource(source: FrameSource, onProgress?: (ratio: number) => void): Promise<Analysis> {
  const scale = Math.max(1, Math.max(source.width, source.height) / ANALYSIS_SIZE);
  const width = Math.round(source.width / scale);
  const height = Math.round(source.height / scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1 / scale, 0, 0, 1 / scale, 0, 0);

  const shot = await detectShot({
    count: source.times.length,
    async read(frame) {
      await source.draw(ctx, frame);
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const data = new Uint8Array(width * height);
      for (let i = 0, p = 0; i < data.length; i++, p += 4) data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
      return { width, height, data };
    },
  }, onProgress);
  return shot.ok ? { ok: true, ...toVideoScale(shot, scale) } : shot;
}
