import type { BallMark, Point } from "@/features/launch-monitor";
import { rearSlope } from "./direction";
import { findFlyingObjects, type GrayFrame, type RestingBall } from "./frame";
import { findRearTrack, findSideTrack, type TimedBlobs } from "./tracks";

type Moment = { ball: RestingBall; lastSeen: number; firstGone: number; frame: GrayFrame };

/** 카메라 위치에 따라 달라지는 부분 */
export type DetectorView<T> = {
  maxArea(ball: RestingBall): number;
  find(frames: TimedBlobs[], moment: Moment): T | null;
};

export function findBlobsAround(frames: readonly GrayFrame[], from: number, maxArea: number): TimedBlobs[] {
  const out: TimedBlobs[] = [];
  for (let i = from; i < frames.length - 1; i++) {
    out.push({ frame: i, time: frames[i].time, blobs: findFlyingObjects(frames[i - 1], frames[i], frames[i + 1], maxArea) });
  }
  return out;
}

export type SideTrack = { marks: BallMark[]; /** marks와 같은 순서의 촬영 시각(초) */ times: number[] };

export const sideView = (pxPerM: number): DetectorView<SideTrack> => ({
  // 빠른 공은 길게 번지므로 넉넉히 허용한다
  maxArea: (ball) => Math.max(60, ball.area * 20),
  find(frames, { ball, lastSeen, firstGone, frame }) {
    const marks = findSideTrack({ frames, tee: ball, pxPerM, lastSeen, firstGone, width: frame.width, height: frame.height });
    if (!marks) return null;
    const timeOf = new Map(frames.map((f) => [f.frame, f.time]));
    return { marks, times: marks.map((m) => timeOf.get(m.frame)!) };
  },
});

export type RearView = { slope: number; points: Point[] };

export const rearView: DetectorView<RearView> = {
  maxArea: (ball) => Math.max(30, ball.area * 3),
  find(frames, { ball, lastSeen }) {
    const points = findRearTrack({ frames: frames.filter((f) => f.time > lastSeen), tee: ball });
    return points && { slope: rearSlope(ball, points), points };
  },
};
