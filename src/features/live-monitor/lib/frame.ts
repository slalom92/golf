import type { Point } from "@/features/launch-monitor";

/** 분석용으로 줄인 흑백 프레임 */
export type GrayFrame = {
  /** 촬영 시각(초). 같은 카메라 안에서만 비교할 수 있다 */
  time: number;
  width: number;
  height: number;
  data: Uint8Array;
};

/** 화면에서 찾은 밝은 덩어리 */
export type Blob = Point & { area: number; /** 배경과의 평균 밝기 차이 */ level: number };

/** 조건에 맞는 픽셀 덩어리들을 찾는다. weight가 0 이하인 픽셀은 배경이다 */
export function findBlobs(
  weight: (index: number) => number,
  width: number,
  box: { left: number; top: number; right: number; bottom: number },
): Blob[] {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  if (w <= 0 || h <= 0) return [];
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const blobs: Blob[] = [];
  const at = (x: number, y: number) => weight((y + box.top) * width + x + box.left);

  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    seen[start] = 1;
    if (at(start % w, (start / w) | 0) <= 0) continue;
    stack.push(start);
    let area = 0, sum = 0, sx = 0, sy = 0;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p / w) | 0;
      const v = at(x, y);
      area++;
      sum += v;
      sx += v * x;
      sy += v * y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const q = ny * w + nx;
          if (seen[q]) continue;
          seen[q] = 1;
          if (at(nx, ny) > 0) stack.push(q);
        }
      }
    }
    blobs.push({ x: sx / sum + box.left, y: sy / sum + box.top, area, level: sum / area });
  }
  return blobs;
}

const MIN_BALL_CONTRAST = 25;

export type RestingBall = Blob & { background: number; contrast: number };

/** near 주변에서 배경보다 밝은, 멈춰 있는 공을 찾는다 */
export function locateBall(f: GrayFrame, near: Point, radius: number): RestingBall | null {
  const box = {
    left: Math.max(0, Math.round(near.x - radius)),
    right: Math.min(f.width, Math.round(near.x + radius) + 1),
    top: Math.max(0, Math.round(near.y - radius)),
    bottom: Math.min(f.height, Math.round(near.y + radius) + 1),
  };
  const values: number[] = [];
  for (let y = box.top; y < box.bottom; y++) {
    for (let x = box.left; x < box.right; x++) values.push(f.data[y * f.width + x]);
  }
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const background = values[values.length >> 1];
  const contrast = values[values.length - 1] - background;
  if (contrast < MIN_BALL_CONTRAST) return null;

  const threshold = background + contrast / 2;
  const maxArea = values.length / 3; // 창의 1/3을 넘으면 공이 아니라 사람이나 하늘
  const near2 = (b: Point) => Math.hypot(b.x - near.x, b.y - near.y);
  const ball = findBlobs((i) => f.data[i] - threshold, f.width, box)
    .filter((b) => b.area >= 3 && b.area <= maxArea)
    .sort((a, b) => near2(a) - near2(b))[0];
  return ball ? { ...ball, background, contrast } : null;
}

export function isBallThere(f: GrayFrame, ball: RestingBall): boolean {
  const cx = Math.round(ball.x);
  const cy = Math.round(ball.y);
  let sum = 0, n = 0;
  for (let y = Math.max(0, cy - 1); y <= Math.min(f.height - 1, cy + 1); y++) {
    for (let x = Math.max(0, cx - 1); x <= Math.min(f.width - 1, cx + 1); x++) {
      sum += f.data[y * f.width + x];
      n++;
    }
  }
  return sum / n > ball.background + ball.contrast * 0.4;
}

const MOTION_THRESHOLD = 14;
const MAX_CANDIDATES = 40;

/**
 * 이 프레임에만 있는 밝은 물체를 찾는다.
 * 날아가는 공은 프레임마다 자기 지름보다 멀리 움직이므로 앞뒤 프레임 모두보다 밝다.
 */
export function findFlyingObjects(before: GrayFrame, f: GrayFrame, after: GrayFrame, maxArea: number): Blob[] {
  const a = before.data, b = f.data, c = after.data;
  return findBlobs(
    (i) => {
      const d = Math.min(b[i] - a[i], b[i] - c[i]);
      return d > MOTION_THRESHOLD ? d : 0;
    },
    f.width,
    { left: 0, top: 0, right: f.width, bottom: f.height },
  )
    .filter((o) => o.area >= 3 && o.area <= maxArea)
    .sort((p, q) => q.area - p.area)
    .slice(0, MAX_CANDIDATES);
}
