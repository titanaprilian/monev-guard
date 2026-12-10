type StorageHost = {
  window?: {
    localStorage?: Storage;
    sessionStorage?: Storage;
  };
  localStorage?: Storage;
  sessionStorage?: Storage;
};

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const host = globalThis as unknown as StorageHost;

/**
 * Node 25+ defines `localStorage` and `sessionStorage` as configurable getters
 * on `globalThis` that return `undefined` without `--localstorage-file`, which
 * prevents Vitest's jsdom environment from populating them on `globalThis`.
 */
for (const key of ['localStorage', 'sessionStorage'] as const) {
  if (typeof host[key] === 'undefined') {
    const storage = host.window?.[key] ?? createMemoryStorage();
    Object.defineProperty(globalThis, key, {
      value: storage,
      configurable: true,
      writable: true,
    });
  }
}
