import type { Point } from "../types";

/** 분석용으로 줄인 흑백 프레임 */
export type GrayImage = { width: number; height: number; data: Uint8Array };

export type Circle = Point & { r: number };

/** 이어진 픽셀 덩어리. vx, vy, vxy는 픽셀 위치의 분산이라 어느 방향으로든 폭을 구할 수 있다 */
export type Region = Point & {
  area: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  vx: number;
  vy: number;
  vxy: number;
};

/** 단위 벡터 방향으로 잰 폭. 원이면 지름과 같다 */
export const extentAlong = (g: Region, ux: number, uy: number) =>
  4 * Math.sqrt(Math.max(0, g.vx * ux * ux + g.vy * uy * uy + 2 * g.vxy * ux * uy));

/** on이 참인 픽셀들을 이어진 덩어리로 묶는다 */
export function findRegions(on: Uint8Array, width: number, height: number, minArea: number): Region[] {
  const seen = new Uint8Array(on.length);
  const stack = new Int32Array(on.length);
  const out: Region[] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || seen[start]) continue;
    let size = 0, area = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    let left = width, right = 0, top = height, bottom = 0;
    seen[start] = 1;
    stack[size++] = start;
    while (size) {
      const p = stack[--size];
      const x = p % width;
      const y = (p / width) | 0;
      area++;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x > 0 && on[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[size++] = p - 1; }
      if (x < width - 1 && on[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[size++] = p + 1; }
      if (y > 0 && on[p - width] && !seen[p - width]) { seen[p - width] = 1; stack[size++] = p - width; }
      if (y < height - 1 && on[p + width] && !seen[p + width]) { seen[p + width] = 1; stack[size++] = p + width; }
    }
    if (area < minArea) continue;
    const x = sx / area, y = sy / area;
    out.push({
      x, y, area, left, top, right, bottom,
      vx: sxx / area - x * x, vy: syy / area - y * y, vxy: sxy / area - x * y,
    });
  }
  return out;
}

const sample = (f: GrayImage, x: number, y: number) => {
  const x0 = Math.max(0, Math.min(f.width - 2, Math.floor(x)));
  const y0 = Math.max(0, Math.min(f.height - 2, Math.floor(y)));
  const u = Math.max(0, Math.min(1, x - x0)), v = Math.max(0, Math.min(1, y - y0));
  const i = y0 * f.width + x0;
  const d = f.data;
  return (d[i] * (1 - u) + d[i + 1] * u) * (1 - v) + (d[i + f.width] * (1 - u) + d[i + f.width + 1] * u) * v;
};

/** 점들에 가장 잘 맞는 원 (최소제곱) */
function fitCircle(points: readonly Point[]): Circle | null {
  const n = points.length;
  if (n < 6) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let uu = 0, vv = 0, uv = 0, uz = 0, vz = 0;
  for (const p of points) {
    const u = p.x - mx, v = p.y - my, z = u * u + v * v;
    uu += u * u; vv += v * v; uv += u * v; uz += u * z; vz += v * z;
  }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-6) return null;
  const a = (uz * vv - vz * uv) / (2 * det);
  const b = (vz * uu - uz * uv) / (2 * det);
  return { x: a + mx, y: b + my, r: Math.sqrt(a * a + b * b + (uu + vv) / n) };
}

const RAYS = 48;
/** 이만큼의 방향에서 둥근 경계가 보여야 공으로 본다. 티나 클럽이 일부를 가릴 수 있다 */
const MIN_EDGE_SHARE = 0.6;
const MIN_EDGE_STEP = 10;

/**
 * 대략의 위치에서 시작해 공의 경계를 소수점 픽셀까지 맞춘다.
 * 공 지름이 곧 거리의 기준이라 여기서 틀리면 속도가 같은 비율로 틀린다.
 */
export function refineCircle(f: GrayImage, start: Circle): Circle | null {
  let c = start;
  for (let round = 0; round < 3; round++) {
    const edge: Point[] = [];
    for (let k = 0; k < RAYS; k++) {
      const ux = Math.cos((k / RAYS) * 2 * Math.PI), uy = Math.sin((k / RAYS) * 2 * Math.PI);
      const step = (r: number) => sample(f, c.x + ux * (r - 1), c.y + uy * (r - 1)) - sample(f, c.x + ux * (r + 1), c.y + uy * (r + 1));
      const reach = round ? 0.2 : 0.45;
      let at = 0, best = MIN_EDGE_STEP;
      for (let r = c.r * (1 - reach); r <= c.r * (1 + reach); r += 0.5) {
        const x = c.x + ux * (r + 1), y = c.y + uy * (r + 1);
        if (x < 0 || y < 0 || x > f.width - 1 || y > f.height - 1) break;
        const s = step(r);
        if (s > best) [best, at] = [s, r];
      }
      if (!at) continue;
      const before = step(at - 0.5), after = step(at + 0.5);
      const curve = before - 2 * best + after;
      const r = at + (curve < 0 ? Math.max(-0.5, Math.min(0.5, (0.25 * (before - after)) / curve)) : 0);
      edge.push({ x: c.x + ux * r, y: c.y + uy * r });
    }
    let inliers = edge;
    let fit = fitCircle(inliers);
    for (let i = 0; i < 4 && fit; i++) {
      const g = fit;
      const off = (p: Point) => Math.abs(Math.hypot(p.x - g.x, p.y - g.y) - g.r);
      const limit = Math.max(1, g.r * (0.16 - i * 0.03));
      inliers = edge.filter((p) => off(p) < limit);
      fit = fitCircle(inliers);
    }
    if (!fit || inliers.length < RAYS * MIN_EDGE_SHARE) return null;
    if (Math.hypot(fit.x - c.x, fit.y - c.y) > c.r * 0.6 || fit.r < start.r * 0.5 || fit.r > start.r * 1.7) return null;
    c = fit;
  }
  return c;
}

/** 화면 긴 변에 대한 공 지름의 비율. 공 앞 20cm부터 몇 m까지 */
const MIN_BALL = 0.012, MAX_BALL = 0.3;
const LEVELS = 12;

/** 한 프레임에서 주변보다 밝고 둥근 물체를 모두 찾는다 */
export function findRoundObjects(f: GrayImage): Circle[] {
  const { width, height, data } = f;
  const long = Math.max(width, height);
  const minD = Math.max(7, long * MIN_BALL), maxD = long * MAX_BALL;
  const histogram = new Uint32Array(256);
  for (const v of data) histogram[v]++;
  const percentile = (q: number) => {
    let left = data.length * q, v = 0;
    while (v < 255 && (left -= histogram[v]) > 0) v++;
    return v;
  };
  const low = percentile(0.1), high = percentile(0.9995);
  const on = new Uint8Array(data.length);
  const found: Circle[] = [];
  for (let level = 1; level < LEVELS; level++) {
    const threshold = low + ((high - low) * level) / LEVELS;
    for (let i = 0; i < data.length; i++) on[i] = data[i] > threshold ? 1 : 0;
    for (const g of findRegions(on, width, height, minD * minD * 0.4)) {
      const w = g.right - g.left + 1, h = g.bottom - g.top + 1;
      if (Math.max(w, h) > maxD || Math.max(w, h) < minD) continue;
      // 아래쪽 그늘이 잘려 나갈 수 있어 느슨하게 거르고, 경계를 맞춰 다시 확인한다
      if (Math.min(w, h) / Math.max(w, h) < 0.6 || g.area < 0.6 * w * h) continue;
      const circle = refineCircle(f, { x: g.x, y: g.y, r: Math.max(w, h) / 2 });
      if (!circle || circle.r * 2 < minD || circle.r * 2 > maxD) continue;
      if (!found.some((c) => Math.hypot(c.x - circle.x, c.y - circle.y) < c.r * 0.5)) found.push(circle);
    }
  }
  return found;
}

/** 특정 자리에 있는 공의 모습. 다른 프레임에도 같은 공이 있는지 비교할 때 쓴다 */
export type BallPatch = { circle: Circle; pixels: number[]; values: number[]; contrast: number };

function discAndRing(f: GrayImage, c: Circle) {
  const pixels: number[] = [], values: number[] = [];
  let ring = 0, n = 0;
  const reach = c.r * 1.7;
  for (let y = Math.max(0, Math.ceil(c.y - reach)); y <= Math.min(f.height - 1, c.y + reach); y++) {
    for (let x = Math.max(0, Math.ceil(c.x - reach)); x <= Math.min(f.width - 1, c.x + reach); x++) {
      const d = Math.hypot(x - c.x, y - c.y) / c.r;
      const i = y * f.width + x;
      if (d <= 0.75) {
        pixels.push(i);
        values.push(f.data[i]);
      } else if (d >= 1.3 && d <= 1.7) {
        ring += f.data[i];
        n++;
      }
    }
  }
  return { pixels, values, ring: n ? ring / n : 0 };
}

export function patchOf(f: GrayImage, circle: Circle): BallPatch {
  const { pixels, values, ring } = discAndRing(f, circle);
  return { circle, pixels, values, contrast: values.reduce((s, v) => s + v, 0) / values.length - ring };
}

/** 같은 자리에 같은 공이 있는지 */
export function hasBall(f: GrayImage, ball: BallPatch): boolean {
  let difference = 0, now = 0, then = 0;
  for (let k = 0; k < ball.pixels.length; k++) {
    now += f.data[ball.pixels[k]];
    then += ball.values[k];
  }
  // 노출이 바뀌거나 조명이 깜빡여도 같은 공으로 본다
  const gain = now / then;
  if (gain < 0.6 || gain > 1.6) return false;
  for (let k = 0; k < ball.pixels.length; k++) difference += Math.abs(f.data[ball.pixels[k]] - ball.values[k] * gain);
  const n = ball.pixels.length;
  return Math.abs(now - then) / n < ball.contrast * 0.45 && difference / n < Math.max(8, ball.contrast * 0.25);
}
