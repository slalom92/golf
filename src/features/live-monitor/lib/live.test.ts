import { describe, expect, it, vi } from "vitest";
import { measureShot, type Point } from "@/features/launch-monitor";
import { combineViews } from "./direction";
import type { GrayFrame } from "./frame";
import { ShotDetector, type DetectorPhase } from "./shot-detector";
import { ShotPairer } from "./shot-pairer";
import { rearView, sideView, type DetectorView } from "./views";

const W = 640, H = 360, FPS = 60;
const rad = (d: number) => (d * Math.PI) / 180;

/** 잡음과 휘두르는 클럽이 있는 장면을 그린다. ballAt이 null이면 공이 화면 밖 */
function scene(time: number, balls: { p: Point; r: number; level: number }[], swing: number | null, seed: number): GrayFrame {
  const data = new Uint8Array(W * H);
  let s = seed * 7919 + 13;
  for (let i = 0; i < data.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    data[i] = 70 + ((i / W) | 0) / 12 + ((s >> 16) % 7);
  }
  const disc = (cx: number, cy: number, r: number, level: number) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++)
        if (Math.hypot(x - cx, y - cy) <= r) data[y * W + x] = level;
  };
  if (swing !== null) for (let k = 0; k < 14; k++) disc(110 + Math.sin(swing) * (190 - k * 12), 90 + Math.cos(swing) * (190 - k * 12), 4, 150);
  balls.forEach((b) => disc(b.p.x, b.p.y, b.r, b.level));
  return { time, width: W, height: H, data };
}

function run<T>(view: DetectorView<T>, tee: Point, at: (t: number) => { p: Point; r: number } | null, o = { hit: true, phase: 0.4 }) {
  const shots: { track: T; fps: number }[] = [], phases: DetectorPhase[] = [];
  let misses = 0;
  const d = new ShotDetector(view, tee, 24, { onShot: (s) => shots.push(s), onPhase: (p) => phases.push(p), onMiss: () => misses++ });
  const impact = 1.5 + o.phase / FPS;
  for (let i = 0; i < 130; i++) {
    const t = i / FPS;
    const ball = !o.hit || t < impact ? { p: tee, r: 4.6 } : at(t - impact);
    const swing = t > 1.2 && t < 1.9 ? (t - impact) * 14 : null;
    d.push(scene(t, ball ? [{ ...ball, level: 215 }] : [], swing, i));
  }
  return { shots, phases, misses };
}

const PX = 210; // 1m당 픽셀 (화면 폭 약 3m)
const TEE = { x: 110, y: 285 };
const side = (v: number, deg: number) => (t: number) => ({
  p: { x: TEE.x + v * Math.cos(rad(deg)) * t * PX, y: TEE.y - (v * Math.sin(rad(deg)) * t - 4.905 * t * t) * PX }, r: 4.6,
});

const F = 512, Z = 3, CAM_H = 0.3;
const rear = (v: number, deg: number, dir: number) => {
  const project = (x: number, y: number, z: number) => ({ p: { x: 320 + (F * x) / (Z + z), y: 180 + (F * (CAM_H - y)) / (Z + z) }, r: (F * 0.0213) / (Z + z) });
  const f = v * Math.cos(rad(deg));
  return { tee: project(0, 0, 0).p, at: (t: number) => project(f * Math.sin(rad(dir)) * t, v * Math.sin(rad(deg)) * t - 4.905 * t * t, f * Math.cos(rad(dir)) * t) };
};

describe("옆 카메라 자동 감지", () => {
  it.each([[62, 13, 0.4], [62, 13, 0.9], [48, 20, 0.1], [35, 28, 0.6]])("60fps에서 %dm/s %d° (임팩트 위상 %d)", (v, deg, phase) => {
    const r = run(sideView(PX), TEE, side(v, deg), { hit: true, phase });
    expect(r.phases).toEqual(["armed", "waiting"]);
    expect(r.shots).toHaveLength(1);
    const { marks, times } = r.shots[0].track;
    const timeOf = (f: number) => times[marks.findIndex((m) => m.frame === f)];
    const m = measureShot({
      reference: [{ x: 100, y: 300 }, { x: 100 + PX, y: 300 }], referenceLengthM: 1, levelByReference: true, balls: marks, timeOf, spinRpm: 2700,
    })!;
    expect(Math.abs(m.ballSpeedMps / v - 1)).toBeLessThan(0.03);
    expect(Math.abs(m.launchAngleDeg - deg)).toBeLessThan(1.5);
  });

  it("공을 치지 않은 연습 스윙은 무시한다", () => {
    const r = run(sideView(PX), TEE, side(1, 1), { hit: false, phase: 0 });
    expect(r).toMatchObject({ shots: [], misses: 0, phases: ["armed"] });
  });

  it("손으로 공을 집으면 샷으로 기록하지 않는다", () => {
    const r = run(sideView(PX), TEE, () => null);
    expect(r).toMatchObject({ shots: [], misses: 1 });
  });
});

describe("뒤 카메라와 방향", () => {
  it.each([[62, 13, 5], [62, 13, -3], [48, 20, 0], [40, 24, -8]])("%dm/s %d° 방향 %d°를 복원", (v, deg, dir) => {
    const cam = rear(v, deg, dir);
    const r = run(rearView, cam.tee, cam.at);
    expect(r.shots).toHaveLength(1);
    // 옆 카메라에는 목표 방향 성분만 보인다
    const forward = v * Math.cos(rad(deg)) * Math.cos(rad(dir)), up = v * Math.sin(rad(deg));
    const out = combineViews(Math.hypot(forward, up), (Math.atan2(up, forward) * 180) / Math.PI,
      { slope: r.shots[0].track.slope, cameraRatio: CAM_H / Z, points: 3 });
    expect(Math.abs(out.directionDeg - dir)).toBeLessThan(0.8);
    expect(Math.abs(out.speedMps / v - 1)).toBeLessThan(0.01);
    expect(Math.abs(out.launchAngleDeg - deg)).toBeLessThan(0.3);
  });
});

describe("ShotPairer", () => {
  it("도착 순서와 상관없이 묶고, 늦으면 옆 결과만 확정한다", () => {
    vi.useFakeTimers();
    const out: unknown[] = [];
    const p = new ShotPairer<string, string>((s, r) => out.push([s, r]), 1500);
    p.addSide("s1", true); p.addRear("r1");
    p.addRear("r2"); p.addSide("s2", true);
    p.addSide("s3", true); vi.advanceTimersByTime(1600);
    p.addRear("old"); vi.advanceTimersByTime(5000); p.addSide("s4", false);
    expect(out).toEqual([["s1", "r1"], ["s2", "r2"], ["s3", null], ["s4", null]]);
    vi.useRealTimers();
  });
});
