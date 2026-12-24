// Окружение тестов (vitest+jsdom) не предоставляет localStorage: даём
// минимальную in-memory реализацию. Импортируется ПЕРВЫМ в setup.ts,
// чтобы движок моков получил storage при конструировании.
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  const shim = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
  Object.defineProperty(globalThis, 'localStorage', { value: shim, configurable: true });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
  }
}

export {};
