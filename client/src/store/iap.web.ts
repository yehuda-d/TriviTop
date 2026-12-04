// Web preview: no Google Play billing.
import type { User } from '@/api/types';

export const PRODUCT_IDS = ['diamonds_small', 'diamonds_medium', 'diamonds_large', 'coins_small', 'coins_large', 'no_ads'] as const;
export async function getStoreItems(): Promise<{ productId: string; price: string }[]> { throw new Error('store unavailable on web'); }
export async function buy(): Promise<{ user: User; granted: boolean }> { throw new Error('store unavailable on web'); }
export async function recoverPurchases(): Promise<User | null> { return null; }
export const restore = recoverPurchases;
