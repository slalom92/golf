"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  measureShot, Results, settingsStore, ShotLog, ShotSettings, Trajectory, useShots, type Measurement, type Point,
} from "@/features/launch-monitor";
import { HostLink, type LinkStatus } from "../device/phone-link";
import type { RearTrack } from "../lib/direction";
import { finishShot, type LiveShot } from "../lib/finish-shot";
import type { DetectedShot } from "../lib/shot-detector";
import { ShotPairer } from "../lib/shot-pairer";
import { sideView, type SideTrack } from "../lib/views";
import { CameraStage } from "./CameraStage";
import { useDetector } from "./use-detector";
import styles from "./live.module.css";

const LINK_TEXT: Record<LinkStatus, string> = {
  idle: "",
  opening: "연결을 준비하는 중입니다…",
  waiting: "뒤 폰에서 이 코드를 입력하세요.",
  connected: "뒤 폰과 연결됐습니다.",
  error: "연결 서버에 접속하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.",
};

const spinNow = () => Math.min(15000, Math.max(0, Number(settingsStore.get().spinRpm) || 0));

/** 옆 폰: 속도와 발사각을 재고, 뒤 폰의 방향을 합쳐 결과를 보여 주고 저장한다 */
export function SideStation() {
  const settings = useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
  const shots = useShots();
  const [running, setRunning] = useState(false);
  const [reference, setReference] = useState<Point[]>([]);
  const [track, setTrack] = useState<Point[]>([]);
  const [shot, setShot] = useState<LiveShot | null>(null);
  const [link, setLink] = useState<{ code: string; status: LinkStatus } | null>(null);
  const [rearReady, setRearReady] = useState(false);
  const linkRef = useRef<HostLink | null>(null);
  const rearReadyRef = useRef(false);

  const [pairer] = useState(() => new ShotPairer<Measurement, RearTrack>((side, rear) => {
    const spinRpm = spinNow();
    const done = finishShot(side, rear, spinRpm);
    setShot(done);
    const m = done.measurement;
    if (!m.flight) return;
    void shots.add({
      club: settingsStore.get().club,
      ballSpeedMps: m.ballSpeedMps,
      launchAngleDeg: m.launchAngleDeg,
      carryM: m.flight.carryM,
      assumedSpinRpm: spinRpm,
      ...(done.directionDeg === null ? {} : { directionDeg: done.directionDeg }),
    });
  }));

  useEffect(() => () => {
    pairer.flush();
    linkRef.current?.close();
  }, [pairer]);

  const lengthM = Number(settings.stickLengthCm) / 100;

  const onDetected = ({ track: found }: DetectedShot<SideTrack>, ends: Point[]) => {
    const times = new Map(found.marks.map((m, i) => [m.frame, found.times[i]]));
    const measurement = measureShot({
      reference: ends,
      referenceLengthM: Number(settingsStore.get().stickLengthCm) / 100,
      levelByReference: true,
      balls: found.marks,
      timeOf: (frame) => times.get(frame)!,
      spinRpm: spinNow(),
    });
    setTrack(found.marks);
    if (measurement) pairer.addSide(measurement, linkRef.current?.status === "connected" && rearReadyRef.current);
  };
  // 감지를 시작할 때의 기준점이 필요하므로 시작 시점에 묶는다
  const endsRef = useRef<Point[]>([]);
  const detector = useDetector<SideTrack>((s) => onDetected(s, endsRef.current));

  const reset = () => {
    detector.stop();
    setReference([]);
    setTrack([]);
  };

  const onPoint = (p: Point) => {
    if (detector.tee || !(lengthM > 0)) return;
    if (reference.length < 2) return setReference([...reference, p]);
    const pxPerM = Math.hypot(reference[1].x - reference[0].x, reference[1].y - reference[0].y) / lengthM;
    if (pxPerM < 20) return setReference([]); // 같은 곳을 두 번 찍음
    endsRef.current = reference;
    detector.start(sideView(pxPerM), p, Math.max(12, pxPerM * 0.08));
  };

  const tilt = reference.length < 2 ? 0
    : Math.abs((Math.atan((reference[1].y - reference[0].y) / (reference[1].x - reference[0].x)) * 180) / Math.PI);

  const connect = () => {
    linkRef.current?.close();
    const next = new HostLink(
      (status) => {
        setLink({ code: next.code, status });
        if (status !== "connected") setRearReady((rearReadyRef.current = false));
      },
      (message) => {
        if (message.type === "ready") setRearReady((rearReadyRef.current = message.ready));
        else pairer.addRear(message);
      },
    );
    linkRef.current = next;
    void next.start().catch(() => setLink({ code: next.code, status: "error" }));
  };

  const message = !running ? "옆 폰은 공이 날아가는 방향과 직각으로, 공 앞쪽으로 2m 이상 보이게 놓습니다."
    : !(lengthM > 0) ? "아래에서 기준 막대 길이를 입력하세요."
    : reference.length < 2 ? `기준 막대의 양 끝을 차례로 찍으세요. ${reference.length}/2`
    : !detector.tee ? `티에 놓인 공을 찍으세요.${tilt > 3 ? ` 막대가 화면에서 ${tilt.toFixed(0)}° 기울어 있습니다. 양 끝을 잘못 찍었다면 다시 맞추세요.` : ""}`
    : detector.phase === "armed" ? "준비됐습니다. 치세요."
    : detector.missed ? "공은 떠났지만 궤적을 찾지 못했습니다. 더 밝은 곳에서 찍거나 공 앞쪽이 더 넓게 보이게 해 보세요. 같은 자리에 공을 놓으면 다시 시작합니다."
    : shot ? "측정했습니다. 같은 자리에 공을 놓으면 다시 시작합니다."
    : "공이 가만히 있는지 확인하는 중입니다. 계속되면 공이 배경보다 밝게 보이는지 확인하고 다시 맞추세요.";

  return (
    <>
      <section className={`band ${styles.top}`} aria-label="옆 폰">
        <h1>실시간 측정: 옆 폰</h1>
        <div className={styles.work}>
          <div>
            <CameraStage onFrame={detector.push} onPoint={onPoint} onResize={reset} onRunning={setRunning}
              reference={reference} tee={detector.tee} track={track} />
            <p className={`${styles.message} ${detector.phase === "armed" ? styles.armed : ""}`} role="status">{message}</p>
            {reference.length > 0 && <button type="button" onClick={reset}>위치 다시 맞추기</button>}
          </div>
          <div>
            <Results result={shot?.measurement ?? null} directionDeg={shot?.directionDeg ?? null} units={settings.units}
              emptyNote="샷을 치면 자동으로 나옵니다" />
            <div className={styles.link}>
              {link && link.status !== "error" && link.status !== "connected" && <strong data-testid="code">{link.code}</strong>}
              {link && <p data-testid="link-status">{LINK_TEXT[link.status]}
                {link.status === "connected" && (rearReady ? " 방향도 함께 잽니다." : " 뒤 폰에서 공 위치를 맞춰 주세요.")}</p>}
              {(!link || link.status === "error") && <button type="button" onClick={connect}>뒤 폰 연결하기</button>}
            </div>
          </div>
        </div>
      </section>
      <section className="band">
        <h2>측정 설정</h2>
        <div className={styles.settings}>
          <label>
            기준 막대 길이 (cm)
            <input id="live-stick" type="number" inputMode="decimal" min={1} step={0.1} value={settings.stickLengthCm}
              onChange={(e) => settingsStore.set({ ...settings, stickLengthCm: e.target.value })} />
          </label>
          <ShotSettings settings={settings} onChange={(patch) => settingsStore.set({ ...settings, ...patch })} />
        </div>
      </section>
      <section className="band soft">
        <h2>예상 탄도</h2>
        <Trajectory flight={shot?.measurement.flight ?? null} units={settings.units} />
      </section>
      <section className="band">
        <h2>저장한 샷</h2>
        <p className="dim">측정한 샷은 자동으로 저장됩니다. 잘못 잡힌 샷은 삭제하세요.</p>
        <ShotLog shots={shots.shots} units={settings.units} onRemove={shots.remove} />
      </section>
    </>
  );
}
