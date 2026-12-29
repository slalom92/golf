import type { Metadata } from "next";
import { LaunchMonitor, ShootingGuide } from "@/features/launch-monitor";

export const metadata: Metadata = { title: "영상 분석" };

export default function MonitorPage() {
  return (
    <>
      <LaunchMonitor />
      <ShootingGuide />
    </>
  );
}
