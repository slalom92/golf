"use client";

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { settingsStore, type Settings } from "../data/settings";
import { analyzeSource, type Analysis } from "../detect/analyze-source";
import { BALL_DIAMETER_M } from "../lib/ballistics";
import { initMarking, markingReducer, type MarkMode } from "../lib/marking";
import { measureShot } from "../lib/measure";
import type { Point } from "../types";
import { FramePlayer } from "../video/frame-player";
import type { FrameSource } from "../video/frame-source";
import { createSampleSource, SAMPLE_BALLS, SAMPLE_IMPACT_FRAME, SAMPLE_REFERENCE, SAMPLE_REFERENCE_M, SAMPLE_START_FRAME } from "../video/sample-source";
import { openVideoFile, VideoOpenError } from "../video/video-file-source";
import { Results } from "./Results";
import { RATES, SettingsPanel, type CaptureRate } from "./SettingsPanel";
import { ShotLog } from "./ShotLog";
import { Stage } from "./Stage";
import { Trajectory } from "./Trajectory";
import { useShots } from "./use-shots";
import styles from "./launch-monitor.module.css";

/** 이보다 느린 파일은 슬로모션이 늘어난 채 저장된 것으로 보고, 파일에 촬영 속도가 없으면 240fps로 가정한다 */
const MIN_REALTIME_FPS = 100;

const OPEN_ERRORS = {
  unsupported: "이 브라우저가 영상 형식을 재생하지 못합니다. 아이폰 영상(HEVC)이면 아이폰 Safari에서 열거나 설정 > 카메라 > 포맷을 \"높은 호환성\"으로 바꿔 찍어 보세요.",
  unreadable: "영상을 읽지 못했습니다. 더 짧게 잘라 다시 열어 보세요.",
};

const DETECT_ERRORS = {
  "no-ball": "공을 찾지 못했습니다. 공이 배경보다 밝고 화면에 온전히 보여야 합니다. 아래에서 직접 찍을 수도 있습니다.",
  "no-launch": "공이 제자리를 떠나는 장면을 찾지 못했습니다. 치는 순간이 들어 있는 영상인지 확인하세요.",
  "one-mark": "공이 화면을 지나는 동안 한 번만 찍혀 속도를 잴 수 없습니다. 960fps로 찍거나, 0.5배 렌즈로 앞쪽이 더 넓게 보이게 찍어 보세요.",
  "no-track": "공은 떠났지만 궤적을 찾지 못했습니다. 더 밝은 곳에서 찍거나 아래에서 직접 찍어 주세요.",
};

/** 임팩트 반복 재생에서 한 프레임을 보여 주는 시간 */
const REPLAY_FRAME_MS = 110;

function captureRateOf(source: FrameSource): CaptureRate {
  if (source.fps >= MIN_REALTIME_FPS) return "file";
  const recorded = source.captureFps ?? 0;
  return RATES.find((r) => Math.abs(recorded / r - 1) < 0.05) ?? 240;
}

const TABS: { mode: MarkMode; label: string }[] = [
  { mode: "reference", label: "1. 기준 거리 찍기" },
  { mode: "ball", label: "2. 공 위치 찍기" },
];

export default function LaunchMonitor() {
  const settings = useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
  const [player, setPlayer] = useState(() => new FramePlayer(createSampleSource(), SAMPLE_START_FRAME));
  const playerState = useSyncExternalStore(player.subscribe, player.getState);
  const [marking, dispatch] = useReducer(
    markingReducer,
    { mode: "ball" as const, reference: SAMPLE_REFERENCE, balls: SAMPLE_BALLS },
    initMarking,
  );
  const [capture, setCapture] = useState<CaptureRate>("file");
  const [videoId, setVideoId] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [impact, setImpact] = useState<number | null>(SAMPLE_IMPACT_FRAME);
  const [replaying, setReplaying] = useState(false);
  const [openError, setOpenError] = useState("");
  const [saved, setSaved] = useState<unknown>(null);
  const shots = useShots();

  const { source } = player;
  const isSample = source.isSample;

  useEffect(() => {
    void player.seek(player.startFrame);
    return () => player.source.dispose();
  }, [player]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const direction = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!direction || loading || replaying || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      void player.step(direction * (e.shiftKey ? 10 : 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, loading, replaying]);

  const lastBall = Math.max(...marking.balls.map((b) => b.frame), impact ?? 0);
  useEffect(() => {
    if (!replaying || impact === null) return;
    let stopped = false;
    const from = Math.max(0, impact - 6);
    const to = Math.min(player.source.times.length - 1, lastBall + 3);
    void (async () => {
      for (let frame = from; !stopped; frame = frame >= to ? from : frame + 1) {
        const shown = new Promise((r) => setTimeout(r, frame === to ? REPLAY_FRAME_MS * 5 : REPLAY_FRAME_MS));
        await player.seek(frame);
        await shown;
      }
    })();
    return () => {
      stopped = true;
    };
  }, [replaying, impact, lastBall, player]);

  const spinRpm = Math.min(15000, Math.max(0, Number(settings.spinRpm) || 0));
  const useStick = isSample || (!marking.byBall && settings.referenceKind === "stick");
  const referenceLengthM = isSample ? SAMPLE_REFERENCE_M : useStick ? Number(settings.stickLengthCm) / 100 : BALL_DIAMETER_M;
  const levelByReference = useStick && settings.levelByReference;
  const { reference, balls } = marking;

  const result = useMemo(
    () => measureShot({
      reference, balls, referenceLengthM, levelByReference, spinRpm,
      timeOf: (frame) => (capture === "file" ? source.times[frame] : frame / capture),
    }),
    [reference, balls, referenceLengthM, levelByReference, spinRpm, capture, source],
  );

  const changeSettings = (patch: Partial<Settings>) => {
    settingsStore.set({ ...settings, ...patch });
    // 기준 물체가 바뀌면 찍어 둔 양 끝은 더 이상 맞지 않는다
    if (patch.referenceKind && !isSample) dispatch({ type: "clear-reference" });
  };

  /** 공과 궤적을 찾아 찍어 준다. 못 찾으면 이유를 알리고 직접 찍게 한다 */
  const applyAnalysis = (found: Analysis | null) => {
    if (found?.ok) {
      dispatch({ type: "reset", mode: "ball", reference: found.reference, balls: found.balls, byBall: true });
      setImpact(found.impact);
      return found.impact;
    }
    setOpenError(DETECT_ERRORS[found?.reason ?? "no-track"]);
    dispatch({ type: "reset", mode: "reference" });
    setImpact(found?.impact ?? null);
    return found?.impact ?? 0;
  };
  const detectAgain = async () => {
    setReplaying(false);
    setLoading(true);
    setOpenError("");
    setProgress(0);
    const found = await analyzeSource(source, setProgress).catch(() => null);
    const frame = applyAnalysis(found);
    setProgress(null);
    setLoading(false);
    void player.seek(frame);
  };

  const openFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || loading) return;
    setReplaying(false);
    setLoading(true);
    setOpenError("");
    try {
      const next = await openVideoFile(file);
      setProgress(0);
      // 화면이 같은 영상을 움직이기 전에 분석을 끝낸다
      const found = await analyzeSource(next, setProgress).catch(() => null);
      const frame = applyAnalysis(found);
      setPlayer(new FramePlayer(next, frame));
      setVideoId((id) => id + 1);
      setCapture(captureRateOf(next));
    } catch (error) {
      setOpenError(OPEN_ERRORS[error instanceof VideoOpenError ? error.reason : "unreadable"]);
    } finally {
      setProgress(null);
      setLoading(false);
    }
  };

  const mark = (point: Point) => {
    const { frame } = playerState;
    setOpenError("");
    dispatch({ type: "mark", point, frame });
    if (marking.mode === "ball") void player.seek(frame + 1);
  };
  const undo = () => {
    const last = marking.history.at(-1);
    dispatch({ type: "undo" });
    if (last) void player.seek(last.frame);
  };

  const save = async () => {
    if (!result?.flight) return;
    await shots.add({
      club: settings.club,
      ballSpeedMps: result.ballSpeedMps,
      launchAngleDeg: result.launchAngleDeg,
      carryM: result.flight.carryM,
      assumedSpinRpm: spinRpm,
    });
    setSaved(result);
  };
  const isSaved = saved !== null && saved === result;

  const message = (() => {
    if (progress !== null) return `공을 찾는 중입니다… ${Math.round(progress * 100)}%`;
    if (loading) return "영상을 읽는 중입니다…";
    if (openError) return openError;
    if (playerState.failed) return "이 프레임을 읽지 못했습니다. 다른 프레임으로 옮겨 보세요.";
    if (marking.mode === "reference") {
      const count = `${reference.length % 2}/2`;
      return useStick
        ? `길이 ${referenceLengthM ? +(referenceLengthM * 100).toFixed(1) : "?"}cm 막대의 양 끝을 차례로 찍으세요. ${count}`
        : `멈춰 있는 공을 확대해 지름의 양 끝을 찍으세요. ${count}`;
    }
    if (isSample && !marking.history.length) return "예시 샷이 측정된 상태입니다. 내 영상을 열거나, 공을 다시 찍어 연습해 보세요.";
    if (marking.byBall && !marking.history.length) {
      return `공을 ${balls.length}번 찾았습니다. 공 지름 42.67mm를 기준으로 쟀습니다. 표시가 공에서 벗어났으면 그 프레임에서 다시 찍으세요.`;
    }
    if (reference.length < 2) return "먼저 기준 거리를 찍어 주세요.";
    return `임팩트 다음 프레임으로 옮겨 공의 가운데를 찍으세요. 찍으면 다음 프레임으로 넘어갑니다. 찍은 공 ${balls.length}개`;
  })();

  return (
    <>
      <section className={`band ${styles.top}`} aria-label="영상 분석">
        <div className={styles.head}>
          <h1>영상 분석</h1>
          <label className={styles.file}>
            슬로모션 영상 열기
            <input id="video-file" type="file" accept="video/*" disabled={loading} onChange={openFile} />
          </label>
        </div>
        <div className={styles.work}>
          <div>
            <div className={styles.tabs}>
              {TABS.map((t) => (
                <button key={t.mode} type="button" aria-pressed={marking.mode === t.mode}
                  onClick={() => { setOpenError(""); dispatch({ type: "set-mode", mode: t.mode }); }}>{t.label}</button>
              ))}
            </div>
            <Stage key={videoId} player={player} playerState={playerState} marking={marking} message={message}
              disabled={loading || replaying} onMark={mark} onUndo={undo}
              onClear={() => dispatch({ type: "clear-balls", frame: playerState.frame })} />
            <div className={styles.replay}>
              <button type="button" aria-pressed={replaying} disabled={loading || impact === null} onClick={() => setReplaying(!replaying)}>
                {replaying ? "재생 멈추기" : "임팩트 반복 재생"}
              </button>
              {!isSample && <button type="button" disabled={loading} onClick={detectAgain}>자동으로 다시 찾기</button>}
            </div>
          </div>
          <div>
            <Results result={result} units={settings.units} />
            {!isSample && source.fps < MIN_REALTIME_FPS && (
              <fieldset className={styles.rates}>
                <legend>실제 촬영 속도. 다르면 볼 스피드가 몇 배로 틀립니다.</legend>
                {RATES.map((r) => (
                  <button key={r} type="button" aria-pressed={capture === r} onClick={() => setCapture(r)}>{r}fps</button>
                ))}
              </fieldset>
            )}
            <button type="button" className={styles.save} disabled={isSample || !result?.flight || isSaved} onClick={save}>
              {isSample ? "예시 샷은 저장되지 않습니다" : isSaved ? "저장했습니다" : "이 샷 저장"}
            </button>
          </div>
        </div>
      </section>
      <section className="band">
        <h2>측정 설정</h2>
        <SettingsPanel settings={settings} onChange={changeSettings} capture={capture} onCaptureChange={setCapture}
          fileFps={source.fps} isSample={isSample} />
      </section>
      <section className="band soft">
        <h2>예상 탄도</h2>
        <Trajectory flight={result?.flight ?? null} units={settings.units} />
        <p className="dim">바람 없음, 평지, 해수면 기준입니다. 스핀은 위의 가정값을 씁니다. 높이는 거리보다 확대해 그렸습니다.</p>
      </section>
      <section className="band">
        <h2>저장한 샷</h2>
        <ShotLog shots={shots.shots} units={settings.units} onRemove={shots.remove} />
      </section>
    </>
  );
}
