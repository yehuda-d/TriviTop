import * as SecureStore from 'expo-secure-store';
import { fetchWithTimeout } from './http';

const TOKEN_KEY = 'trivitop_token';
let inFlight: Promise<string> | null = null;

export const getToken = () => SecureStore.getItemAsync(TOKEN_KEY);
export const setToken = (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token);
export const clearToken = () => SecureStore.deleteItemAsync(TOKEN_KEY);

async function signUp(): Promise<string> {
  const res = await fetchWithTimeout('/api/auth/guest', { method: 'POST' });
  if (!res.ok) throw Object.assign(new Error('guest signup failed'), { status: res.status });
  const body = (await res.json()) as { token: string };
  await setToken(body.token);
  return body.token;
}

// Returns the stored token, or creates a guest. Concurrent callers share one signup.
export async function ensureGuest(): Promise<string> {
  const existing = await getToken();
  if (existing) return existing;
  if (!inFlight) inFlight = signUp().finally(() => { inFlight = null; });
  return inFlight;
}
