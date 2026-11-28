// Web preview: no Google Play billing.
import type { User } from '@/api/types';

export const PRODUCT_IDS = ['diamonds_small', 'diamonds_medium', 'diamonds_large', 'no_ads'] as const;
export async function getStoreItems(): Promise<{ productId: string; price: string }[]> { throw new Error('store unavailable on web'); }
export async function buy(): Promise<User> { throw new Error('store unavailable on web'); }
export async function restore(): Promise<User | null> { return null; }
