import { describe, expect, it } from "vitest";
import { BALL_DIAMETER_M } from "../lib/ballistics";
import { measureShot } from "../lib/measure";
import { detectShot, toVideoScale } from "./detect-shot";
import { renderScene, type SceneOptions } from "./test-scene";

async function analyze(o: SceneOptions, count = 220) {
  let reads = 0;
  const shot = await detectShot({ count, read: async (f) => (reads++, renderScene(o, f)) });
  if (!shot.ok) return { shot, reads, m: null };
  const { reference, balls } = toVideoScale(shot, 3);
  const m = measureShot({ reference, balls, referenceLengthM: BALL_DIAMETER_M, levelByReference: false, spinRpm: 2700, timeOf: (f) => f / o.fps })!;
  return { shot, reads, m };
}

describe("공 앞 근접 촬영 자동 인식", () => {
  it.each<[string, SceneOptions]>([
    ["어프로치 240fps", { speed: 14, angle: 32, fps: 240, span: 0.5, impact: 130.4 }],
    ["웨지 240fps", { speed: 28, angle: 30, fps: 240, span: 0.5, impact: 97.7 }],
    ["아이언 240fps 초광각", { speed: 48, angle: 18, fps: 240, span: 1, impact: 120.2 }],
    ["드라이버 240fps 초광각", { speed: 65, angle: 13, fps: 240, span: 1.1, impact: 140.6 }],
    ["드라이버 960fps", { speed: 65, angle: 13, fps: 960, span: 0.5, impact: 111.3 }],
    ["아이언 960fps", { speed: 45, angle: 18, fps: 960, span: 0.5, impact: 60.5 }],
    ["어프로치 960fps", { speed: 12, angle: 35, fps: 960, span: 0.45, impact: 60.5 }],
    ["왼쪽으로 치는 샷", { speed: 45, angle: 20, fps: 960, span: 0.5, impact: 90.1, leftward: true }],
    ["조명 깜빡임", { speed: 45, angle: 20, fps: 960, span: 0.5, impact: 90.1, flicker: 0.12 }],
    ["느린 셔터", { speed: 45, angle: 20, fps: 960, span: 0.5, impact: 90.1, shutter: 1 / 1000 }],
    ["밝은 배경", { speed: 30, angle: 25, fps: 240, span: 0.6, impact: 90.1, ground: 120 }],
    ["하얀 클럽", { speed: 45, angle: 15, fps: 960, span: 0.6, impact: 90.1, clubLevel: 215 }],
    ["세로 화면", { speed: 20, angle: 35, fps: 240, span: 0.4, impact: 90.1, width: 360, height: 640 }],
    ["2~3m 뒤에서", { speed: 60, angle: 14, fps: 240, span: 2.6, impact: 90.1 }],
  ])("%s", async (_, o) => {
    const { shot, m, reads } = await analyze(o);
    expect(shot.ok).toBe(true);
    if (!shot.ok || !m) return;
    expect(Math.abs(shot.impact - o.impact)).toBeLessThan(2.5);
    expect(Math.abs(m.ballSpeedMps / o.speed - 1)).toBeLessThan(0.04);
    expect(Math.abs(m.launchAngleDeg - o.angle)).toBeLessThan(1.5);
    expect(reads).toBeLessThan(120);
  });

  it("스윙 전에 손이나 클럽이 공을 가려도 임팩트를 찾는다", async () => {
    const { shot } = await analyze({ speed: 45, angle: 18, fps: 960, span: 0.5, impact: 150.5, cover: [60, 72] });
    expect(shot).toMatchObject({ ok: true });
    expect(Math.abs((shot as { impact: number }).impact - 151)).toBeLessThanOrEqual(1);
  });

  it("실패한 이유를 구분한다", async () => {
    const base = { speed: 65, angle: 13, fps: 240, span: 0.5, impact: 100.1 };
    expect((await analyze({ ...base, hit: false })).shot).toMatchObject({ ok: false, reason: "no-launch" });
    expect((await analyze({ ...base, speed: 60 })).shot).toMatchObject({ ok: false, reason: "one-mark" });
    const empty = await detectShot({ count: 50, read: async () => ({ width: 64, height: 36, data: new Uint8Array(64 * 36).fill(80) }) });
    expect(empty).toEqual({ ok: false, reason: "no-ball" });
  });
});
