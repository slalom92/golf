"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Point } from "@/features/launch-monitor";
import { analysisSize, canSetShutter, openCamera, readFrames, setFastShutter, type CameraError } from "../device/camera";
import type { GrayFrame } from "../lib/frame";
import styles from "./live.module.css";

const ERRORS: Record<CameraError, string> = {
  insecure: "카메라는 https 주소에서만 쓸 수 있습니다. 배포한 https 주소로 열어 주세요.",
  unsupported: "이 브라우저는 실시간 측정을 지원하지 않습니다. 최신 Chrome이나 Safari로 열어 주세요.",
  denied: "카메라 권한이 꺼져 있습니다. 브라우저의 사이트 설정에서 카메라를 허용해 주세요.",
  "not-found": "카메라를 찾지 못했습니다.",
  failed: "카메라를 열지 못했습니다. 다른 앱이 카메라를 쓰고 있는지 확인해 주세요.",
};
const LENS = 120;

type Props = {
  onFrame: (frame: GrayFrame) => void;
  /** 찍은 위치(분석 좌표) */
  onPoint: (point: Point) => void;
  /** 화면 크기가 정해지거나 바뀜. 찍어 둔 위치는 더 이상 맞지 않는다 */
  onResize: () => void;
  onRunning: (running: boolean) => void;
  reference?: Point[];
  tee: Point | null;
  track: Point[];
};

/** 카메라 화면, 위치 찍기, 프레임 읽기 */
export function CameraStage({ onFrame, onPoint, onResize, onRunning, reference = [], tee, track }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lensRef = useRef<HTMLCanvasElement>(null);
  const handlers = useRef({ onFrame, onResize });
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [opening, setOpening] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [fps, setFps] = useState<number | null>(null);
  const [aiming, setAiming] = useState<Point | null>(null);
  const [fast, setFast] = useState(false);

  useEffect(() => {
    handlers.current = { onFrame, onResize };
  });

  useEffect(() => {
    if (!stream) return;
    const video = videoRef.current!;
    video.srcObject = stream;
    void video.play().catch(() => {});
    let count = 0, since = 0;
    const stop = readFrames(video, (frame) => {
      setSize((s) => {
        if (s?.width === frame.width && s.height === frame.height) return s;
        return { width: frame.width, height: frame.height };
      });
      if (!since || frame.time < since) [since, count] = [frame.time, 0];
      else if (++count && frame.time - since >= 1) {
        setFps(Math.round(count / (frame.time - since)));
        [since, count] = [frame.time, 0];
      }
      handlers.current.onFrame(frame);
    });
    // 측정 중에 화면이 꺼지지 않게 한다. 지원하지 않으면 무시
    let lock: WakeLockSentinel | null = null, active = true;
    const keepAwake = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock?.request("screen").then((l) => {
        if (active) lock = l;
        else void l.release();
      }).catch(() => {});
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
      stream.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  useEffect(() => {
    if (size) handlers.current.onResize();
  }, [size]);

  useEffect(() => {
    const lens = lensRef.current;
    const video = videoRef.current;
    if (!aiming || !lens || !video || !size) return;
    const c = lens.getContext("2d")!;
    const k = video.videoWidth / size.width;
    const half = (LENS / 2 / 4) * k; // 분석 좌표 기준 4배 확대
    c.fillStyle = "#000";
    c.fillRect(0, 0, LENS, LENS);
    c.drawImage(video, aiming.x * k - half, aiming.y * k - half, half * 2, half * 2, 0, 0, LENS, LENS);
    c.strokeStyle = "#ff6a4a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(LENS / 2 - 14, LENS / 2);
    c.lineTo(LENS / 2 + 14, LENS / 2);
    c.moveTo(LENS / 2, LENS / 2 - 14);
    c.lineTo(LENS / 2, LENS / 2 + 14);
    c.stroke();
  }, [aiming, size]);

  const start = async () => {
    setOpening(true);
    setError(null);
    try {
      setStream(await openCamera());
      onRunning(true);
    } catch (e) {
      setError(typeof e === "string" && e in ERRORS ? (e as CameraError) : "failed");
    } finally {
      setOpening(false);
    }
  };
  const toggleShutter = async () => {
    try {
      await setFastShutter(stream!, !fast);
      setFast(!fast);
    } catch {
      setFast(false);
    }
  };

  const pointOf = (e: PointerEvent<SVGSVGElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size!.width, y: ((e.clientY - r.top) / r.height) * size!.height };
  };

  if (!stream) {
    return (
      <div className={styles.placeholder}>
        <button type="button" className={styles.primary} disabled={opening} onClick={start}>
          {opening ? "카메라를 여는 중…" : "카메라 켜기"}
        </button>
        <p role="alert">{error ? ERRORS[error] : "폰을 가로로 눕혀 삼각대에 고정한 뒤 켜세요."}</p>
      </div>
    );
  }
  const view = size ?? analysisSize(1280, 720);
  return (
    <>
      <div className={styles.camera} style={{ aspectRatio: `${view.width} / ${view.height}` }}>
        <video ref={videoRef} muted playsInline autoPlay />
        <svg viewBox={`0 0 ${view.width} ${view.height}`} aria-label="카메라 화면. 눌러서 위치를 찍습니다"
          onPointerDown={(e) => {
            if (!size || !e.isPrimary) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 이미 끝난 포인터
            }
            setAiming(pointOf(e));
          }}
          onPointerMove={(e) => aiming && e.isPrimary && setAiming(pointOf(e))}
          onPointerUp={() => {
            if (!aiming) return;
            // 돋보기에 보인 곳 그대로 찍는다. 다시 계산하면 그 사이 화면이 밀렸을 때 어긋난다
            setAiming(null);
            onPoint(aiming);
          }}
          onPointerCancel={() => setAiming(null)}>
          {reference.length === 2 && <line x1={reference[0].x} y1={reference[0].y} x2={reference[1].x} y2={reference[1].y} />}
          {[...reference, ...(aiming ? [aiming] : [])].map((p, i) => (
            <path key={i} d={`M${p.x - 9} ${p.y}h18M${p.x} ${p.y - 9}v18`} />
          ))}
          {tee && <circle cx={tee.x} cy={tee.y} r={14} />}
          {track.map((p, i) => <circle key={i} className={styles.flying} cx={p.x} cy={p.y} r={9} />)}
        </svg>
        {aiming && (
          <canvas ref={lensRef} width={LENS} height={LENS} className={styles.lens}
            style={aiming.x > view.width / 2 ? { left: 8 } : { right: 8 }} />
        )}
      </div>
      <div className={styles.cameraInfo}>
        <span data-testid="fps">{fps === null ? "프레임 속도 확인 중" : `${fps}fps`}
          {fps !== null && fps < 50 && ". 60fps보다 느려 볼 스피드를 놓칠 수 있습니다. 더 밝은 곳에서 켜 보세요."}</span>
        {canSetShutter(stream) && (
          <button type="button" aria-pressed={fast} onClick={toggleShutter}>{fast ? "빠른 셔터 켜짐" : "빠른 셔터"}</button>
        )}
      </div>
    </>
  );
}
