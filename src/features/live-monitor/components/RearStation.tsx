"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Point } from "@/features/launch-monitor";
import { cleanCode, RearLink, type LinkStatus } from "../device/phone-link";
import { rearView, type RearView } from "../lib/views";
import { CameraStage } from "./CameraStage";
import { useDetector } from "./use-detector";
import styles from "./live.module.css";

const LINK_TEXT: Record<LinkStatus, string> = {
  idle: "옆 폰에 나온 코드 6자리를 입력하세요.",
  opening: "연결하는 중입니다…",
  waiting: "연결이 끊겨 다시 시도하는 중입니다…",
  connected: "옆 폰과 연결됐습니다.",
  error: "옆 폰을 찾지 못했습니다. 코드와 인터넷 연결을 확인하세요.",
};
const SEARCH_RADIUS = 14;

/** 뒤 폰: 공의 좌우 방향만 재서 옆 폰으로 보낸다 */
export function RearStation() {
  const [running, setRunning] = useState(false);
  const [distance, setDistance] = useState("3");
  const [height, setHeight] = useState("30");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<LinkStatus>("idle");
  const [track, setTrack] = useState<Point[]>([]);
  const linkRef = useRef<RearLink | null>(null);
  const ratioRef = useRef(0.1);

  const ratio = Number(height) / 100 / Number(distance);
  const valid = Number(distance) >= 1 && height !== "" && Number.isFinite(ratio) && Math.abs(ratio) < 1;

  const detector = useDetector<RearView>(({ track: found }) => {
    setTrack(found.points);
    linkRef.current?.send({ type: "track", slope: found.slope, cameraRatio: ratioRef.current, points: found.points.length });
  });
  const ready = detector.phase === "armed" && valid;

  useEffect(() => {
    if (valid) ratioRef.current = ratio;
  }, [ratio, valid]);
  // 치는 순간 armed가 풀리므로, 준비 여부는 공 위치를 맞췄는지로 알린다
  const calibrated = detector.tee !== null && valid;
  useEffect(() => {
    linkRef.current?.send({ type: "ready", ready: calibrated });
  }, [calibrated]);
  useEffect(() => () => linkRef.current?.close(), []);

  const connect = (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    linkRef.current?.close();
    const next = new RearLink(code, setStatus);
    linkRef.current = next;
    next.send({ type: "ready", ready: calibrated });
    void next.start().catch(() => setStatus("error"));
  };
  const reset = () => {
    detector.stop();
    setTrack([]);
  };

  const message = !running ? "뒤 폰은 공 뒤쪽 목표선 위에, 렌즈가 목표를 향해 수평이 되게 놓습니다. 스윙에 맞지 않도록 충분히 떨어뜨리세요."
    : !valid ? "공까지의 거리와 렌즈 높이를 입력하세요."
    : !detector.tee ? "티에 놓인 공을 찍으세요."
    : ready ? "준비됐습니다. 치세요."
    : detector.missed ? "공의 궤적을 찾지 못했습니다. 공 위쪽 하늘이나 배경이 어둡고 단순한지 확인하세요."
    : track.length ? "방향을 쟀습니다. 같은 자리에 공을 놓으면 다시 시작합니다."
    : "공이 가만히 있는지 확인하는 중입니다. 계속되면 다시 맞추세요.";

  return (
    <section className={`band ${styles.top}`} aria-label="뒤 폰">
      <h1>실시간 측정: 뒤 폰</h1>
      <div className={styles.work}>
        <div>
          <CameraStage onFrame={detector.push} onRunning={setRunning} onResize={reset} tee={detector.tee} track={track}
            onPoint={(p) => {
              if (detector.tee || !valid) return;
              setTrack([]);
              detector.start(rearView, p, SEARCH_RADIUS);
            }} />
          <p className={`${styles.message} ${ready ? styles.armed : ""}`} role="status">{message}</p>
          {detector.tee && <button type="button" onClick={reset}>위치 다시 맞추기</button>}
        </div>
        <div className={styles.rearForm}>
          <form onSubmit={connect}>
            <label>
              연결 코드
              <input id="link-code" value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                onChange={(e) => setCode(cleanCode(e.target.value))} />
            </label>
            <button type="submit" className={styles.primary} disabled={code.length !== 6}>옆 폰에 연결</button>
          </form>
          <p data-testid="link-status">{LINK_TEXT[status]}</p>
          <label>
            공까지의 거리 (m)
            <input id="rear-distance" type="number" inputMode="decimal" min={1} step={0.1} value={distance} onChange={(e) => setDistance(e.target.value)} />
          </label>
          <label>
            렌즈가 공보다 높은 정도 (cm)
            <input id="rear-height" type="number" inputMode="decimal" step={1} value={height} onChange={(e) => setHeight(e.target.value)} />
          </label>
        </div>
      </div>
    </section>
  );
}
