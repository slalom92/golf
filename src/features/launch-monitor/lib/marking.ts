import type { BallMark, Point } from "../types";

export type MarkMode = "reference" | "ball";

type Snapshot = Pick<MarkingState, "mode" | "reference" | "balls" | "byBall"> & { frame: number };

export type MarkingState = {
  mode: MarkMode;
  reference: Point[];
  balls: BallMark[];
  /** 자동 인식이 공 지름을 기준으로 잡았는지. 설정의 기준 물체보다 우선한다 */
  byBall: boolean;
  history: Snapshot[];
};

export type MarkingAction =
  | { type: "reset"; mode: MarkMode; reference?: Point[]; balls?: BallMark[]; byBall?: boolean }
  | { type: "set-mode"; mode: MarkMode }
  | { type: "mark"; point: Point; frame: number }
  | { type: "clear-balls"; frame: number }
  | { type: "clear-reference" }
  | { type: "undo" };

export const initMarking = (a: Omit<Extract<MarkingAction, { type: "reset" }>, "type">): MarkingState => ({
  mode: a.mode,
  reference: a.reference ?? [],
  balls: a.balls ?? [],
  byBall: a.byBall ?? false,
  history: [],
});

export function markingReducer(state: MarkingState, action: MarkingAction): MarkingState {
  const remember = (frame: number) => {
    const { mode, reference, balls, byBall, history } = state;
    return [...history, { mode, reference, balls, byBall, frame }];
  };
  switch (action.type) {
    case "reset":
      return initMarking(action);
    case "set-mode":
      return { ...state, mode: action.mode };
    case "mark": {
      const history = remember(action.frame);
      if (state.mode === "ball") {
        const others = state.balls.filter((b) => b.frame !== action.frame);
        return { ...state, history, balls: [...others, { ...action.point, frame: action.frame }] };
      }
      // 두 점이 이미 있으면 새로 시작하고, 두 점이 채워지면 공 찍기로 넘어간다
      const reference = state.reference.length >= 2 ? [action.point] : [...state.reference, action.point];
      return { ...state, history, reference, byBall: false, mode: reference.length === 2 ? "ball" : "reference" };
    }
    case "clear-balls":
      return { ...state, history: remember(action.frame), balls: [], mode: "ball" };
    case "clear-reference":
      return { ...state, history: [], reference: [], byBall: false, mode: "reference" };
    case "undo": {
      const last = state.history.at(-1);
      if (!last) return state;
      return { mode: last.mode, reference: last.reference, balls: last.balls, byBall: last.byBall, history: state.history.slice(0, -1) };
    }
  }
}
