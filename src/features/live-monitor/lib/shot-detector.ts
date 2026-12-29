import { findBlobsAround, type DetectorView } from "./views";
import { isBallThere, locateBall, type GrayFrame, type RestingBall } from "./frame";
import type { Point } from "@/features/launch-monitor";

const BUFFER_S = 0.9;
/** 공이 이만큼 가만히 있어야 준비 완료 */
const SETTLE_S = 0.7;
/** 공이 이만큼 계속 안 보이면 친 것으로 본다 (클럽이 잠깐 가린 경우와 구분) */
const GONE_S = 0.2;
const BEFORE_FRAMES = 2;

export type DetectorPhase = "waiting" | "armed";

export type DetectedShot<T> = { track: T; fps: number };

type Handlers<T> = {
  onPhase: (phase: DetectorPhase) => void;
  onShot: (shot: DetectedShot<T>) => void;
  /** 공은 사라졌지만 날아가는 궤적을 찾지 못함 */
  onMiss: () => void;
};

/** 프레임을 계속 받아 티의 공이 사라지는 순간을 찾고, 그 앞뒤 프레임에서 궤적을 구한다 */
export class ShotDetector<T> {
  private frames: GrayFrame[] = [];
  private phase: DetectorPhase = "waiting";
  private ball: RestingBall | null = null;
  private settledSince = 0;
  private lastSeen = 0;

  constructor(
    private readonly view: DetectorView<T>,
    private readonly tee: Point,
    private readonly searchRadius: number,
    private readonly on: Handlers<T>,
  ) {}

  push(frame: GrayFrame) {
    const previous = this.frames.at(-1);
    if (previous && (frame.time <= previous.time || frame.width !== previous.width)) {
      if (frame.time === previous.time) return;
      this.reset(); // 카메라가 다시 시작됨
    }
    this.frames.push(frame);
    while (frame.time - this.frames[0].time > BUFFER_S) this.frames.shift();
    if (this.phase === "waiting") this.settle(frame);
    else this.watch(frame);
  }

  private reset() {
    this.frames = [];
    this.ball = null;
    this.setPhase("waiting");
  }

  private setPhase(phase: DetectorPhase) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.on.onPhase(phase);
  }

  private settle(frame: GrayFrame) {
    const found = locateBall(frame, this.tee, this.searchRadius);
    const moved = !found || !this.ball || Math.hypot(found.x - this.ball.x, found.y - this.ball.y) > 1.5;
    if (moved) {
      this.ball = found;
      this.settledSince = frame.time;
    } else if (frame.time - this.settledSince >= SETTLE_S) {
      this.ball = found;
      this.lastSeen = frame.time;
      this.setPhase("armed");
    }
  }

  private watch(frame: GrayFrame) {
    const ball = this.ball!;
    if (isBallThere(frame, ball)) {
      this.lastSeen = frame.time;
      return;
    }
    if (frame.time - this.lastSeen < GONE_S) return;

    const frames = this.frames;
    const last = frames.findIndex((f) => f.time === this.lastSeen);
    const lastSeen = this.lastSeen;
    this.ball = null;
    this.setPhase("waiting");
    if (last < 0) return this.on.onMiss(); // 카메라가 멈췄다 돌아옴

    const from = Math.max(1, last - BEFORE_FRAMES);
    const candidates = findBlobsAround(frames, from, this.view.maxArea(ball));
    const track = this.view.find(candidates, { ball, lastSeen, firstGone: frames[last + 1].time, frame });
    if (!track) return this.on.onMiss();
    const span = frames[frames.length - 1].time - frames[0].time;
    this.on.onShot({ track, fps: (frames.length - 1) / span });
  }
}
