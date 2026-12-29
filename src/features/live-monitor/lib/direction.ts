import type { Point } from "@/features/launch-monitor";

/** 뒤 카메라가 옆 카메라로 보내는 값 */
export type RearTrack = {
  /** 화면에서 (오른쪽 이동) / (위쪽 이동) */
  slope: number;
  /** (렌즈가 공보다 높은 정도) / (공까지의 거리) */
  cameraRatio: number;
  points: number;
};

/** 티를 지나는 직선으로 맞춘 기울기. 공이 멀리 간 점일수록 영향이 크다 */
export function rearSlope(tee: Point, points: readonly Point[]): number {
  let xy = 0, yy = 0;
  for (const p of points) {
    const right = p.x - tee.x;
    const up = tee.y - p.y;
    xy += right * up;
    yy += up * up;
  }
  return xy / yy;
}

export type LaunchVector = { speedMps: number; launchAngleDeg: number; directionDeg: number };

/**
 * 옆 카메라의 (속도, 발사각)과 뒤 카메라의 궤적을 합쳐 3차원 출발 벡터를 구한다.
 *
 * 공이 앞으로 d만큼 갔을 때 뒤 카메라 화면에서의 이동량은 (렌즈 높이 h, 티까지 거리 Z, 초점거리 f)
 *   오른쪽 = f·tan(방향)·d/(Z+d),  위쪽 = f·(h/Z + tan(옆 발사각))·d/(Z+d)
 * 이라서 둘을 나누면 f, d, 시각이 모두 사라진다. 그래서 두 폰의 시계를 맞출 필요가 없다.
 * 뒤 카메라가 수평이고 목표선 위에 있다고 가정한다.
 */
export function combineViews(sideSpeedMps: number, sideAngleDeg: number, rear: RearTrack): LaunchVector {
  const side = (sideAngleDeg * Math.PI) / 180;
  const forward = sideSpeedMps * Math.cos(side);
  const up = sideSpeedMps * Math.sin(side);
  const tanDirection = rear.slope * (rear.cameraRatio + Math.tan(side));
  const right = forward * tanDirection;
  const deg = 180 / Math.PI;
  return {
    speedMps: Math.hypot(forward, up, right),
    launchAngleDeg: Math.atan2(up, Math.hypot(forward, right)) * deg,
    directionDeg: Math.atan2(right, forward) * deg,
  };
}
