/** 프레임 단위로 그릴 수 있는 영상. 실제 파일과 예시 샷이 같은 형태를 따른다. */
export interface FrameSource {
  readonly isSample: boolean;
  readonly width: number;
  readonly height: number;
  /** 파일에 기록된 프레임별 시각(초) */
  readonly times: readonly number[];
  readonly fps: number;
  draw(ctx: CanvasRenderingContext2D, frame: number): Promise<void>;
  dispose(): void;
}
