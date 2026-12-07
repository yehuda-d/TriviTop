import { useSyncExternalStore } from 'react';
import { tokenStorage } from '@/api/tokenStorage';

// Player preferences kept on the device: sound effects, background music, vibration, notifications.
export type Settings = { sound: boolean; music: boolean; haptics: boolean; notifications: boolean };

const KEY = 'trivitop_settings';
const DEFAULTS: Settings = { sound: true, music: true, haptics: true, notifications: true };
let settings: Settings = DEFAULTS;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export const settingsReady: Promise<void> = tokenStorage.get(KEY).then((v) => {
  if (!v) return;
  const saved = JSON.parse(v) as Partial<Settings>;
  settings = { ...DEFAULTS, ...saved };
  emit();
}).catch(() => {});

export const getSettings = () => settings;

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  if (settings[key] === value) return;
  settings = { ...settings, [key]: value };
  emit();
  tokenStorage.set(KEY, JSON.stringify(settings)).catch(() => {});
}

export function subscribeSettings(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, () => settings, () => DEFAULTS);
}
