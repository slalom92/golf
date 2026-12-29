import { expect, it } from "vitest";
import { cleanCode, newCode, parseRearMessage } from "./phone-link";

it("다른 폰에서 온 값은 형식과 범위를 확인한다", () => {
  const track = { type: "track", slope: 0.2, cameraRatio: 0.1, points: 4 };
  expect(parseRearMessage({ ...track, extra: 1 })).toEqual(track);
  expect(parseRearMessage({ type: "ready", ready: true })).toEqual({ type: "ready", ready: true });
  for (const bad of [null, "x", { type: "ready" }, { ...track, slope: NaN }, { ...track, slope: "1" }, { ...track, cameraRatio: 99 }]) {
    expect(parseRearMessage(bad)).toBeNull();
  }
});

it("코드는 6자리이고 입력할 때 공백과 소문자를 정리한다", () => {
  const code = newCode();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  expect(cleanCode(` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`)).toBe(code);
});
