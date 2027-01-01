export type PaywallOption = 'ad' | 'store';

// Which ways out the "not enough diamonds" modal offers. On web there are neither ads nor a store,
// so the modal only explains how to earn diamonds by playing.
export function paywallOptions(adsAvailable: boolean, storeAvailable: boolean): PaywallOption[] {
  const options: PaywallOption[] = [];
  if (adsAvailable) options.push('ad');
  if (storeAvailable) options.push('store');
  return options;
}
