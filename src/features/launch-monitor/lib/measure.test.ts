import { describe, expect, it } from "vitest";
import { measureShot, type MeasureInput } from "./measure";

/** 정답을 아는 샷을 기울어진 카메라로 찍었을 때의 화면 좌표. 속도는 첫 점을 찍은 순간의 값이라 0번 프레임부터 찍는다 */
function shot(speed: number, deg: number, { tilt = 0, leftward = false, frames = [0, 1, 2, 3] } = {}): MeasureInput {
  const px = 400, a = (deg * Math.PI) / 180, th = (tilt * Math.PI) / 180, dir = leftward ? -1 : 1;
  const project = (x: number, y: number) => ({
    x: 640 + (x * Math.cos(th) + y * Math.sin(th)) * px,
    y: 500 + (x * Math.sin(th) - y * Math.cos(th)) * px,
  });
  return {
    reference: [project(0, -0.2), project(1, -0.2)],
    referenceLengthM: 1,
    levelByReference: true,
    spinRpm: 2700,
    timeOf: (f) => f / 240,
    balls: frames.map((frame) => {
      const t = frame / 240;
      return { ...project(dir * speed * Math.cos(a) * t, speed * Math.sin(a) * t - 4.905 * t * t), frame };
    }),
  };
}

describe("measureShot", () => {
  it.each([[62, 13, 0], [48, 20, 3], [35, 28, -4]])("%dm/s %d° (기울기 %d°)를 복원", (v, deg, tilt) => {
    const r = measureShot(shot(v, deg, { tilt }))!;
    expect(r.ballSpeedMps).toBeCloseTo(v, 4);
    expect(r.launchAngleDeg).toBeCloseTo(deg, 4);
    expect(r.warning).toBeNull();
  });

  it("왼쪽으로 치는 샷도 발사각은 양수", () => {
    expect(measureShot(shot(50, 15, { leftward: true }))!.launchAngleDeg).toBeCloseTo(15, 4);
  });

  it("기준점과 공을 찍은 순서에 영향받지 않음", () => {
    const s = shot(50, 15, { tilt: 5 });
    const r = measureShot({ ...s, reference: [...s.reference].reverse(), balls: [...s.balls].reverse() })!;
    expect(r.ballSpeedMps).toBeCloseTo(50, 4);
    expect(r.launchAngleDeg).toBeCloseTo(15, 4);
  });

  it("입력이 부족하면 null", () => {
    const s = shot(50, 15);
    expect(measureShot({ ...s, reference: s.reference.slice(0, 1) })).toBeNull();
    expect(measureShot({ ...s, balls: s.balls.slice(0, 1) })).toBeNull();
    expect(measureShot({ ...s, referenceLengthM: NaN })).toBeNull();
  });

  it("의심스러운 입력을 경고", () => {
    const s = shot(50, 15);
    expect(measureShot({ ...s, balls: s.balls.slice(0, 2) })!.warning).toBe("too-few-marks");
    const resting = { ...s.balls[0], frame: -3 }; // 임팩트 전에 멈춰 있는 공
    expect(measureShot({ ...s, balls: [resting, ...s.balls] })!.warning).toBe("inconsistent-marks");
    const wrongRate = measureShot({ ...s, timeOf: (f) => f / 1920 })!;
    expect(wrongRate.warning).toBe("implausible");
    expect(wrongRate.flight).toBeNull();
  });
});
