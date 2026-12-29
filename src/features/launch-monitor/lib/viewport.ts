import type { Point } from "../types";

export type Size = { width: number; height: number };
export type View = { zoom: number; x: number; y: number };
/** 영상 좌표 → 화면 좌표: 화면 = 영상 * scale + (x, y) */
export type Layout = { scale: number; x: number; y: number };

export const INITIAL_VIEW: View = { zoom: 1, x: 0, y: 0 };
const MAX_ZOOM = 12;

/** 화면보다 작으면 가운데에 두고, 크면 가장자리 밖으로 나가지 않게 한다 */
export function layoutOf(view: View, stage: Size, image: Size): Layout {
  const scale = Math.min(stage.width / image.width, stage.height / image.height) * view.zoom;
  const clamp = (length: number, room: number, at: number) =>
    length <= room ? (room - length) / 2 : Math.min(0, Math.max(room - length, at));
  return {
    scale,
    x: clamp(image.width * scale, stage.width, view.x),
    y: clamp(image.height * scale, stage.height, view.y),
  };
}

export const toImage = (l: Layout, p: Point): Point => ({ x: (p.x - l.x) / l.scale, y: (p.y - l.y) / l.scale });
export const toStage = (l: Layout, p: Point): Point => ({ x: l.x + p.x * l.scale, y: l.y + p.y * l.scale });

/** anchor(화면 좌표) 아래의 영상 지점을 고정한 채 확대, 축소 */
export function zoomAt(view: View, factor: number, anchor: Point, stage: Size, image: Size): View {
  const before = layoutOf(view, stage, image);
  const fixed = toImage(before, anchor);
  const zoom = Math.max(1, Math.min(MAX_ZOOM, view.zoom * factor));
  const scale = (before.scale / view.zoom) * zoom;
  const after = layoutOf({ zoom, x: anchor.x - fixed.x * scale, y: anchor.y - fixed.y * scale }, stage, image);
  return { zoom, x: after.x, y: after.y };
}
