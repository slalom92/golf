import type { Settings } from "../data/settings";
import { CLUBS, clubById } from "../lib/clubs";
import type { UnitSystem } from "../lib/units";

/** 측정 방식과 상관없이 쓰는 설정: 클럽, 스핀 가정값, 단위 */
export function ShotSettings({ settings: s, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  return (
    <>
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
    </>
  );
}
