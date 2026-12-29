import { createLocalStore } from "@/lib/local-store";
import { CLUBS } from "../lib/clubs";
import type { UnitSystem } from "../lib/units";
import type { ClubId, ReferenceKind } from "../types";

export type Settings = {
  referenceKind: ReferenceKind;
  /** 입력 중인 값을 그대로 두기 위해 문자열로 보관 */
  stickLengthCm: string;
  levelByReference: boolean;
  club: ClubId;
  spinRpm: string;
  units: UnitSystem;
};

export const DEFAULT_SETTINGS: Settings = {
  referenceKind: "stick",
  stickLengthCm: "100",
  levelByReference: true,
  club: "driver",
  spinRpm: "2700",
  units: "metric",
};

export function parseSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    referenceKind: s.referenceKind === "ball" ? "ball" : "stick",
    stickLengthCm: typeof s.stickLengthCm === "string" ? s.stickLengthCm : d.stickLengthCm,
    levelByReference: typeof s.levelByReference === "boolean" ? s.levelByReference : d.levelByReference,
    club: CLUBS.find((c) => c.id === s.club)?.id ?? d.club,
    spinRpm: typeof s.spinRpm === "string" ? s.spinRpm : d.spinRpm,
    units: s.units === "imperial" ? "imperial" : "metric",
  };
}

export const settingsStore = createLocalStore("golf.settings.v1", DEFAULT_SETTINGS, parseSettings);
