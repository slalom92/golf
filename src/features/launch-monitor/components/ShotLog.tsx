import { CLUBS, clubById } from "../lib/clubs";
import { distanceUnit, formatDirection, speedUnit, toDistance, toSpeed, type UnitSystem } from "../lib/units";
import type { Shot } from "../types";
import styles from "./launch-monitor.module.css";

type Averages = Pick<Shot, "ballSpeedMps" | "launchAngleDeg" | "carryM">;

function average(shots: Shot[]): Averages {
  const mean = (pick: (s: Shot) => number) => shots.reduce((a, s) => a + pick(s), 0) / shots.length;
  return {
    ballSpeedMps: mean((s) => s.ballSpeedMps),
    launchAngleDeg: mean((s) => s.launchAngleDeg),
    carryM: mean((s) => s.carryM),
  };
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

export function ShotLog({ shots, units, onRemove }: { shots: Shot[]; units: UnitSystem; onRemove: (id: string) => void }) {
  if (!shots.length) {
    return <p className="dim">내 영상을 측정하고 저장하면 여기에 쌓입니다. 기록은 이 브라우저에만 남습니다.</p>;
  }
  const cells = (s: Averages) => (
    <>
      <td>{toSpeed(s.ballSpeedMps, units).toFixed(1)}</td>
      <td>{s.launchAngleDeg.toFixed(1)}°</td>
      <td>{toDistance(s.carryM, units).toFixed(0)}</td>
    </>
  );
  const groups = CLUBS.map((c) => ({ club: c, shots: shots.filter((s) => s.club === c.id) })).filter((g) => g.shots.length > 1);
  return (
    <table className={styles.log}>
      <thead>
        <tr><th>클럽</th><th>볼 {speedUnit(units)}</th><th>발사각</th><th>캐리 {distanceUnit(units)}</th><th><span className="sr-only">관리</span></th></tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <tr key={g.club.id}><td><b>{g.club.label} 평균</b></td>{cells(average(g.shots))}<td>{g.shots.length}샷</td></tr>
        ))}
        {shots.map((s) => (
          <tr key={s.id}>
            <td>{clubById(s.club).label}<br /><span className="dim">{when(s.createdAt)}{s.directionDeg !== undefined && `, ${formatDirection(s.directionDeg)}`}</span></td>
            {cells(s)}
            <td><button type="button" onClick={() => onRemove(s.id)}>삭제</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
