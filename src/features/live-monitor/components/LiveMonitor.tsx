"use client";

import { useState } from "react";
import { RearStation } from "./RearStation";
import { SideStation } from "./SideStation";
import styles from "./live.module.css";

export default function LiveMonitor() {
  const [role, setRole] = useState<"side" | "rear" | null>(null);
  if (role === "side") return <SideStation />;
  if (role === "rear") return <RearStation />;
  return (
    <section className={`band ${styles.top}`}>
      <h1>실시간 측정</h1>
      <p className={styles.message}>폰 2대로 이 페이지를 열고 역할을 하나씩 고르세요. 샷을 치면 자동으로 감지해 결과를 보여 줍니다.</p>
      <div className={styles.roles}>
        <button type="button" onClick={() => setRole("side")}>
          <b>옆 폰</b>
          <span>볼 스피드와 발사각을 재고 결과를 보여 줍니다. 이 폰 하나만으로도 쓸 수 있습니다.</span>
        </button>
        <button type="button" onClick={() => setRole("rear")}>
          <b>뒤 폰</b>
          <span>공 뒤에서 좌우 출발 방향을 재서 옆 폰으로 보냅니다.</span>
        </button>
      </div>
    </section>
  );
}
