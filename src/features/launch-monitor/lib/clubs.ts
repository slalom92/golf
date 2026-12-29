import type { ClubId } from "../types";

export const CLUBS: readonly { id: ClubId; label: string; spinRpm: number }[] = [
  { id: "driver", label: "드라이버", spinRpm: 2700 },
  { id: "wood3", label: "3번 우드", spinRpm: 3650 },
  { id: "hybrid5", label: "5번 하이브리드", spinRpm: 4400 },
  { id: "iron5", label: "5번 아이언", spinRpm: 5400 },
  { id: "iron6", label: "6번 아이언", spinRpm: 6200 },
  { id: "iron7", label: "7번 아이언", spinRpm: 7100 },
  { id: "iron8", label: "8번 아이언", spinRpm: 8000 },
  { id: "iron9", label: "9번 아이언", spinRpm: 8650 },
  { id: "pw", label: "피칭 웨지", spinRpm: 9300 },
  { id: "sw", label: "샌드 웨지", spinRpm: 10000 },
];

export const clubById = (id: string) => CLUBS.find((c) => c.id === id) ?? CLUBS[0];
