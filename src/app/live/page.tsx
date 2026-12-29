import type { Metadata } from "next";
import { LiveGuide, LiveMonitor } from "@/features/live-monitor";

export const metadata: Metadata = { title: "실시간 측정" };

export default function LivePage() {
  return (
    <>
      <LiveMonitor />
      <LiveGuide />
    </>
  );
}
