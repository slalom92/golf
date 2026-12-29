import type { BallMark, Point } from "@/features/launch-monitor";
import type { Blob } from "./frame";

export type TimedBlobs = { frame: number; time: number; blobs: Blob[] };

const MIN_SPEED = 8;
const MAX_SPEED = 95;
const MAX_ANGLE_DEG = 65;

/** 티에서 이만큼(m) 안쪽의 점은 클럽 헤드와 겹치기 쉽다 */
const NEAR_TEE_M = 0.15;

/** 두 덩어리가 같은 공으로 보이지 않는 정도. 노출이 같으므로 크기와 밝기가 비슷해야 한다 */
const unlike = (a: Blob, b: Blob) =>
  Math.abs(Math.log(a.area / b.area)) * 6 + Math.abs(Math.log(a.level / b.level)) * 12;

/** 가장자리에서는 공이 잘려 중심이 어긋나므로 안 보여도 감점하지 않는다 */
const EDGE = 14;
const inside = (p: Point, w: number, h: number) => p.x > EDGE && p.y > EDGE && p.x < w - EDGE && p.y < h - EDGE;

/**
 * 옆 카메라: 티에서 출발해 일정한 속도로 직선 이동하는 물체를 찾는다.
 * 출발 시각이 공이 사라진 순간과 맞아야 하므로 클럽이나 몸의 움직임이 걸러진다.
 */
export function findSideTrack(o: {
  frames: TimedBlobs[];
  tee: Point;
  pxPerM: number;
  /** 티에 공이 마지막으로 보인 시각과, 처음 사라진 시각 */
  lastSeen: number;
  firstGone: number;
  width: number;
  height: number;
}): BallMark[] | null {
  const { frames, tee, pxPerM } = o;
  const interval = o.firstGone - o.lastSeen;
  const slack = Math.max(interval * 0.35, 0.004);
  let best: { marks: BallMark[]; score: number } | null = null;

  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) {
      const dt = frames[j].time - frames[i].time;
      if (dt <= 0 || dt > 0.12) continue;
      for (const a of frames[i].blobs) {
        for (const b of frames[j].blobs) {
          const vx = (b.x - a.x) / dt;
          const vy = (b.y - a.y) / dt;
          const speed = Math.hypot(vx, vy);
          const mps = speed / pxPerM;
          if (mps < MIN_SPEED || mps > MAX_SPEED) continue;
          const rise = (Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI;
          if (rise < -12 || rise > MAX_ANGLE_DEG) continue;
          const ux = vx / speed;
          const uy = vy / speed;
          const along = (a.x - tee.x) * ux + (a.y - tee.y) * uy;
          const off = Math.abs((a.x - tee.x) * uy - (a.y - tee.y) * ux);
          if (along <= 0 || off > Math.max(5, along * 0.05)) continue;
          const launched = frames[i].time - along / speed;
          if (launched < o.lastSeen - slack || launched > o.firstGone + slack) continue;

          // 같은 직선 운동을 하는 점을 다른 프레임에서도 모은다
          const tolerance = Math.max(3, speed * Math.min(dt, 1 / 50) * 0.05);
          const marks: BallMark[] = [];
          let missed = 0, error = 0;
          for (const f of frames) {
            if (f.time <= launched) continue;
            const t = f.time - frames[i].time;
            const p = { x: a.x + vx * t, y: a.y + vy * t };
            const near = f.blobs
              .map((q) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) }))
              .sort((m, n) => m.d - n.d)[0];
            if (near && near.d <= tolerance) {
              marks.push({ x: near.q.x, y: near.q.y, frame: f.frame });
              error += near.d / tolerance;
            } else if (inside(p, o.width, o.height)) missed++;
          }
          // 점이 많다고 유리하면 느린 클럽이 이긴다. 공은 항상 클럽보다 빠르다
          const score = Math.min(marks.length, 3) * 10 + mps * 0.3 - missed * 25 - unlike(a, b) - (error / Math.max(1, marks.length)) * 5;
          if (marks.length >= 2 && score > 0 && (!best || score > best.score)) best = { marks, score };
        }
      }
    }
  }
  if (!best) return null;
  const clear = best.marks.filter((m) => Math.hypot(m.x - tee.x, m.y - tee.y) > NEAR_TEE_M * pxPerM);
  return clear.length >= 2 ? clear : best.marks;
}

/**
 * 뒤 카메라: 티에서 위쪽으로 곧게 멀어지는 물체를 찾는다.
 * 원근 때문에 화면에서의 간격은 갈수록 줄어든다. 속도는 구하지 않는다.
 */
export function findRearTrack(o: { frames: TimedBlobs[]; tee: Point }): Point[] | null {
  const { frames, tee } = o;
  let best: { points: Point[]; score: number } | null = null;

  for (let i = 0; i < frames.length; i++) {
    for (const a of frames[i].blobs) {
      const r0 = Math.hypot(a.x - tee.x, a.y - tee.y);
      const ux = (a.x - tee.x) / r0;
      const uy = (a.y - tee.y) / r0;
      if (r0 < 6 || -uy < 0.55) continue; // 위쪽 약 57도 안쪽만

      const points: Point[] = [a];
      let r = r0, gap = r0, area = a.area, missed = 0, error = 0;
      for (const f of frames.slice(i + 1)) {
        const next = f.blobs
          .map((q) => {
            const along = (q.x - tee.x) * ux + (q.y - tee.y) * uy;
            const off = Math.abs((q.x - tee.x) * uy - (q.y - tee.y) * ux);
            return { q, step: along - r, along, off };
          })
          .filter((c) => c.step > 0.5 && c.step <= gap * 1.15 && c.off <= Math.max(2.5, c.along * 0.04) && c.q.area <= area * 1.8 + 3)
          .sort((m, n) => m.off - n.off)[0];
        if (!next) {
          if (++missed > 1) break;
          continue;
        }
        points.push(next.q);
        r = next.along;
        gap = next.step;
        area = next.q.area;
        error += next.off;
      }
      const score = points.length * 10 - missed * 4 - i * 3 - error / points.length;
      if (points.length >= 3 && (!best || score > best.score)) best = { points, score };
    }
  }
  return best?.points ?? null;
}
