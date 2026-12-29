/** 프레임 단위로 그릴 수 있는 영상. 실제 파일과 예시 샷이 같은 형태를 따른다. */
export interface FrameSource {
  readonly isSample: boolean;
  readonly width: number;
  readonly height: number;
  /** 파일에 기록된 프레임별 시각(초) */
  readonly times: readonly number[];
  readonly fps: number;
  /** 파일에 적힌 촬영 속도. 느리게 늘려 저장한 슬로모션이면 fps보다 크다 */
  readonly captureFps?: number | null;
  draw(ctx: CanvasRenderingContext2D, frame: number): Promise<void>;
  dispose(): void;
}
