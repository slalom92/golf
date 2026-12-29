import type { BallMark, Point } from "../types";
import { GRAVITY, simulateFlight, type Flight } from "./ballistics";

/** 사람이 화면을 찍을 때의 최소 오차(픽셀)로 가정하는 값 */
const CLICK_ERROR_PX = 1.5;
/** 이보다 크게 벗어나면 잘못 찍은 점이 있다고 본다 */
const MAX_RESIDUAL_PX = 6;

export type MeasureInput = {
  /** 기준 물체의 양 끝 */
  reference: readonly Point[];
  referenceLengthM: number;
  /** 기준 물체를 수평선으로 보고 카메라 기울기를 보정할지 */
  levelByReference: boolean;
  balls: readonly BallMark[];
  /** 프레임 번호 → 실제 시각(초) */
  timeOf: (frame: number) => number;
  spinRpm: number;
};

export type Warning = "implausible" | "too-few-marks" | "inconsistent-marks";

export type Measurement = {
  /** 속도와 각도는 첫 번째로 찍은 순간의 값 */
  ballSpeedMps: number;
  launchAngleDeg: number;
  speedErrorMps: number;
  angleErrorDeg: number;
  /** 골프 샷으로 볼 수 없는 값이면 null */
  flight: Flight | null;
  carryErrorM: number;
  warning: Warning | null;
};

const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;

/** 기준선 기울기를 -90°~90°로 정규화 (양 끝을 어느 순서로 찍어도 같게) */
function tiltOf([a, b]: readonly Point[]) {
  const t = Math.atan2(b.y - a.y, b.x - a.x);
  return t > Math.PI / 2 ? t - Math.PI : t < -Math.PI / 2 ? t + Math.PI : t;
}

export function measureShot(input: MeasureInput): Measurement | null {
  const { reference, referenceLengthM, balls, timeOf, spinRpm } = input;
  if (reference.length < 2 || balls.length < 2 || !(referenceLengthM > 0)) return null;
  const refPx = Math.hypot(reference[1].x - reference[0].x, reference[1].y - reference[0].y);
  if (refPx < 3) return null;

  const mPerPx = referenceLengthM / refPx;
  const tilt = input.levelByReference ? tiltOf(reference) : 0;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);

  const marks = [...balls].sort((a, b) => a.frame - b.frame);
  const n = marks.length;
  const t0 = timeOf(marks[0].frame);
  const t = marks.map((b) => timeOf(b.frame) - t0);
  const xs = marks.map((b) => (b.x * cos + b.y * sin) * mPerPx);
  // 화면 y는 아래로 증가하므로 뒤집고, 중력 낙하분을 더해 직선으로 만든다
  const ys = marks.map((b, i) => (b.x * sin - b.y * cos) * mPerPx + (GRAVITY / 2) * t[i] ** 2);

  const tMean = mean(t);
  const tVar = t.reduce((p, q) => p + (q - tMean) ** 2, 0);
  if (!(tVar > 0)) return null;
  const fit = (a: number[]) => {
    const m = mean(a);
    const slope = a.reduce((p, q, i) => p + (q - m) * (t[i] - tMean), 0) / tVar;
    return { slope, residuals: a.map((q, i) => q - m - slope * (t[i] - tMean)) };
  };
  const fx = fit(xs);
  const fy = fit(ys);

  const speed = Math.hypot(fx.slope, fy.slope);
  const angle = (Math.atan2(fy.slope, Math.abs(fx.slope)) * 180) / Math.PI;

  const squared = [...fx.residuals, ...fy.residuals].reduce((p, q) => p + q * q, 0);
  const residualPx = n > 2 ? Math.sqrt(squared / (2 * n - 4)) / mPerPx : 0;
  const slopeError = (Math.max(residualPx, CLICK_ERROR_PX) * mPerPx) / Math.sqrt(tVar);
  const scaleError = (speed * CLICK_ERROR_PX * Math.SQRT2) / refPx;
  const speedError = Math.hypot(slopeError, scaleError);
  const angleError = (Math.atan2(slopeError, speed) * 180) / Math.PI;

  const plausible = speed > 3 && speed < 110 && angle > -10 && angle < 75;
  let flight: Flight | null = null;
  let carryError = 0;
  if (plausible) {
    const fly = (v: number, a: number, s: number) =>
      simulateFlight(Math.max(v, 1), Math.max(a, 0), Math.max(s, 0));
    const spread = (a: Flight, b: Flight) => Math.abs(a.carryM - b.carryM) / 2;
    flight = fly(speed, angle, spinRpm);
    carryError = Math.hypot(
      spread(fly(speed + speedError, angle, spinRpm), fly(speed - speedError, angle, spinRpm)),
      spread(fly(speed, angle + angleError, spinRpm), fly(speed, angle - angleError, spinRpm)),
      spread(fly(speed, angle, spinRpm * 1.2), fly(speed, angle, spinRpm * 0.8)),
    );
  }

  return {
    ballSpeedMps: speed,
    launchAngleDeg: angle,
    speedErrorMps: speedError,
    angleErrorDeg: angleError,
    flight,
    carryErrorM: carryError,
    warning: !plausible ? "implausible"
      : n < 3 ? "too-few-marks"
      : residualPx > MAX_RESIDUAL_PX ? "inconsistent-marks"
      : null,
  };
}
