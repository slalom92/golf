"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { MarkingState } from "../lib/marking";
import { INITIAL_VIEW, layoutOf, toImage, toStage, zoomAt, type Size } from "../lib/viewport";
import type { Point } from "../types";
import type { FramePlayer, PlayerState } from "../video/frame-player";
import { paintStage } from "./paint-stage";
import styles from "./launch-monitor.module.css";

const STEPS = [
  { delta: -10, text: "−10", label: "10프레임 뒤로" },
  { delta: -1, text: "−1", label: "1프레임 뒤로" },
  { delta: 1, text: "+1", label: "1프레임 앞으로" },
  { delta: 10, text: "+10", label: "10프레임 앞으로" },
];

type Props = {
  player: FramePlayer;
  playerState: PlayerState;
  marking: MarkingState;
  message: string;
  disabled: boolean;
  onMark: (point: Point) => void;
  onUndo: () => void;
  onClear: () => void;
};

/** 영상 프레임 표시, 확대, 위치 찍기. 영상이 바뀌면 key로 새로 만든다. */
export function Stage({ player, playerState, marking, message, disabled, onMark, onUndo, onClear }: Props) {
  const { source, buffer } = player;
  const { frame, target } = playerState;
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<(Point & { distance: number }) | null>(null);
  const [stage, setStage] = useState<Size | null>(null);
  const [view, setView] = useState(INITIAL_VIEW);
  const [aiming, setAiming] = useState<Point | null>(null);

  useEffect(() => {
    const box = boxRef.current!;
    const observer = new ResizeObserver(() => {
      const width = box.clientWidth;
      const height = Math.round(Math.min((width * source.height) / source.width, window.innerHeight * 0.62));
      setStage((s) => (s?.width === width && s.height === height ? s : { width, height }));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [source]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stage || !stage.width) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(stage.width * ratio);
    const h = Math.round(stage.height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintStage(ctx, {
      stage,
      layout: layoutOf(view, stage, source),
      image: buffer,
      zoom: view.zoom,
      frame,
      label: `${source.isSample ? "예시 샷  " : ""}${frame + 1} / ${source.times.length}`,
      reference: marking.reference,
      balls: marking.balls,
      aiming,
    });
    // 같은 프레임을 다시 그린 경우에도 갱신되도록 playerState 전체에 의존한다
  }, [stage, view, aiming, marking, source, buffer, frame, playerState]);

  // React의 onWheel은 passive라 페이지 스크롤을 막을 수 없다
  useEffect(() => {
    const canvas = canvasRef.current!;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const anchor = { x: e.offsetX, y: e.offsetY };
      setView((v) => zoomAt(v, e.deltaY < 0 ? 1.2 : 1 / 1.2, anchor, stage, source));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [stage, source]);

  const at = (e: ReactPointerEvent): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const imagePoint = (e: ReactPointerEvent) => toImage(layoutOf(view, stage!, source), at(e));

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button || !stage) return;
    try {
      canvasRef.current!.setPointerCapture(e.pointerId);
    } catch {
      // 이미 끝난 포인터
    }
    pointers.current.set(e.pointerId, at(e));
    pinch.current = null;
    setAiming(pointers.current.size === 1 && !disabled ? imagePoint(e) : null);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!stage || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, at(e));
    if (pointers.current.size !== 2) {
      if (aiming) setAiming(imagePoint(e));
      return;
    }
    const [a, b] = [...pointers.current.values()];
    const now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
    const before = pinch.current;
    pinch.current = now;
    if (before) {
      setView((v) =>
        zoomAt({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y },
          now.distance / (before.distance || 1), now, stage, source));
    }
  };
  const onPointerEnd = (e: ReactPointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    pinch.current = null;
    setAiming(null);
    if (!aiming || e.type !== "pointerup" || disabled) return;
    const p = imagePoint(e);
    if (p.x >= 0 && p.y >= 0 && p.x <= source.width && p.y <= source.height) onMark(p);
  };

  const zoomBy = (factor: number) => {
    if (!stage) return;
    const ball = marking.mode === "ball" ? marking.balls.find((b) => b.frame === frame) ?? marking.balls.at(-1) : undefined;
    const p = ball && toStage(layoutOf(view, stage, source), ball);
    const inside = p && p.x >= 0 && p.y >= 0 && p.x <= stage.width && p.y <= stage.height;
    setView(zoomAt(view, factor, inside ? p : { x: stage.width / 2, y: stage.height / 2 }, stage, source));
  };

  return (
    <>
      <div ref={boxRef}>
        <canvas
          ref={canvasRef}
          className={styles.stage}
          style={{ height: stage?.height }}
          aria-label="영상 프레임. 눌러서 위치를 찍습니다"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        />
      </div>
      <p className={styles.message} role="status">{message}</p>
      <input
        id="seek"
        type="range"
        min={0}
        max={source.times.length - 1}
        value={target}
        disabled={disabled}
        aria-label="프레임 이동"
        onChange={(e) => player.seek(Number(e.target.value))}
      />
      <div className={styles.controls}>
        {STEPS.map((s) => (
          <button key={s.delta} type="button" aria-label={s.label} disabled={disabled} onClick={() => player.step(s.delta)}>
            {s.text}
          </button>
        ))}
        <button type="button" onClick={() => zoomBy(1 / 1.6)}>축소</button>
        <button type="button" onClick={() => zoomBy(1.6)}>확대</button>
        <button type="button" disabled={disabled || !marking.history.length} onClick={onUndo}>되돌리기</button>
        <button type="button" disabled={disabled || !marking.balls.length} onClick={onClear}>공 지우기</button>
      </div>
    </>
  );
}
