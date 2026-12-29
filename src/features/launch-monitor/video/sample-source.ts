import type { BallMark, Point } from "../types";
import type { FrameSource } from "./frame-source";

/** 처음 열었을 때 보여 주는 합성 예시 샷: 볼 스피드 62m/s, 발사각 13° */
const WIDTH = 1280, HEIGHT = 720, PX_PER_M = 427, FPS = 240, FRAMES = 30, IMPACT = 12;
const SPEED = 62, ANGLE = (13 * Math.PI) / 180;
const TEE: Point = { x: 250, y: 560 };

function ballAt(frame: number): Point {
  if (frame < IMPACT) return TEE;
  const t = (frame - IMPACT) / FPS + 0.0012;
  return {
    x: TEE.x + SPEED * Math.cos(ANGLE) * t * PX_PER_M,
    y: TEE.y - (SPEED * Math.sin(ANGLE) * t - 4.905 * t * t) * PX_PER_M,
  };
}

export const SAMPLE_REFERENCE_M = 1;
export const SAMPLE_START_FRAME = 17;
export const SAMPLE_IMPACT_FRAME = IMPACT + 1;
export const SAMPLE_REFERENCE: Point[] = [{ x: 200, y: 646 }, { x: 200 + PX_PER_M, y: 646 }];
export const SAMPLE_BALLS: BallMark[] = [13, 15, 17, 19].map((frame) => {
  const p = ballAt(frame);
  return { x: Math.round(p.x), y: Math.round(p.y), frame };
});

export function createSampleSource(): FrameSource {
  return {
    isSample: true,
    width: WIDTH,
    height: HEIGHT,
    fps: FPS,
    times: Array.from({ length: FRAMES }, (_, i) => i / FPS),
    dispose() {},
    async draw(c, frame) {
      const sky = c.createLinearGradient(0, 0, 0, 470);
      sky.addColorStop(0, "#7fb8d8");
      sky.addColorStop(1, "#d9ecec");
      c.fillStyle = sky;
      c.fillRect(0, 0, WIDTH, HEIGHT);

      c.fillStyle = "#5d9173";
      c.beginPath();
      c.moveTo(0, 400);
      c.bezierCurveTo(250, 330, 420, 410, 640, 370);
      c.bezierCurveTo(880, 320, 1050, 400, 1280, 350);
      c.lineTo(WIDTH, HEIGHT);
      c.lineTo(0, HEIGHT);
      c.fill();
      c.fillStyle = "#3d7d4e";
      c.fillRect(0, 455, WIDTH, HEIGHT);
      c.fillStyle = "#2f6a41";
      c.fillRect(0, 590, WIDTH, HEIGHT);

      // 1m 기준 막대와 티
      c.fillStyle = "#f4f1e4";
      c.fillRect(200, 640, PX_PER_M, 12);
      c.fillStyle = "#d8371a";
      c.fillRect(200, 640, 8, 12);
      c.fillRect(192 + PX_PER_M, 640, 8, 12);
      c.fillStyle = "#e9d8ae";
      c.fillRect(TEE.x - 3, TEE.y + 9, 6, 32);

      const swing = (frame - IMPACT) * 0.085;
      const cx = TEE.x - 22 + Math.sin(swing) * 560;
      const cy = TEE.y - (1 - Math.cos(swing)) * 560;
      c.strokeStyle = "#28312d";
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(TEE.x - 60 + (cx - TEE.x) * 0.15, -40);
      c.stroke();
      c.fillStyle = "#1b211e";
      c.beginPath();
      c.ellipse(cx - 10, cy + 4, 30, 21, -swing, 0, 7);
      c.fill();

      const ball = ballAt(frame);
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(ball.x, ball.y, 9.1, 0, 7);
      c.fill();
    },
  };
}
