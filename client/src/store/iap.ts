import {
  fetchProducts, finishTransaction, getAvailablePurchases, initConnection,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase,
} from 'expo-iap';
import { economy } from '@/api/economy';
import type { User } from '@/api/types';

export const PRODUCT_IDS = ['diamonds_small', 'diamonds_medium', 'diamonds_large', 'coins_small', 'coins_large', 'no_ads'] as const;
// Google Play purchases exist only in the Android app (see iap.web.ts).
export const storeAvailable = true;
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
export async function buy(productId: string): Promise<{ user: User; granted: boolean }> {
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
  const { user, granted } = await economy.verifyPurchase(productId, tokenOf(purchase));
  await finishTransaction({ purchase, isConsumable: !NON_CONSUMABLE.has(productId) });
  return { user, granted };
}

// Recovers purchases left unfinished (verification failed / response lost / app killed) and restores
// "no ads" after reinstall. Each purchase is verified on the server (idempotent) before finishing it;
// failures are left for the next attempt. Returns the latest user, or null if nothing was processed.
export async function recoverPurchases(): Promise<User | null> {
  await ensureConnection();
  const owned = (await getAvailablePurchases()) ?? [];
  let latest: User | null = null;
  for (const purchase of owned) {
    if (!(PRODUCT_IDS as readonly string[]).includes(purchase.productId)) continue;
    try {
      const { user } = await economy.verifyPurchase(purchase.productId, tokenOf(purchase));
      await finishTransaction({ purchase, isConsumable: !NON_CONSUMABLE.has(purchase.productId) });
      latest = user;
    } catch {
      // keep it for the next launch / store visit
    }
  }
  return latest;
}

export const restore = recoverPurchases;
