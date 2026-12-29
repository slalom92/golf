export type UnitSystem = "metric" | "imperial";

export const MPS_PER_MPH = 0.44704;
export const M_PER_YARD = 0.9144;

export const speedUnit = (u: UnitSystem) => (u === "imperial" ? "mph" : "m/s");
export const distanceUnit = (u: UnitSystem) => (u === "imperial" ? "yd" : "m");
export const toSpeed = (mps: number, u: UnitSystem) => (u === "imperial" ? mps / MPS_PER_MPH : mps);
export const toDistance = (m: number, u: UnitSystem) => (u === "imperial" ? m / M_PER_YARD : m);
