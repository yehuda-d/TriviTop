import { request } from './client';
import type { PublicQuestion, User } from './types';

export type AdPurpose = 'hint' | 'skip' | 'reveal' | 'wheel' | 'diamonds' | 'duel_entry' | 'revive' | 'free_game' | 'coins';
export type PayWith = 'diamonds' | 'token' | 'ad';
export type HelperBody = { questionId: number; payWith: PayWith; rewardId?: string; requestId: string };
export type DailyState = { available: boolean; streakDay: number; amount: number };
export type WheelPrize = { type: 'diamonds' | 'coins' | 'hint' | 'double_xp'; amount?: number; minutes?: number };
export type WheelState = { freeAvailable: boolean; extraSpinsLeft: number; prizes: WheelPrize[] };
export type StoreProduct = { productId: string; diamonds?: number; coins?: number; noAds?: boolean };
export type CoinState = {
  user: User; refill: { available: boolean; to: number }; ads: { left: number; coins: number };
  convert: { diamonds: number; coins: number };
};
export type OtherProfile = { nickname: string; avatar: string; diamonds: number; xp: number };

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body });

export const economy = {
  adIntent: (purpose: AdPurpose, ref?: string) => post<{ rewardId: string; granted: boolean }>('/api/ads/intent', { purpose, ref }),
  devGrant: (rewardId: string) => post<void>(`/api/ads/${rewardId}/dev-grant`),
  rewardDiamonds: (rewardId: string) => post<{ user: User }>('/api/ads/reward-diamonds', { rewardId }),
  hint: (sessionId: string, body: HelperBody) => post<{ removed: string[]; user: User }>(`/api/quiz/${sessionId}/hint`, body),
  skip: (sessionId: string, body: HelperBody) => post<{ replacement: PublicQuestion; user: User }>(`/api/quiz/${sessionId}/skip`, body),
  reveal: (sessionId: string, body: HelperBody) => post<{ correctAnswer: string; user: User }>(`/api/quiz/${sessionId}/reveal`, body),
  revive: (sessionId: string, payWith: 'diamonds' | 'ad', rewardId?: string) =>
    post<{ lives: number; failed: boolean; user: User }>(`/api/quiz/${sessionId}/revive`, { payWith, rewardId }),
  getCoins: () => request<CoinState>('/api/coins'),
  refillCoins: () => post<CoinState>('/api/coins/refill'),
  convertCoins: () => post<CoinState>('/api/coins/convert'),
  coinsAd: (rewardId: string) => post<CoinState>('/api/coins/ad', { rewardId }),
  getDaily: () => request<DailyState>('/api/daily'),
  claimDaily: () => post<{ amount: number; streakDay: number; user: User }>('/api/daily/claim'),
  getWheel: () => request<WheelState>('/api/wheel'),
  spin: (payWith: 'free' | 'ad', rewardId?: string) => post<{ index: number; prize: WheelPrize; user: User }>('/api/wheel/spin', { payWith, rewardId }),
  getProducts: () => request<StoreProduct[]>('/api/store/products'),
  verifyPurchase: (productId: string, purchaseToken: string) => post<{ granted: boolean; user: User }>('/api/store/verify', { productId, purchaseToken }),
  linkGoogle: (idToken: string) => post<{ linked: true; user: User }>('/api/auth/google', { idToken }),
  resolveGoogle: (idToken: string, keep: 'current' | 'other') => post<{ token?: string; user: User }>('/api/auth/google/resolve', { idToken, keep }),
};
