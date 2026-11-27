// expo-secure-store has no web implementation; the web build (dev preview only) uses localStorage.
export const tokenStorage = {
  get: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  set: async (key: string, value: string) => { globalThis.localStorage?.setItem(key, value); },
  remove: async (key: string) => { globalThis.localStorage?.removeItem(key); },
};
