"use client";

import { useCallback, useState } from "react";
import type { Point } from "@/features/launch-monitor";
import type { GrayFrame } from "../lib/frame";
import { ShotDetector, type DetectedShot, type DetectorPhase } from "../lib/shot-detector";
import type { DetectorView } from "../lib/views";

/** 티 위치가 정해진 뒤의 감지 상태를 화면과 잇는다 */
export function useDetector<T>(onShot: (shot: DetectedShot<T>) => void) {
  const [state, setState] = useState<{ detector: ShotDetector<T>; tee: Point } | null>(null);
  const [phase, setPhase] = useState<DetectorPhase>("waiting");
  const [missed, setMissed] = useState(false);

  const start = (view: DetectorView<T>, tee: Point, searchRadius: number) => {
    setPhase("waiting");
    setMissed(false);
    const detector = new ShotDetector<T>(view, tee, searchRadius, {
      onPhase: setPhase,
      onMiss: () => setMissed(true),
      onShot: (shot) => {
        setMissed(false);
        onShot(shot);
      },
    });
    setState({ detector, tee });
  };
  const stop = useCallback(() => {
    setState(null);
    setPhase("waiting");
    setMissed(false);
  }, []);

  return {
    tee: state?.tee ?? null,
    phase,
    missed,
    start,
    stop,
    push: (frame: GrayFrame) => state?.detector.push(frame),
  };
}
