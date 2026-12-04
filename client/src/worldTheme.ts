import { useSyncExternalStore } from 'react';
import { tokenStorage } from '@/api/tokenStorage';

// Each world of the path has its own background; the app shows the world the player is currently in.
export const WORLD_GRADIENTS: Record<number, readonly [string, string]> = {
  1: ['#0b1f4d', '#06122e'], // night blue
  2: ['#3b1260', '#150726'], // purple dusk
  3: ['#0b3d2e', '#03160f'], // emerald forest
  4: ['#4a0f22', '#19050c'], // burgundy and gold
  5: ['#101037', '#020208'], // deep space
};
export const WORLD_NAMES: Record<number, string> = {
  1: 'לילה כחול', 2: 'שקיעה סגולה', 3: 'יער אזמרגד', 4: 'ארמון בורדו', 5: 'חלל עמוק',
};

const KEY = 'trivitop_world';
let world = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

tokenStorage.get(KEY).then((v) => {
  const n = Number(v);
  if (WORLD_GRADIENTS[n] && n !== world) { world = n; emit(); }
}).catch(() => {});

export function setWorld(n: number) {
  if (!WORLD_GRADIENTS[n] || n === world) return;
  world = n;
  emit();
  tokenStorage.set(KEY, String(n)).catch(() => {});
}

export function useWorldGradient(): readonly [string, string] {
  const n = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => world, () => 1);
  return WORLD_GRADIENTS[n] ?? WORLD_GRADIENTS[1];
}
