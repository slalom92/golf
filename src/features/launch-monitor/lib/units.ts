export type UnitSystem = "metric" | "imperial";

export const MPS_PER_MPH = 0.44704;
export const M_PER_YARD = 0.9144;

export const speedUnit = (u: UnitSystem) => (u === "imperial" ? "mph" : "m/s");
export const distanceUnit = (u: UnitSystem) => (u === "imperial" ? "yd" : "m");
/** 목표선 기준 출발 방향. 오른쪽이 양수 */
export function formatDirection(deg: number) {
  const size = Math.abs(deg).toFixed(1);
  return size === "0.0" ? "정면" : `${deg > 0 ? "오른쪽" : "왼쪽"} ${size}°`;
}
export const toSpeed = (mps: number, u: UnitSystem) => (u === "imperial" ? mps / MPS_PER_MPH : mps);
export const toDistance = (m: number, u: UnitSystem) => (u === "imperial" ? m / M_PER_YARD : m);
