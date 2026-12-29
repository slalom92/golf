import { createLocalStore } from "@/lib/local-store";
import { CLUBS } from "../lib/clubs";
import type { NewShot, Shot } from "../types";

/**
 * 샷 기록 저장소. 화면은 이 인터페이스만 안다.
 * 회원 기능이 생기면 API를 호출하는 구현을 추가하고 아래 shotRepository만 바꾼다.
 */
export interface ShotRepository {
  /** 최신순 */
  list(): Promise<Shot[]>;
  add(shot: NewShot): Promise<Shot>;
  remove(id: string): Promise<void>;
}

function isShot(v: unknown): v is Shot {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.id === "string" &&
    typeof s.createdAt === "string" && !Number.isNaN(Date.parse(s.createdAt)) &&
    CLUBS.some((c) => c.id === s.club) &&
    [s.ballSpeedMps, s.launchAngleDeg, s.carryM, s.assumedSpinRpm].every((n) => Number.isFinite(n)) &&
    (s.directionDeg === undefined || Number.isFinite(s.directionDeg))
  );
}
export const parseShots = (raw: unknown): Shot[] => (Array.isArray(raw) ? raw.filter(isShot) : []);

const store = createLocalStore<Shot[]>("golf.shots.v1", [], parseShots);

// crypto.randomUUID는 https에서만 되므로 http로 접속한 폰에서도 되는 방식을 쓴다
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const localShotRepository: ShotRepository = {
  async list() {
    return store.get();
  },
  async add(shot) {
    const saved: Shot = { ...shot, id: newId(), createdAt: new Date().toISOString() };
    store.set([saved, ...store.get()]);
    return saved;
  },
  async remove(id) {
    store.set(store.get().filter((s) => s.id !== id));
  },
};

export const shotRepository: ShotRepository = localShotRepository;
