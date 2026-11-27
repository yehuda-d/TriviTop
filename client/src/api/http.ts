export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://trivitop.onrender.com').replace(/\/$/, '');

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
