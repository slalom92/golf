import { expect, it } from "vitest";
import { initMarking, markingReducer as reduce } from "./marking";

it("기준 두 점 다음 공 찍기로 넘어가고, 같은 프레임은 덮어쓰고, 되돌릴 수 있다", () => {
  let s = initMarking({ mode: "reference" });
  s = reduce(s, { type: "mark", point: { x: 0, y: 0 }, frame: 0 });
  expect(s.mode).toBe("reference");
  s = reduce(s, { type: "mark", point: { x: 9, y: 0 }, frame: 0 });
  expect(s.mode).toBe("ball");
  s = reduce(s, { type: "mark", point: { x: 1, y: 1 }, frame: 5 });
  s = reduce(s, { type: "mark", point: { x: 2, y: 2 }, frame: 5 });
  expect(s.balls).toEqual([{ x: 2, y: 2, frame: 5 }]);
  s = reduce(s, { type: "undo" });
  expect(s.balls).toEqual([{ x: 1, y: 1, frame: 5 }]);
  s = reduce(reduce(s, { type: "undo" }), { type: "undo" });
  expect(s).toMatchObject({ mode: "reference", reference: [{ x: 0, y: 0 }], balls: [] });
});
