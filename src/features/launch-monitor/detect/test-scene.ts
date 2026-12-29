import type { GrayImage } from "./image";

/** 정답을 아는 근접 샷 장면. 그늘진 공, 매트 무늬, 따라오는 클럽, 움직임 번짐, 잡음, 조명 깜빡임이 들어 있다 */
export type SceneOptions = {
  speed: number;
  angle: number;
  fps: number;
  /** 화면 가로 폭(m). 공 앞 40cm의 기본 렌즈가 약 0.5 */
  span: number;
  impact: number;
  shutter?: number;
  leftward?: boolean;
  /** 이 프레임 구간에는 손이나 클럽이 공을 가린다 */
  cover?: [number, number];
  hit?: boolean;
  width?: number;
  height?: number;
  /** 배경 밝기 */
  ground?: number;
  clubLevel?: number;
  flicker?: number;
};

export function restOf(o: SceneOptions) {
  const width = o.width ?? 640, height = o.height ?? 360, px = width / o.span;
  return { x: o.leftward ? width * 0.84 : width * 0.16, y: height * 0.74, r: 0.021335 * px, px, width, height };
}

const wave = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export function renderScene(o: SceneOptions, frame: number): GrayImage {
  const { x: rx, y: ry, r, px, width, height } = restOf(o);
  const dir = o.leftward ? -1 : 1;
  const shutter = o.shutter ?? 1 / 2000;
  const t0 = (frame - o.impact) / o.fps;
  const ground = o.ground ?? 70;
  const samples = 9;
  const light = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const mat = y > ry + r ? 18 * wave(((x / 3) | 0) * 57 + ((y / 3) | 0) * 131) : 8 * Math.sin(x / 90) + y / 20;
      light[y * width + x] = ground + mat;
    }
  }
  const paint = (cx: number, cy: number, half: number, level: (dx: number, dy: number) => number | null, weight: number, base: Float32Array) => {
    for (let y = Math.max(0, Math.floor(cy - half)); y <= Math.min(height - 1, cy + half); y++) {
      for (let x = Math.max(0, Math.floor(cx - half)); x <= Math.min(width - 1, cx + half); x++) {
        const v = level(x - cx, y - cy);
        if (v !== null) light[y * width + x] += (v - base[y * width + x]) * weight;
      }
    }
  };
  const base = light.slice();
  const ballLevel = (dx: number, dy: number) => {
    const d = Math.hypot(dx, dy) / r;
    if (d > 1) return null;
    return 225 - 70 * Math.max(0, dy / r) ** 1.5 - 14 * wave(((dx / 4) | 0) * 17 + ((dy / 4) | 0) * 31); // 아래쪽 그늘과 딤플
  };
  const club = (dx: number, dy: number) => (Math.abs(dx) < 0.012 * px && Math.abs(dy) < 0.028 * px ? o.clubLevel ?? 165 : null);
  for (let k = 0; k < samples; k++) {
    const t = t0 + (k / (samples - 1) - 0.5) * shutter;
    // 클럽은 임팩트까지 공 뒤에서 다가와 0.7배 속도로 따라간다
    const clubV = o.speed * 0.7;
    if (o.hit !== false && Math.abs(t) < 0.08) {
      paint(rx + dir * (clubV * t * px - r - 0.012 * px), ry - 0.005 * px - Math.min(1, (clubV * t) ** 2) * 0.3 * px, 0.03 * px, club, 1 / samples, base);
    }
    const flying = o.hit !== false && t > 0;
    const a = (o.angle * Math.PI) / 180;
    const bx = flying ? rx + dir * o.speed * Math.cos(a) * t * px : rx;
    const by = flying ? ry - (o.speed * Math.sin(a) * t - 4.905 * t * t) * px : ry;
    if (Math.abs(bx) < width * 3) paint(bx, by, r + 1, ballLevel, 1 / samples, base);
  }
  if (o.cover && frame >= o.cover[0] && frame < o.cover[1]) paint(rx, ry, r * 3, () => 110, 1, light.slice());
  const gain = 1 + (o.flicker ?? 0) * Math.sin(frame * 1.7);
  const data = new Uint8Array(width * height);
  let s = frame * 7919 + 13;
  for (let i = 0; i < data.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    data[i] = Math.max(0, Math.min(255, light[i] * gain + ((s >> 16) % 9) - 4));
  }
  return { width, height, data };
}
