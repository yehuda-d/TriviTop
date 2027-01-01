import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { economy, type CoinState } from '@/api/economy';
import type { User } from '@/api/types';
import { AdCancelledError, adsAvailable, showRewarded } from '@/ads/ads';
import { retryUntilVerified } from '@/economy/retry';
import { GoldButton } from '@/components/GoldButton';
import { showReward, useRewardTarget } from '@/components/RewardBurst';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

// Balance and every way to get more duel coins: daily refill, a video, or converting diamonds.
export function CoinsPanel({ onUser }: { onUser?: (u: User) => void }) {
  const [state, setState] = useState<CoinState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  useRewardTarget('coins', titleRef);

  const apply = useCallback((s: CoinState) => { setState(s); onUser?.(s.user); }, [onUser]);
  useEffect(() => { economy.getCoins().then(apply).catch(() => {}); }, [apply]);

  const run = async (fn: () => Promise<CoinState>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await fn();
      showReward('coins', (next.user.coins ?? 0) - (state?.user.coins ?? 0));
      apply(next);
    } catch (e) {
      if (!(e instanceof AdCancelledError)) setError(e instanceof ApiError ? e.userMessage : strings.adFailed);
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <View style={styles.card}>
      <View ref={titleRef} collapsable={false}><Text style={styles.title}>{`${strings.coinsTitle}: 🪙 ${state.user.coins ?? 0}`}</Text></View>
      {state.refill.available ? (
        <GoldButton title={strings.coinsRefill(state.refill.to)} onPress={() => run(economy.refillCoins)} disabled={busy} />
      ) : null}
      {state.ads.left > 0 && adsAvailable ? (
        <GoldButton
          variant="outline"
          title={strings.coinsAd(state.ads.coins, state.ads.left)}
          disabled={busy}
          onPress={() => run(async () => {
            const rewardId = await showRewarded('coins');
            return retryUntilVerified(() => economy.coinsAd(rewardId));
          })}
        />
      ) : null}
      <GoldButton
        variant="outline"
        title={strings.coinsConvert(state.convert.diamonds, state.convert.coins)}
        disabled={busy || state.user.diamonds < state.convert.diamonds}
        onPress={() => run(economy.convertCoins)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(251,191,36,0.3)',
    backgroundColor: 'rgba(30,58,138,0.35)',
  },
  title: { fontFamily: fonts.black, fontSize: 17, color: colors.goldLight, textAlign: 'center' },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
