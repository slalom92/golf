import { describe, expect, it } from "vitest";
import { estimateFps } from "./frame-rate";
import { readMp4CaptureFps, readMp4FrameTimes } from "./mp4-times";

const u32 = (...n: number[]) => n.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const box = (type: string, ...body: number[][]) => {
  const b = body.flat();
  return [...u32(b.length + 8), ...[...type].map((c) => c.charCodeAt(0)), ...b];
};
function mp4({ stts, ctts, elst, handler = "vide" }: { stts: number[]; ctts?: number[]; elst?: number[]; handler?: string }) {
  const table = (t: string, rows: number[]) => box(t, u32(0, rows.length / 2, ...rows));
  const trak = box("trak",
    elst ? box("edts", box("elst", u32(0, elst.length / 3, ...elst))) : [],
    box("mdia",
      box("mdhd", u32(0, 0, 0, 2400, 0)),
      box("hdlr", u32(0, 0), [...handler].map((c) => c.charCodeAt(0))),
      box("minf", box("stbl", table("stts", stts), ctts ? table("ctts", ctts) : []))));
  const bytes = [...box("ftyp", u32(0)), ...box("mdat", u32(1, 2, 3)), ...box("moov", box("mvhd", u32(0, 0, 0, 600, 0)), trak)];
  return new Blob([new Uint8Array(bytes)]);
}

describe("readMp4FrameTimes", () => {
  it("가변 프레임 간격을 그대로 읽는다", async () => {
    const t = (await readMp4FrameTimes(mp4({ stts: [2, 10, 2, 80] })))!;
    [0, 10, 20, 100].forEach((x, i) => expect(t[i]).toBeCloseTo(x / 2400, 9));
  });
  it("B프레임(ctts)을 표시 순서로 정렬하고 편집 목록만큼 당긴다", async () => {
    // 디코딩 0,10,20,30 + 지연 10,30,10,10 → 표시 10,40,30,40... 에서 시작점 10을 뺀다
    const t = (await readMp4FrameTimes(mp4({ stts: [4, 10], ctts: [1, 10, 1, 20, 1, 0, 1, 10], elst: [600, 10, 65536] })))!;
    [0, 10, 20, 30].forEach((x, i) => expect(t[i]).toBeCloseTo(x / 2400, 9));
  });
  it("영상 트랙이 없거나 MP4가 아니면 null", async () => {
    expect(await readMp4FrameTimes(mp4({ stts: [2, 10], handler: "soun" }))).toBeNull();
    expect(await readMp4FrameTimes(new Blob(["not a video at all"]))).toBeNull();
  });
});

describe("readMp4CaptureFps", () => {
  const float = (v: number) => [...new Uint8Array(new Uint32Array(new Float32Array([v]).buffer).buffer)].reverse();
  const key = (name: string) => box("mdta", [...name].map((c) => c.charCodeAt(0)));
  const item = (n: number, ...body: number[][]) => [...u32(body.flat().length + 8, n), ...body.flat()];
  const file = (...meta: number[][]) => new Blob([new Uint8Array([...box("ftyp", u32(0)), ...box("moov", box("meta", ...meta))])]);
  const body = [
    box("keys", u32(0, 2), key("com.android.version"), key("com.android.capture.fps")),
    box("ilst", item(1, box("data", u32(1, 0), [49, 50])), item(2, box("data", u32(23, 0), float(960)))),
  ];
  it("안드로이드가 적어 둔 촬영 속도를 읽는다", async () => {
    expect(await readMp4CaptureFps(file(...body))).toBe(960);
    expect(await readMp4CaptureFps(file(u32(0), ...body))).toBe(960);
  });
  it("없으면 null", async () => {
    expect(await readMp4CaptureFps(mp4({ stts: [2, 10] }))).toBeNull();
    expect(await readMp4CaptureFps(file(box("keys", u32(0, 1), key("com.android.version")), box("ilst")))).toBeNull();
  });
});

describe("estimateFps", () => {
  it("1ms로 반올림된 240fps를 알아본다", () => {
    expect(estimateFps(Array.from({ length: 25 }, (_, i) => Math.round((i * 1000) / 240) / 1000))).toBe(240);
  });
  it("건너뛴 프레임이 있어도 30fps", () => {
    expect(estimateFps([0, 1, 2, 3, 5, 6, 7, 8].map((i) => i / 30))).toBe(30);
  });
});
