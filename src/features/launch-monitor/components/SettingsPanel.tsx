import type { Settings } from "../data/settings";
import { CLUBS, clubById } from "../lib/clubs";
import type { UnitSystem } from "../lib/units";
import type { ReferenceKind } from "../types";
import styles from "./launch-monitor.module.css";

/** "file"이면 파일에 기록된 시각을, 숫자면 그 fps로 찍힌 연속 프레임으로 본다 */
export type CaptureRate = "file" | 120 | 240 | 480 | 960;
const RATES = [120, 240, 480, 960] as const;

type Props = {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  capture: CaptureRate;
  onCaptureChange: (rate: CaptureRate) => void;
  fileFps: number;
  isSample: boolean;
};

function captureNote(capture: CaptureRate, fileFps: number, isSample: boolean) {
  const fps = Math.round(fileFps);
  if (isSample) return "예시 샷, 240fps";
  if (capture !== "file") return `파일은 ${fps}fps입니다. 실제 촬영 속도와 다르면 결과가 몇 배로 틀립니다.`;
  return `파일 ${fps}fps${fps < 100 ? ". 프레임이 부족해 공을 놓치기 쉽습니다." : ""}`;
}

export function SettingsPanel({ settings: s, onChange, capture, onCaptureChange, fileFps, isSample }: Props) {
  const stick = s.referenceKind === "stick";
  return (
    <div className={styles.settings}>
      <label>
        촬영 속도
        <select id="capture" value={capture} disabled={isSample}
          onChange={(e) => onCaptureChange(RATES.find((r) => String(r) === e.target.value) ?? "file")}>
          <option value="file">파일 시간 그대로</option>
          {RATES.map((r) => <option key={r} value={r}>{r}fps</option>)}
        </select>
        <span className="dim" data-testid="capture-note">{captureNote(capture, fileFps, isSample)}</span>
      </label>
      <label>
        기준 물체
        <select id="reference-kind" value={s.referenceKind}
          onChange={(e) => onChange({ referenceKind: e.target.value as ReferenceKind })}>
          <option value="stick">길이를 아는 막대나 자</option>
          <option value="ball">공 지름 42.67mm (오차 큼)</option>
        </select>
      </label>
      <label>
        기준 길이 (cm)
        <input id="reference-length" type="number" inputMode="decimal" min={1} step={0.1} disabled={!stick}
          value={stick ? s.stickLengthCm : "4.267"} onChange={(e) => onChange({ stickLengthCm: e.target.value })} />
        {isSample && <span className="dim">내 영상에 쓸 길이입니다. 예시 샷은 항상 100cm로 계산합니다.</span>}
      </label>
      <label>
        클럽
        <select id="club" value={s.club} onChange={(e) => {
          const club = clubById(e.target.value);
          onChange({ club: club.id, spinRpm: String(club.spinRpm) });
        }}>
          {CLUBS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label>
        백스핀 가정값 (rpm)
        <input id="spin" type="number" inputMode="numeric" min={0} max={15000} step={100}
          value={s.spinRpm} onChange={(e) => onChange({ spinRpm: e.target.value })} />
        <span className="dim">측정값이 아닙니다. 아는 값이 있으면 고치세요.</span>
      </label>
      <label>
        단위
        <select id="units" value={s.units} onChange={(e) => onChange({ units: e.target.value as UnitSystem })}>
          <option value="metric">m/s, m</option>
          <option value="imperial">mph, yd</option>
        </select>
      </label>
      <label className={styles.check}>
        <input id="level" type="checkbox" checked={s.levelByReference} disabled={!stick}
          onChange={(e) => onChange({ levelByReference: e.target.checked })} />
        기준 막대를 수평선으로 사용 (카메라 기울기 보정)
      </label>
    </div>
  );
}
