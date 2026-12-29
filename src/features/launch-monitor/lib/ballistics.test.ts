import { describe, expect, it } from "vitest";
import { simulateFlight } from "./ballistics";
import { M_PER_YARD, MPS_PER_MPH } from "./units";

// 널리 알려진 투어 평균(볼 mph, 발사각, 스핀, 캐리 yd). 계수를 바꾸면 이 표로 다시 확인한다.
const TOUR = [
  ["PGA 드라이버", 167, 10.9, 2686, 275],
  ["PGA 3번 우드", 158, 9.2, 3655, 243],
  ["PGA 5번 아이언", 132, 12.1, 5361, 194],
  ["PGA 7번 아이언", 120, 16.3, 7097, 172],
  ["PGA 9번 아이언", 109, 20.4, 8647, 148],
  ["PGA 피칭 웨지", 102, 24.2, 9304, 136],
  ["LPGA 드라이버", 140, 13.2, 2611, 218],
  ["LPGA 7번 아이언", 104, 19.0, 6699, 141],
] as const;

describe("simulateFlight", () => {
  it.each(TOUR)("%s 캐리가 5%% 이내", (_, mph, deg, rpm, yards) => {
    const carry = simulateFlight(mph * MPS_PER_MPH, deg, rpm).carryM / M_PER_YARD;
    expect(Math.abs(carry / yards - 1)).toBeLessThan(0.05);
  });

  it("발사각 0°와 스핀 0에서도 유한한 값", () => {
    const f = simulateFlight(60, 0, 0);
    expect(Number.isFinite(f.carryM)).toBe(true);
    expect(f.apexM).toBe(0);
  });
});
