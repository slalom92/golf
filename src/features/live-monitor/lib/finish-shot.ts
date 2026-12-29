import { simulateFlight, type Measurement } from "@/features/launch-monitor";
import { combineViews, type RearTrack } from "./direction";

export type LiveShot = { measurement: Measurement; directionDeg: number | null };

/** 옆 결과에 뒤 결과를 반영해 최종 값을 만든다 */
export function finishShot(side: Measurement, rear: RearTrack | null, spinRpm: number): LiveShot {
  if (!rear) return { measurement: side, directionDeg: null };
  const v = combineViews(side.ballSpeedMps, side.launchAngleDeg, rear);
  if (Math.abs(v.directionDeg) > 35) return { measurement: side, directionDeg: null }; // 잘못 잡은 궤적
  return {
    directionDeg: v.directionDeg,
    measurement: {
      ...side,
      ballSpeedMps: v.speedMps,
      launchAngleDeg: v.launchAngleDeg,
      flight: side.flight && simulateFlight(v.speedMps, Math.max(v.launchAngleDeg, 0), spinRpm),
    },
  };
}
