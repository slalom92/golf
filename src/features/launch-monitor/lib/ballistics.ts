/**
 * 골프공 탄도 계산 (바람 없음, 평지, 해수면).
 * 항력, 양력 계수는 투어 평균 캐리와 최고점에 맞춰 보정한 값이다. ballistics.test.ts 참고.
 */
export const BALL_DIAMETER_M = 0.04267;
export const GRAVITY = 9.81;

const BALL_MASS_KG = 0.04593;
const AIR_DENSITY = 1.225;
const RADIUS = BALL_DIAMETER_M / 2;
const DRAG_FACTOR = (0.5 * AIR_DENSITY * Math.PI * RADIUS ** 2) / BALL_MASS_KG;
const SPIN_DECAY_S = 25;
const STEP_S = 0.01;
const MAX_FLIGHT_S = 20;

export type Flight = {
  carryM: number;
  apexM: number;
  timeS: number;
  /** [수평 거리, 높이] (m) */
  path: [number, number][];
};

export function simulateFlight(speedMps: number, launchDeg: number, spinRpm: number): Flight {
  const angle = (launchDeg * Math.PI) / 180;
  const spin0 = (spinRpm * Math.PI) / 30;
  const h = STEP_S;
  let x = 0, y = 0, t = 0, apexM = 0;
  let vx = speedMps * Math.cos(angle);
  let vy = speedMps * Math.sin(angle);
  const path: [number, number][] = [[0, 0]];

  const accel = (vx: number, vy: number, t: number): [number, number] => {
    const speed = Math.hypot(vx, vy) || 1e-6;
    const ratio = (RADIUS * spin0 * Math.exp(-t / SPIN_DECAY_S)) / speed;
    const cd = 0.2143 + 0.2798 * Math.min(ratio, 1);
    const cl = Math.min(0.4428 * ratio ** 0.4036, 0.4);
    const k = DRAG_FACTOR * speed;
    return [-k * (cd * vx + cl * vy), -GRAVITY - k * (cd * vy - cl * vx)];
  };

  // 중점법(RK2)
  while (t < MAX_FLIGHT_S) {
    const [ax, ay] = accel(vx, vy, t);
    const mx = vx + (ax * h) / 2;
    const my = vy + (ay * h) / 2;
    const [bx, by] = accel(mx, my, t + h / 2);
    const nx = x + mx * h;
    const ny = y + my * h;
    vx += bx * h;
    vy += by * h;
    t += h;
    if (ny < 0) {
      x += (nx - x) * (y / (y - ny));
      path.push([x, 0]);
      break;
    }
    x = nx;
    y = ny;
    apexM = Math.max(apexM, y);
    path.push([x, y]);
  }
  return { carryM: x, apexM, timeS: t, path };
}
