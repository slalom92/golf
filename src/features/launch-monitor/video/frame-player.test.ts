import { beforeAll, expect, it, vi } from "vitest";
import { FramePlayer } from "./frame-player";

beforeAll(() => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
});

it("이동 중 요청은 마지막 것만 처리하고, 그려진 프레임과 번호가 항상 같다", async () => {
  const drawn: number[] = [];
  const player = new FramePlayer({
    isSample: true, width: 1, height: 1, fps: 240, times: Array.from({ length: 50 }, (_, i) => i / 240), dispose() {},
    async draw(_, frame) {
      await Promise.resolve();
      drawn.push(frame);
    },
  });
  player.subscribe(() => {
    if (drawn.length) expect(player.getState().frame).toBe(drawn.at(-1));
  });
  const first = player.seek(5);
  void player.step(1);
  void player.step(1);
  await first;
  expect(drawn).toEqual([5, 7]);
  expect(player.getState()).toMatchObject({ frame: 7, target: 7, busy: false });
  await player.seek(999);
  expect(player.getState().frame).toBe(49);
});
