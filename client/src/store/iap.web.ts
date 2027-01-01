// The browser version has no purchases: the store screen points to the Android app instead.
import type { User } from '@/api/types';

export const storeAvailable = false;
export const PRODUCT_IDS = ['diamonds_small', 'diamonds_medium', 'diamonds_large', 'coins_small', 'coins_large', 'no_ads'] as const;
export async function getStoreItems(): Promise<{ productId: string; price: string }[]> { throw new Error('store unavailable on web'); }
export async function buy(): Promise<{ user: User; granted: boolean }> { throw new Error('store unavailable on web'); }
export async function recoverPurchases(): Promise<User | null> { return null; }
export const restore = recoverPurchases;
