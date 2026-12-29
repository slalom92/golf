"use client";

import dynamic from "next/dynamic";
import styles from "./launch-monitor.module.css";

/** canvas, video, localStorage에 의존하므로 브라우저에서만 렌더링한다 */
export const LaunchMonitorLoader = dynamic(() => import("./LaunchMonitor"), {
  ssr: false,
  loading: () => <div className={`band ${styles.top} ${styles.loading}`} role="status">측정 화면을 불러오는 중입니다…</div>,
});
