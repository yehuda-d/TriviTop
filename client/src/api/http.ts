import { Platform } from 'react-native';

const DEFAULT_API_URL = 'https://trivitop.onrender.com';

/**
 * Where the API lives. On web the game is served by the API server itself (trivitop.com/play), so the
 * page origin wins over the build env var (which carries the Android URL). On a localhost origin
 * (the Expo dev server) the env var still wins, so it can point at a local API.
 */
export function resolveApiUrl(env: string | undefined, os: string, origin: string | undefined): string {
  const isLocal = !!origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(origin);
  const url = os === 'web' && origin && !isLocal ? origin : env || origin || DEFAULT_API_URL;
  return url.replace(/\/$/, '');
}

export const API_URL = resolveApiUrl(
  process.env.EXPO_PUBLIC_API_URL,
  Platform.OS,
  (globalThis as { location?: { origin?: string } }).location?.origin,
);

// Long enough to ride out a Render free-tier cold start.
export const TIMEOUT_MS = 60_000;

export async function fetchWithTimeout(path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
