/** localStorage에 저장되는 작은 외부 저장소. useSyncExternalStore와 함께 쓴다. */
export type LocalStore<T> = {
  get(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
};

export function createLocalStore<T>(key: string, fallback: T, parse: (raw: unknown) => T): LocalStore<T> {
  const listeners = new Set<() => void>();
  let value: T | undefined;

  const read = (): T => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : parse(JSON.parse(raw));
    } catch {
      return fallback; // 저장소 차단이나 손상된 값
    }
  };
  const emit = () => listeners.forEach((l) => l());
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key && e.key !== null) return;
    value = read();
    emit();
  };

  return {
    get: () => (value ??= read()),
    set(next) {
      value = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // 저장하지 못해도 이번 방문 동안은 동작한다
      }
      emit();
    },
    subscribe(listener) {
      if (!listeners.size) window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener("storage", onStorage);
      };
    },
  };
}
