import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdCancelledError, adsAvailable, showRewarded } from '@/ads/ads';
import { ApiError, api } from '@/api/client';
import { economy, type StoreProduct } from '@/api/economy';
import type { User } from '@/api/types';
import { CoinsPanel } from '@/components/CoinsPanel';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { retryUntilVerified } from '@/economy/retry';
import { showReward, useRewardTarget } from '@/components/RewardBurst';
import { buy, getStoreItems, recoverPurchases, storeAvailable } from '@/store/iap';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

const REWARDED_DIAMONDS = 15;
const PACKS = ['diamonds_small', 'diamonds_medium', 'diamonds_large'];
const COIN_PACKS = ['coins_small', 'coins_large'];
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.trivitop.app';

export default function Store() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<User | null>(null);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [prices, setPrices] = useState<Record<string, string> | null>(null);
  const [storeDown, setStoreDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const diamondsRef = useRef<ComponentRef<typeof View>>(null);
  const coinsRef = useRef<ComponentRef<typeof View>>(null);
  useRewardTarget('diamonds', diamondsRef);
  useRewardTarget('coins', coinsRef);
  // Fly whatever was added into the balance at the top.
  const celebrate = (before: User | null, after: User) => {
    if (!before) return;
    showReward('diamonds', after.diamonds - before.diamonds);
    showReward('coins', (after.coins ?? 0) - (before.coins ?? 0));
  };

  useEffect(() => {
    api.getMe().then(setMe).catch(() => {});
    if (!storeAvailable) return;
    economy.getProducts().then(setProducts).catch(() => {});
    recoverPurchases().then((u) => { if (u) setMe(u); }).catch(() => {});
    getStoreItems()
      .then((items) => {
        if (!items.length) throw new Error('no products');
        setPrices(Object.fromEntries(items.map(i => [i.productId, i.price])));
      })
      .catch(() => setStoreDown(true));
  }, []);

  const purchase = async (productId: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const before = me;
      const { user, granted } = await buy(productId);
      setMe(user);
      if (granted) {
        setMessage({ ok: true, text: strings.purchased });
        celebrate(before, user);
      }
    } catch (e) {
      if (e instanceof ApiError) setMessage({ ok: false, text: e.userMessage });
    } finally {
      setBusy(false);
    }
  };

  const watchForDiamonds = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const before = me;
      const rewardId = await showRewarded('diamonds');
      const { user } = await retryUntilVerified(() => economy.rewardDiamonds(rewardId));
      setMe(user);
      celebrate(before, user);
    } catch (e) {
      if (!(e instanceof AdCancelledError)) setMessage({ ok: false, text: e instanceof ApiError ? e.userMessage : strings.adFailed });
    } finally {
      setBusy(false);
    }
  };

  const diamondsOf = (id: string) => products.find(p => p.productId === id)?.diamonds ?? 0;
  const coinsOf = (id: string) => products.find(p => p.productId === id)?.coins ?? 0;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={strings.storeTitle} />
      {me ? (
        <View style={styles.balanceRow}>
          <View ref={diamondsRef} collapsable={false}><Text style={styles.balance}>{`💎 ${me.diamonds}`}</Text></View>
          <View ref={coinsRef} collapsable={false}><Text style={styles.balance}>{`🪙 ${me.coins ?? 0}`}</Text></View>
        </View>
      ) : null}

      <Text style={styles.section}>{strings.diamondsSection}</Text>
      {adsAvailable ? <GoldButton title={strings.watchForDiamonds(REWARDED_DIAMONDS)} onPress={watchForDiamonds} disabled={busy} /> : null}

      {!storeAvailable ? (
        <View style={styles.card}>
          <Text style={styles.desc}>{strings.storeWebOnly}</Text>
          <GoldButton variant="outline" title={strings.getOnGooglePlay} onPress={() => Linking.openURL(PLAY_URL)} />
        </View>
      ) : storeDown ? <Text style={styles.soon}>{strings.storeSoon}</Text> : !prices ? <ActivityIndicator color={colors.goldBorder} /> : (
        PACKS.map((id, i) => (
          <View key={id} style={[styles.card, i === PACKS.length - 1 && styles.best]}>
            {i === PACKS.length - 1 ? <Text style={styles.badge}>{strings.bestValue}</Text> : null}
            <Text style={styles.amount}>{strings.diamondsPack(diamondsOf(id))}</Text>
            <GoldButton title={prices[id] ?? '—'} onPress={() => purchase(id)} disabled={busy || !prices[id]} />
          </View>
        ))
      )}

      {/* Coins: the free ways (daily refill, a video, converting diamonds) work even when Play billing is down. */}
      <Text style={styles.section}>{strings.coinsSection}</Text>
      <CoinsPanel onUser={setMe} />
      {prices ? COIN_PACKS.map((id, i) => (
        <View key={id} style={[styles.card, i === COIN_PACKS.length - 1 && styles.best]}>
          {i === COIN_PACKS.length - 1 ? <Text style={styles.badge}>{strings.bestValue}</Text> : null}
          <Text style={styles.amount}>{strings.coinsPack(coinsOf(id))}</Text>
          <GoldButton title={prices[id] ?? '—'} onPress={() => purchase(id)} disabled={busy || !prices[id]} />
        </View>
      )) : null}

      {prices && !me?.noAds ? (
        <View style={styles.card}>
          <Text style={styles.amount}>{`🚫 ${strings.noAdsTitle}`}</Text>
          <Text style={styles.desc}>{strings.noAdsBody}</Text>
          <GoldButton title={prices.no_ads ?? '—'} onPress={() => purchase('no_ads')} disabled={busy || !prices.no_ads} />
        </View>
      ) : null}
      {message ? <Text style={[styles.message, { color: message.ok ? colors.success : colors.error }]}>{message.text}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 14 },
  balanceRow: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  balance: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight, textAlign: 'center' },
  soon: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted, textAlign: 'center', marginTop: 12 },
  card: {
    gap: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: 'rgba(251,191,36,0.35)',
    backgroundColor: 'rgba(30,58,138,0.45)',
  },
  best: { borderColor: colors.goldLight, borderWidth: 2 },
  badge: { alignSelf: 'center', fontFamily: fonts.black, fontSize: 13, color: colors.navy, backgroundColor: colors.goldLight, paddingHorizontal: 10, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  section: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, marginTop: 8 },
  amount: { fontFamily: fonts.black, fontSize: 24, color: colors.goldLight, textAlign: 'center' },
  desc: { fontFamily: fonts.regular, fontSize: 14, color: colors.text, textAlign: 'center' },
  message: { fontFamily: fonts.bold, textAlign: 'center' },
});
