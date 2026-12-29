import { toStage, type Layout, type Size } from "../lib/viewport";
import type { BallMark, Point } from "../types";

const REFERENCE = "#ffe14d";
const BALL = "#ff6a4a";

function cross(c: CanvasRenderingContext2D, { x, y }: Point, color: string, r = 9) {
  for (const [stroke, width] of [["#000", 4], [color, 2]] as const) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x - r, y);
    c.lineTo(x + r, y);
    c.moveTo(x, y - r);
    c.lineTo(x, y + r);
    c.stroke();
  }
}

export function paintStage(c: CanvasRenderingContext2D, o: {
  stage: Size;
  layout: Layout;
  image: HTMLCanvasElement;
  zoom: number;
  frame: number;
  label: string;
  reference: Point[];
  balls: BallMark[];
  /** 누르고 있는 위치(영상 좌표). 있으면 돋보기를 띄운다 */
  aiming: Point | null;
}) {
  const { stage, layout: l, image } = o;
  c.fillStyle = "#06120c";
  c.fillRect(0, 0, stage.width, stage.height);
  c.imageSmoothingEnabled = o.zoom < 4;
  c.drawImage(image, l.x, l.y, image.width * l.scale, image.height * l.scale);

  if (o.reference.length > 1) {
    const [a, b] = o.reference.map((p) => toStage(l, p));
    c.strokeStyle = REFERENCE;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  o.reference.forEach((p) => cross(c, toStage(l, p), REFERENCE));

  for (const b of o.balls) {
    const p = toStage(l, b);
    for (const [stroke, width] of [["#000", 4], [BALL, 2]] as const) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.beginPath();
      c.arc(p.x, p.y, b.frame === o.frame ? 12 : 6, 0, 7);
      c.stroke();
    }
  }

  c.font = "700 13px system-ui, sans-serif";
  c.fillStyle = "rgba(0,0,0,.65)";
  c.fillRect(8, 8, c.measureText(o.label).width + 16, 26);
  c.fillStyle = "#fff";
  c.fillText(o.label, 16, 26);

  if (o.aiming) {
    const p = toStage(l, o.aiming);
    const r = Math.min(62, stage.height / 3.5);
    // 손가락에 가리지 않게 누른 곳의 반대쪽에 띄운다
    const lens = { x: p.x > stage.width / 2 ? r + 10 : stage.width - r - 10, y: r + 10 };
    const k = Math.max(l.scale * 4, 2);
    cross(c, p, "#fff", 12);
    c.save();
    c.beginPath();
    c.arc(lens.x, lens.y, r, 0, 7);
    c.clip();
    c.fillStyle = "#000";
    c.fillRect(lens.x - r, lens.y - r, 2 * r, 2 * r);
    c.drawImage(image, lens.x - o.aiming.x * k, lens.y - o.aiming.y * k, image.width * k, image.height * k);
    cross(c, lens, BALL, 14);
    c.restore();
    c.strokeStyle = "#fff";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(lens.x, lens.y, r, 0, 7);
    c.stroke();
  }
}
