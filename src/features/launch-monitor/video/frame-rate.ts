export const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

const STANDARD_FPS = [24, 25, 30, 50, 60, 100, 120, 240, 480, 960];

/**
 * 연속 프레임 시각으로 fps를 추정한다.
 * WebM 시각은 1ms로 반올림되므로 중앙값이 아니라 평균을 쓰고 표준 속도에 맞춘다.
 */
export function estimateFps(times: number[]): number {
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 5e-4);
  if (!gaps.length) return 30;
  const mid = median(gaps);
  const usual = gaps.filter((g) => g > mid * 0.5 && g < mid * 1.5); // 건너뛴 프레임 제외
  const fps = usual.length / usual.reduce((p, q) => p + q, 0);
  return STANDARD_FPS.find((s) => Math.abs(fps / s - 1) < 0.03) ?? fps;
}
