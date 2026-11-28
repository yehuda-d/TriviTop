import {
  fetchProducts, finishTransaction, getAvailablePurchases, initConnection,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase,
} from 'expo-iap';
import { economy } from '@/api/economy';
import type { User } from '@/api/types';

export const PRODUCT_IDS = ['diamonds_small', 'diamonds_medium', 'diamonds_large', 'no_ads'] as const;
const NON_CONSUMABLE = new Set(['no_ads']);

let connected: Promise<unknown> | null = null;
const ensureConnection = () => (connected ??= initConnection());

const tokenOf = (p: Purchase) => (p as { purchaseToken?: string | null }).purchaseToken ?? '';

export async function getStoreItems(): Promise<{ productId: string; price: string }[]> {
  await ensureConnection();
  const products = (await fetchProducts({ skus: [...PRODUCT_IDS], type: 'in-app' })) ?? [];
  return (products as { id: string; displayPrice: string }[]).map(p => ({ productId: p.id, price: p.displayPrice }));
}

// Purchase → server verification → finishTransaction. If verification fails the transaction is left
// unfinished, so Google Play refunds it automatically when it is never acknowledged.
export async function buy(productId: string): Promise<User> {
  await ensureConnection();
  const purchase = await new Promise<Purchase>((resolve, reject) => {
    const ok = purchaseUpdatedListener((p) => {
      if (p.productId !== productId) return;
      ok.remove(); err.remove();
      resolve(p);
    });
    const err = purchaseErrorListener((e) => { ok.remove(); err.remove(); reject(e); });
    requestPurchase({ request: { google: { skus: [productId] } }, type: 'in-app' }).catch((e) => {
      ok.remove(); err.remove(); reject(e);
    });
  });
  const { user } = await economy.verifyPurchase(productId, tokenOf(purchase));
  await finishTransaction({ purchase, isConsumable: !NON_CONSUMABLE.has(productId) });
  return user;
}

// Restores "no ads" after reinstalling / on a new guest account.
export async function restore(): Promise<User | null> {
  await ensureConnection();
  const owned = (await getAvailablePurchases()) ?? [];
  const noAds = owned.find(p => p.productId === 'no_ads');
  if (!noAds) return null;
  const { user } = await economy.verifyPurchase('no_ads', tokenOf(noAds));
  return user;
}
