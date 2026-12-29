import type { FrameSource } from "./frame-source";

export type PlayerState = {
  /** 화면에 실제로 그려진 프레임 */
  frame: number;
  /** 이동하려는 프레임 */
  target: number;
  busy: boolean;
  failed: boolean;
};

/**
 * 프레임 이동을 순서대로 처리하고 결과를 buffer에 보관한다.
 * 이동 중에 새 요청이 오면 마지막 요청만 처리한다. useSyncExternalStore로 구독한다.
 */
export class FramePlayer {
  readonly buffer = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly listeners = new Set<() => void>();
  private state: PlayerState = { frame: 0, target: 0, busy: false, failed: false };

  constructor(readonly source: FrameSource, readonly startFrame = 0) {
    this.buffer.width = source.width;
    this.buffer.height = source.height;
    this.ctx = this.buffer.getContext("2d")!;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  private update(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  seek = async (frame: number) => {
    const target = Math.max(0, Math.min(this.source.times.length - 1, Math.round(frame)));
    const running = this.state.busy;
    this.update({ target, busy: true, failed: false });
    if (running) return;
    try {
      let drawn: number;
      do {
        drawn = this.state.target;
        await this.source.draw(this.ctx, drawn);
        // buffer와 frame은 항상 함께 바뀌어야 이동 중에 찍어도 번호가 맞는다
        this.update({ frame: drawn });
      } while (drawn !== this.state.target);
      this.update({ busy: false });
    } catch {
      this.update({ target: this.state.frame, busy: false, failed: true });
    }
  };

  /** 연속 클릭이 누락되지 않도록 화면 프레임이 아니라 목표 프레임을 기준으로 이동 */
  step = (delta: number) => this.seek(this.state.target + delta);
}
