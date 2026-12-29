import type { BallMark } from "../types";
import { extentAlong, type Circle, type Region } from "./image";

export type FrameRegions = { frame: number; regions: Region[] };

export type FlightTrack = {
  marks: BallMark[];
  /** 프레임당 이동량(픽셀) */
  vx: number;
  vy: number;
  /** 공이 떠난 시점(프레임, 소수 포함) */
  launch: number;
};

const MIN_RISE_DEG = -12;
const MAX_RISE_DEG = 72;

/** 이보다 다르게 생겼으면 공이 아니다 */
const MAX_UNLIKE = 0.45;

/**
 * 덩어리가 (ux, uy) 방향으로 날아가는 공과 얼마나 다르게 생겼는지.
 * 공은 움직이며 번져도 진행 방향에 직각인 폭이 지름과 같다. 클럽 헤드는 그렇지 않다.
 */
function unlike(g: Region, ux: number, uy: number, diameter: number, travel: number) {
  const width = extentAlong(g, -uy, ux);
  const length = extentAlong(g, ux, uy);
  const longest = diameter + travel;
  const stretch = length > longest ? Math.log(length / longest) : length < diameter ? Math.log(diameter / length) : 0;
  return 1.6 * Math.abs(Math.log(width / diameter)) + stretch;
}

/**
 * 쉬고 있던 자리에서 출발해 일정한 속도로 곧게 가는 물체를 찾는다.
 * 클럽 헤드도 같은 순간 같은 자리를 지나지만 공보다 느리고 폭이 다르다.
 */
export function findFlightTrack(o: {
  frames: FrameRegions[];
  rest: Circle;
  /** 공이 마지막으로 제자리에 있던 프레임 */
  lastSeen: number;
  width: number;
  height: number;
}): FlightTrack | null {
  const { rest, lastSeen, width, height } = o;
  const diameter = rest.r * 2;
  const clear = (g: Region) => g.left > 1 && g.top > 1 && g.right < width - 2 && g.bottom < height - 2;
  // 출발한 자리와 겹치는 동안은 모양이 온전하지 않다
  const frames = o.frames.map(({ frame, regions }) => ({
    frame,
    regions: regions.filter((g) => clear(g) && Math.hypot(g.x - rest.x, g.y - rest.y) > diameter * 1.05),
  }));
  let best: { track: FlightTrack; score: number } | null = null;

  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < Math.min(frames.length, i + 9); j++) {
      const df = frames[j].frame - frames[i].frame;
      for (const a of frames[i].regions) {
        for (const b of frames[j].regions) {
          const vx = (b.x - a.x) / df, vy = (b.y - a.y) / df;
          const speed = Math.hypot(vx, vy);
          if (speed < diameter * 0.12) continue;
          const rise = (Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI;
          if (rise < MIN_RISE_DEG || rise > MAX_RISE_DEG) continue;
          const ux = vx / speed, uy = vy / speed;
          const along = (a.x - rest.x) * ux + (a.y - rest.y) * uy;
          const off = Math.abs((a.x - rest.x) * uy - (a.y - rest.y) * ux);
          if (along <= 0 || off > Math.max(diameter * 0.25, along * 0.06)) continue;
          const launch = frames[i].frame - along / speed;
          // 느린 샷은 공이 벗어난 것으로 보일 때까지 몇 프레임이 걸리고, 흰 클럽이 공 자리에 들어오면 한두 프레임 늦게 안다
          const slack = 1.5 + (diameter * 0.35) / speed;
          if (launch < lastSeen - slack || launch > lastSeen + 1.35) continue;
          const shapeOf = (g: Region) => unlike(g, ux, uy, diameter, speed);
          if (shapeOf(a) > MAX_UNLIKE || shapeOf(b) > MAX_UNLIKE) continue;

          const marks: BallMark[] = [];
          let missed = 0, shape = 0;
          for (const f of frames) {
            const t = f.frame - frames[i].frame;
            const p = { x: a.x + vx * t, y: a.y + vy * t };
            const gone = Math.hypot(p.x - rest.x, p.y - rest.y);
            if (f.frame <= launch || gone < diameter * 1.05) continue;
            const tolerance = Math.max(diameter * 0.18, speed * 0.06);
            const near = f.regions
              .map((g) => ({ g, d: Math.hypot(g.x - p.x, g.y - p.y) }))
              .filter((c) => c.d <= tolerance && shapeOf(c.g) <= MAX_UNLIKE)
              .sort((m, n) => m.d - n.d)[0];
            if (near) {
              marks.push({ x: near.g.x, y: near.g.y, frame: f.frame });
              shape += shapeOf(near.g) + near.d / tolerance / 4;
            } else {
              const margin = rest.r + speed / 2 + 2;
              // 출발 직후에는 클럽과 붙어 보일 수 있어 덜 감점한다
              if (p.x > margin && p.y > margin && p.x < width - margin && p.y < height - margin) missed += gone < diameter * 2.5 ? 0.3 : 1;
            }
          }
          if (marks.length < 2) continue;
          // 공은 항상 클럽보다 앞서 간다
          const score = Math.min(marks.length, 4) * 10 + 14 * Math.log2(speed / diameter) - missed * 9 - (shape / marks.length) * 25;
          if (!best || score > best.score) best = { track: { marks, vx, vy, launch }, score };
        }
      }
    }
  }
  return best?.track ?? null;
}

/**
 * 출발 직후 공이 한 프레임에만 찍혔는지. track이 있으면 그보다 앞서 가는 것만 본다.
 * 공이 한 번만 찍히고 뒤따르는 클럽이 여러 번 찍히면 클럽 속도를 공 속도로 잘못 내게 된다.
 */
export function ballSeenOnce(o: {
  frames: FrameRegions[]; rest: Circle; lastSeen: number; width: number; height: number; track: FlightTrack | null;
}): boolean {
  const { rest, track } = o;
  const diameter = rest.r * 2;
  return o.frames.some(({ frame, regions }) => frame <= o.lastSeen + 3 && regions.some((g) => {
    if (g.left < 2 || g.top < 2 || g.right > o.width - 3 || g.bottom > o.height - 3) return false;
    const dx = g.x - rest.x, dy = g.y - rest.y;
    const gone = Math.hypot(dx, dy);
    const rise = (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI;
    if (gone < diameter * 1.5 || rise < MIN_RISE_DEG || rise > MAX_RISE_DEG) return false;
    if (track) {
      const speed = Math.hypot(track.vx, track.vy);
      const ahead = (dx * track.vx + dy * track.vy) / speed;
      if (ahead < speed * (frame - track.launch) + diameter) return false;
    }
    return unlike(g, dx / gone, dy / gone, diameter, gone) <= MAX_UNLIKE;
  }));
}
