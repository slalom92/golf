"use client";

import { useCallback, useEffect, useState } from "react";
import { shotRepository } from "../data/shot-repository";
import type { NewShot, Shot } from "../types";

export function useShots() {
  const [shots, setShots] = useState<Shot[]>([]);
  const reload = useCallback(async () => setShots(await shotRepository.list()), []);

  useEffect(() => {
    let active = true;
    shotRepository.list().then((list) => active && setShots(list));
    return () => {
      active = false;
    };
  }, []);

  return {
    shots,
    add: async (shot: NewShot) => {
      await shotRepository.add(shot);
      await reload();
    },
    remove: async (id: string) => {
      await shotRepository.remove(id);
      await reload();
    },
  };
}
