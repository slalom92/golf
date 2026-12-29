/**
 * MP4/MOV 컨테이너에서 프레임별 표시 시각(초)을 읽는다.
 * 브라우저는 프레임 시각 목록을 주지 않으므로 stts/ctts/elst 박스를 직접 해석한다.
 * 조각난(fragmented) MP4나 다른 형식이면 null.
 */
type Box = { type: string; start: number; end: number };

const MAX_MOOV_BYTES = 60_000_000;
const MAX_FRAMES = 400_000;

async function readMoov(file: Blob): Promise<DataView | null> {
  let offset = 0;
  while (offset + 8 <= file.size) {
    const head = new DataView(await file.slice(offset, offset + 16).arrayBuffer());
    let size = head.getUint32(0);
    let header = 8;
    const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    if (size === 1) {
      size = Number(head.getBigUint64(8));
      header = 16;
    } else if (size === 0) {
      size = file.size - offset;
    }
    if (size < header) return null;
    if (type === "moov") {
      if (size > MAX_MOOV_BYTES) return null;
      return new DataView(await file.slice(offset + header, offset + size).arrayBuffer());
    }
    offset += size;
  }
  return null;
}

/**
 * 안드로이드 카메라가 moov/meta에 적어 두는 촬영 속도(com.android.capture.fps)를 읽는다. 없으면 null.
 * keys에서 몇 번째 항목인지 찾고 ilst에서 같은 번호의 값을 읽는다.
 */
export async function readMp4CaptureFps(file: Blob): Promise<number | null> {
  const d = await readMoov(file);
  if (!d) return null;
  const text = (at: number, length: number) => {
    let s = "";
    for (let i = 0; i < length; i++) s += String.fromCharCode(d.getUint8(at + i));
    return s;
  };
  const boxes = (start: number, end: number) => {
    const out: { type: string; index: number; start: number; end: number }[] = [];
    for (let p = start; p + 8 <= end;) {
      const size = d.getUint32(p);
      if (size < 8 || p + size > end) break;
      out.push({ type: text(p + 4, 4), index: d.getUint32(p + 4), start: p + 8, end: p + size });
      p += size;
    }
    return out;
  };
  const meta = boxes(0, d.byteLength).find((b) => b.type === "meta");
  if (!meta) return null;
  // QuickTime 방식은 바로 하위 상자가, ISO 방식은 버전 4바이트가 먼저 온다
  const inside = [0, 4].map((skip) => boxes(meta.start + skip, meta.end)).find((l) => l.some((b) => b.type === "keys"));
  const keys = inside?.find((b) => b.type === "keys");
  const ilst = inside?.find((b) => b.type === "ilst");
  if (!keys || !ilst) return null;
  let index = 0;
  for (let i = 1, n = d.getUint32(keys.start + 4), p = keys.start + 8; i <= n && p + 8 <= keys.end; i++) {
    const size = d.getUint32(p);
    if (size < 8 || p + size > keys.end) break;
    if (text(p + 8, size - 8) === "com.android.capture.fps") index = i;
    p += size;
  }
  const item = index && boxes(ilst.start, ilst.end).find((b) => b.index === index);
  const value = item && boxes(item.start, item.end).find((b) => b.type === "data");
  if (!value || value.end - value.start < 12 || d.getUint32(value.start) !== 23 /* float32 */) return null;
  const fps = d.getFloat32(value.start + 8);
  return fps > 0 && fps < 10000 ? fps : null;
}

export async function readMp4FrameTimes(file: Blob): Promise<number[] | null> {
  const d = await readMoov(file);
  if (!d) return null;

  const children = (start: number, end: number): Box[] => {
    const out: Box[] = [];
    let p = start;
    while (p + 8 <= end) {
      const size = d.getUint32(p);
      if (size < 8 || p + size > end) break;
      let type = "";
      for (let i = 4; i < 8; i++) type += String.fromCharCode(d.getUint8(p + i));
      out.push({ type, start: p + 8, end: p + size });
      p += size;
    }
    return out;
  };
  const find = (box: Box | undefined, ...path: string[]) =>
    path.reduce<Box | undefined>((b, type) => b && children(b.start, b.end).find((c) => c.type === type), box);
  // mvhd, mdhd: 버전 1은 시각 필드가 64비트라 timescale 위치가 다르다
  const timescale = (box: Box) => d.getUint32(box.start + (d.getUint8(box.start) ? 20 : 12));

  const root = children(0, d.byteLength);
  const mvhd = root.find((b) => b.type === "mvhd");

  for (const trak of root.filter((b) => b.type === "trak")) {
    const hdlr = find(trak, "mdia", "hdlr");
    if (!hdlr || d.getUint32(hdlr.start + 8) !== 0x76696465 /* vide */) continue;
    const mdhd = find(trak, "mdia", "mdhd");
    const stbl = find(trak, "mdia", "minf", "stbl");
    const stts = find(stbl, "stts");
    if (!mdhd || !stts) return null;
    const scale = timescale(mdhd);

    const ticks: number[] = [];
    let tick = 0;
    for (let i = 0, n = d.getUint32(stts.start + 4), p = stts.start + 8; i < n; i++, p += 8) {
      const count = d.getUint32(p);
      const delta = d.getUint32(p + 4);
      if (ticks.length + count > MAX_FRAMES) return null;
      for (let j = 0; j < count; j++, tick += delta) ticks.push(tick);
    }

    const ctts = find(stbl, "ctts");
    if (ctts) {
      let k = 0;
      for (let i = 0, n = d.getUint32(ctts.start + 4), p = ctts.start + 8; i < n; i++, p += 8) {
        const count = d.getUint32(p);
        const shift = d.getInt32(p + 4);
        for (let j = 0; j < count && k < ticks.length; j++) ticks[k++] += shift;
      }
    }

    // 편집 목록: 앞쪽 빈 구간은 더하고, 첫 실제 구간의 시작점은 뺀다
    let shift = 0;
    const elst = find(trak, "edts", "elst");
    if (elst && mvhd) {
      const v1 = d.getUint8(elst.start) === 1;
      const movieScale = timescale(mvhd);
      for (let i = 0, n = d.getUint32(elst.start + 4), p = elst.start + 8; i < n; i++, p += v1 ? 20 : 12) {
        const duration = v1 ? Number(d.getBigUint64(p)) : d.getUint32(p);
        const mediaTime = v1 ? Number(d.getBigInt64(p + 8)) : d.getInt32(p + 4);
        if (mediaTime >= 0) {
          shift -= mediaTime / scale;
          break;
        }
        shift += duration / movieScale;
      }
    }

    const times = ticks.map((x) => x / scale + shift).sort((a, b) => a - b).filter((x) => x > -1e-4);
    return times.length > 1 ? times : null;
  }
  return null;
}
