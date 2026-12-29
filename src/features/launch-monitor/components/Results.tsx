import type { Measurement, Warning } from "../lib/measure";
import { distanceUnit, formatDirection, speedUnit, toDistance, toSpeed, type UnitSystem } from "../lib/units";
import styles from "./launch-monitor.module.css";

const WARNINGS: Record<Warning, string> = {
  implausible: "골프 샷으로 보기 어려운 값입니다. 촬영 속도, 기준 길이, 찍은 위치를 확인하세요.",
  "too-few-marks": "공을 2개만 찍어 잘못 찍은 점을 가려낼 수 없습니다. 3개 이상 찍으세요.",
  "inconsistent-marks": "찍은 점들이 일정한 움직임에서 벗어납니다. 임팩트 전 프레임이나 잘못 찍은 점이 있는지 확인하세요.",
};

function Figure({ id, name, value, unit, note, wide }: { id: string; name: string; value?: string; unit: string; note: string; wide?: boolean }) {
  return (
    <div className={wide ? styles.wide : undefined}>
      <dt>{name}</dt>
      <dd className={styles.figure} data-testid={id}>{value ?? "–"}{value && <small>{unit}</small>}</dd>
      <dd className={styles.note}>{note}</dd>
    </div>
  );
}

type Props = {
  result: Measurement | null;
  units: UnitSystem;
  /** 좌우 방향을 재는 화면에서만 넘긴다. 못 쟀으면 null */
  directionDeg?: number | null;
  emptyNote?: string;
};

export function Results({ result: r, units, directionDeg, emptyNote = "기준 거리와 공 위치를 찍으면 나옵니다" }: Props) {
  return (
    <>
      <dl className={styles.results}>
        <Figure id="ball-speed" name="볼 스피드" unit={speedUnit(units)}
          value={r ? toSpeed(r.ballSpeedMps, units).toFixed(1) : undefined}
          note={r ? `약 ±${toSpeed(r.speedErrorMps, units).toFixed(1)}` : emptyNote} />
        <Figure id="launch-angle" name="발사각" unit="°"
          value={r?.launchAngleDeg.toFixed(1)}
          note={r ? `약 ±${r.angleErrorDeg.toFixed(1)}°` : ""} />
        <Figure id="carry" name="예상 캐리" unit={distanceUnit(units)}
          value={r?.flight ? toDistance(r.flight.carryM, units).toFixed(0) : undefined}
          note={r?.flight ? `약 ±${toDistance(r.carryErrorM, units).toFixed(0)} (스핀 ±20%)` : ""} />
        {directionDeg !== undefined && (
          <Figure id="direction" name="출발 방향" unit="" wide
            value={directionDeg === null ? undefined : formatDirection(directionDeg)}
            note={directionDeg === null ? "뒤 폰이 필요합니다" : "목표선 기준"} />
        )}
      </dl>
      {r?.warning && <p className={styles.warning}>{WARNINGS[r.warning]}</p>}
    </>
  );
}
