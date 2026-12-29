"use client";

import dynamic from "next/dynamic";
import styles from "./live.module.css";

/** 카메라와 localStorage를 쓰므로 브라우저에서만 렌더링한다 */
export const LiveMonitorLoader = dynamic(() => import("./LiveMonitor"), {
  ssr: false,
  loading: () => <div className={`band ${styles.top}`} role="status">측정 화면을 불러오는 중입니다…</div>,
});
