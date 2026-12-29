import type { BallMark, Point } from "../types";
import { ballSeenOnce, findFlightTrack, type FlightTrack, type FrameRegions } from "./flight-track";
import { findRegions, findRoundObjects, hasBall, patchOf, type BallPatch, type Circle, type GrayImage } from "./image";

export type ShotReader = {
  count: number;
  read(frame: number): Promise<GrayImage>;
};

export type DetectedShot = {
  ok: true;
  /** 쉬고 있는 공. 지름이 거리의 기준이 된다 */
  rest: Circle;
  /** 공이 떠난 뒤 첫 프레임 */
  impact: number;
  marks: BallMark[];
};

/** no-ball: 공을 못 찾음, no-launch: 공이 떠나지 않음, one-mark: 한 번만 찍힘, no-track: 떠났지만 궤적을 못 찾음 */
export type DetectFailure = { ok: false; reason: "no-ball" | "no-launch" | "one-mark" | "no-track"; impact?: number };

/** 영상 전체에서 고르게 살펴볼 프레임 수. 여기서 공과 임팩트 구간을 찾고 그 사이만 자세히 본다 */
const SURVEY = 24;
const MAX_ATTEMPTS = 8;
const CHUNK = 6;
const MAX_FLIGHT_FRAMES = 48;

type Attempt = { ball: BallPatch; present: number; absent: number };

export async function detectShot(reader: ShotReader, onProgress: (ratio: number) => void = () => {}): Promise<DetectedShot | DetectFailure> {
  const last = reader.count - 1;
  const survey: { frame: number; image: GrayImage }[] = [];
  const picks = [...new Set(Array.from({ length: SURVEY }, (_, i) => Math.round((last * i) / (SURVEY - 1))))];
  for (const frame of picks) {
    survey.push({ frame, image: await reader.read(frame) });
    onProgress((survey.length / picks.length) * 0.5);
  }

  const { balls, attempts } = findDepartures(survey);
  if (!balls) return { ok: false, reason: "no-ball" };
  let failure: DetectFailure = { ok: false, reason: "no-launch" };
  for (const attempt of attempts.slice(0, MAX_ATTEMPTS)) {
    const lastSeen = await findImpact(reader, attempt);
    onProgress(0.6);
    if (lastSeen === null) continue;
    const result = await followFlight(reader, attempt.ball.circle, lastSeen, (r) => onProgress(0.6 + r * 0.4));
    if (result.ok) return result;
    if (failure.reason !== "one-mark") failure = result;
  }
  return failure;
}

/** 여러 프레임에 같은 자리에 있다가 사라지는 공을 모두 찾는다 */
function findDepartures(survey: { frame: number; image: GrayImage }[]) {
  const seen: { ball: BallPatch; at: boolean[]; count: number }[] = [];
  survey.forEach(({ image }, k) => {
    for (const circle of findRoundObjects(image)) {
      const known = seen.some((s) => s.at[k] && Math.hypot(s.ball.circle.x - circle.x, s.ball.circle.y - circle.y) < circle.r * 0.4);
      if (known) continue;
      const ball = patchOf(image, circle);
      if (ball.contrast < 15) continue;
      const at = survey.map((s) => hasBall(s.image, ball));
      seen.push({ ball, at, count: at.filter(Boolean).length });
    }
  });
  // 오래 머문 것일수록 티 위의 공일 가능성이 높다
  seen.sort((a, b) => b.count - a.count);
  const attempts: Attempt[] = [];
  for (const { ball, at } of seen) {
    for (let k = at.length - 2; k >= 0; k--) {
      if (at[k] && !at[k + 1]) attempts.push({ ball, present: survey[k].frame, absent: survey[k + 1].frame });
    }
  }
  return { balls: seen.length, attempts };
}

/** 공이 제자리에 있던 마지막 프레임을 이분 탐색으로 찾는다 */
async function findImpact(reader: ShotReader, { ball, present, absent }: Attempt): Promise<number | null> {
  let lo = present, hi = absent;
  for (let retry = 0; retry < 4; retry++) {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (hasBall(await reader.read(mid), ball)) lo = mid;
      else hi = mid;
    }
    // 클럽이나 손이 잠깐 가린 것이면 곧 다시 보인다. 그 뒤에서 다시 찾는다
    let back = -1;
    for (const d of [2, 5, 10, 20]) {
      const f = lo + 1 + d;
      if (f < absent && hasBall(await reader.read(f), ball)) back = f;
    }
    if (back < 0) return lo;
    lo = back;
    hi = absent;
  }
  return null;
}

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));

/** 임팩트 앞뒤 프레임의 픽셀별 중앙값. 지나가는 공과 클럽은 사라지고 배경만 남는다 */
async function backgroundAround(reader: ShotReader, lastSeen: number): Promise<GrayImage> {
  const max = reader.count - 1;
  const at = [-24, -12, 30, 45, 60].map((d) => clamp(lastSeen + d, max));
  const images: GrayImage[] = [];
  for (const f of at) images.push(await reader.read(f));
  const { width, height } = images[0];
  const data = new Uint8Array(width * height);
  const v = [0, 0, 0, 0, 0];
  for (let i = 0; i < data.length; i++) {
    for (let k = 0; k < 5; k++) v[k] = images[k].data[i];
    v.sort((a, b) => a - b);
    data[i] = v[2];
  }
  return { width, height, data };
}

const brightness = (f: GrayImage) => {
  let sum = 0;
  for (let i = 0; i < f.data.length; i += 7) sum += f.data[i];
  return sum || 1;
};

/** 배경보다 밝아진 부분을 덩어리로 묶는다 */
function brighterRegions(f: GrayImage, background: GrayImage, contrast: number, minArea: number) {
  const gain = brightness(background) / brightness(f); // 조명 깜빡임 보정
  const on = new Uint8Array(f.data.length);
  const threshold = Math.max(12, contrast * 0.22);
  for (let i = 0; i < on.length; i++) on[i] = f.data[i] * gain - background.data[i] > threshold ? 1 : 0;
  return findRegions(on, f.width, f.height, minArea);
}

async function followFlight(reader: ShotReader, rest: Circle, lastSeen: number, onProgress: (ratio: number) => void): Promise<DetectedShot | DetectFailure> {
  const impact = lastSeen + 1;
  const background = await backgroundAround(reader, lastSeen);
  const { width, height } = background;
  const before = await reader.read(lastSeen);
  const contrast = patchOf(before, rest).contrast;
  const minArea = rest.r * rest.r * 1.5;
  const frames: FrameRegions[] = [];
  const end = Math.min(reader.count, impact + MAX_FLIGHT_FRAMES);
  let track: FlightTrack | null = null;

  for (let from = impact; from < end; from += CHUNK) {
    for (let frame = from; frame < Math.min(end, from + CHUNK); frame++) {
      frames.push({ frame, regions: brighterRegions(await reader.read(frame), background, contrast, minArea) });
    }
    onProgress((frames.length / MAX_FLIGHT_FRAMES) * 0.9);
    track = findFlightTrack({ frames, rest, lastSeen, width, height });
    if (!track) continue;
    const t = frames[frames.length - 1].frame - track.launch;
    const x = rest.x + track.vx * t, y = rest.y + track.vy * t;
    if (x < 0 || y < 0 || x > width || y > height) break; // 화면을 벗어났으니 더 볼 필요가 없다
  }
  if (ballSeenOnce({ frames, rest, lastSeen, width, height, track })) return { ok: false, reason: "one-mark", impact };
  if (track) return { ok: true, rest, impact: Math.max(0, Math.floor(track.launch) + 1), marks: track.marks };
  return { ok: false, reason: "no-track", impact };
}

/** 분석용으로 줄인 좌표를 영상 좌표로 되돌린다 */
export function toVideoScale(shot: DetectedShot, scale: number): { reference: Point[]; balls: BallMark[]; impact: number } {
  // 픽셀 한가운데가 .5이므로 반 픽셀을 더해 늘린다
  const up = (v: number) => (v + 0.5) * scale;
  const { x, y, r } = shot.rest;
  return {
    reference: [{ x: up(x - r), y: up(y) }, { x: up(x + r), y: up(y) }],
    balls: shot.marks.map((m) => ({ x: up(m.x), y: up(m.y), frame: m.frame })),
    impact: shot.impact,
  };
}
