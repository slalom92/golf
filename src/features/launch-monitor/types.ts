export type Point = { x: number; y: number };

/** 특정 프레임에서 사용자가 찍은 공의 중심(영상 픽셀 좌표) */
export type BallMark = Point & { frame: number };

export type ReferenceKind = "stick" | "ball";

export type ClubId =
  | "driver" | "wood3" | "hybrid5" | "iron5" | "iron6"
  | "iron7" | "iron8" | "iron9" | "pw" | "sw";

/** 저장되는 샷. 단위는 항상 SI이고, 표시할 때만 변환한다. */
export type Shot = {
  id: string;
  createdAt: string; // ISO 8601
  club: ClubId;
  ballSpeedMps: number;
  launchAngleDeg: number;
  carryM: number;
  /** 목표선 기준 출발 방향. 오른쪽이 양수. 뒤 카메라가 있을 때만 잰다 */
  directionDeg?: number;
  /** 측정값이 아니라 계산에 쓴 가정값 */
  assumedSpinRpm: number;
};

export type NewShot = Omit<Shot, "id" | "createdAt">;
