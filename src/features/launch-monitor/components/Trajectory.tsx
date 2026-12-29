"use client";

import { useEffect, useRef, useState } from "react";
import type { Flight } from "../lib/ballistics";
import { distanceUnit, toDistance, type UnitSystem } from "../lib/units";
import styles from "./launch-monitor.module.css";

const HEIGHT = 240, GROUND = 206, PAD = 14;

export function Trajectory({ flight, units }: { flight: Flight | null; units: UnitSystem }) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const svg = ref.current!;
    const observer = new ResizeObserver(() => setWidth(svg.clientWidth || 600));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  return (
    <svg ref={ref} className={styles.trajectory} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label="예상 탄도 그래프">
      {flight ? <Path flight={flight} units={units} width={width} /> : (
        <text x={width / 2} y={HEIGHT / 2} textAnchor="middle" fill="var(--dim)" fontSize={15}>측정하면 탄도가 그려집니다</text>
      )}
    </svg>
  );
}

function Path({ flight, units, width }: { flight: Flight; units: UnitSystem; width: number }) {
  const carry = toDistance(flight.carryM, units);
  const apex = toDistance(flight.apexM, units);
  const max = Math.max(carry * 1.12, 1);
  const step = [5, 10, 20, 25, 50, 100].find((s) => max / s <= (width < 500 ? 5 : 9)) ?? 100;
  const x = (d: number) => PAD + (d / max) * (width - 2 * PAD);
  const y = (h: number) => GROUND - (h / Math.max(apex * 1.25, 1)) * 190;
  const points = flight.path.map(([d, h]) => `${x(toDistance(d, units)).toFixed(1)},${y(toDistance(h, units)).toFixed(1)}`).join(" ");
  const top = flight.path.reduce((a, b) => (b[1] > a[1] ? b : a));
  return (
    <>
      <rect x={0} y={GROUND} width={width} height={3} fill="var(--green)" />
      {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step).map((d) => (
        <text key={d} x={x(d)} y={230} fontSize={13} textAnchor="middle" fill="var(--dim)">{d}</text>
      ))}
      <polygon points={points} fill="var(--green)" opacity={0.16} />
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth={4} strokeLinecap="round" />
      <circle cx={x(carry)} cy={GROUND} r={6} fill="var(--accent)" />
      <text x={x(toDistance(top[0], units))} y={y(apex) - 12} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--ink)">
        최고 {apex.toFixed(0)}{distanceUnit(units)}, 체공 {flight.timeS.toFixed(1)}초
      </text>
    </>
  );
}
