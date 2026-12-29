import { expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";
import { parseShots } from "./shot-repository";

it("손상된 설정은 기본값으로 채운다", () => {
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(parseSettings({ club: "putter", stickLengthCm: "90", units: 3 })).toEqual({ ...DEFAULT_SETTINGS, stickLengthCm: "90" });
});

it("형식이 맞는 샷만 읽는다", () => {
  const ok = { id: "a", createdAt: "2026-12-29T00:00:00.000Z", club: "iron7", ballSpeedMps: 50, launchAngleDeg: 17, carryM: 140, assumedSpinRpm: 7100 };
  expect(parseShots([ok, { ...ok, carryM: null }, { ...ok, createdAt: "?" }, null])).toEqual([ok]);
  expect(parseShots("x")).toEqual([]);
});
