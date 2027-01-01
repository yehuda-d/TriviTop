import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdCancelledError, adsAvailable, showRewarded } from '@/ads/ads';
import { ApiError } from '@/api/client';
import { economy, type WheelPrize, type WheelState } from '@/api/economy';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Wheel } from '@/components/Wheel';
import { retryUntilVerified } from '@/economy/retry';
import { showReward } from '@/components/RewardBurst';
import { buzz, playSfx } from '@/sound/sound';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';

const prizeText = (p: WheelPrize) =>
  p.type === 'diamonds' ? strings.prize.diamonds(p.amount ?? 0)
    : p.type === 'coins' ? strings.prize.coins(p.amount ?? 0)
    : p.type === 'hint' ? strings.prize.hint(p.amount ?? 1)
      : strings.prize.double_xp(p.minutes ?? 60);

export default function WheelScreen() {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<WheelState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [pending, setPending] = useState<WheelPrize | null>(null);
  const [won, setWon] = useState<WheelPrize | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchState = useCallback(() => {
    economy.getWheel().then(setState).catch(e => setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  }, []);
  useEffect(() => { fetchState(); }, [fetchState]);

  const spin = async (payWith: 'free' | 'ad') => {
    setBusy(true);
    setError(null);
    setWon(null);
    try {
      const rewardId = payWith === 'ad' ? await showRewarded('wheel') : undefined;
      const res = await retryUntilVerified(() => economy.spin(payWith, rewardId));
      setPending(res.prize);
      setTarget(res.index);
    } catch (e) {
      setBusy(false);
      fetchState();
      if (e instanceof AdCancelledError) return;
      setError(e instanceof ApiError ? e.userMessage : strings.adFailed);
    }
  };

  const onDone = useCallback(() => {
    setWon(pending);
    if (pending?.type === 'diamonds' || pending?.type === 'coins') showReward(pending.type, pending.amount ?? 0);
    else if (pending) { playSfx('achievement'); buzz('success'); }
    setBusy(false);
    setTarget(null);
    fetchState();
  }, [pending, fetchState]);

  if (error && !state) return <ErrorRetry message={error} onRetry={() => { setError(null); fetchState(); }} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={strings.wheel} />
      <View style={styles.center}>
        {state ? <Wheel prizes={state.prizes} targetIndex={target} onDone={onDone} /> : null}
        {won ? <Text style={styles.won}>{prizeText(won)}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {state ? (
        <View style={styles.buttons}>
          {state.freeAvailable ? (
            <GoldButton title={strings.spinFree} onPress={() => spin('free')} disabled={busy} />
          ) : state.extraSpinsLeft > 0 && adsAvailable ? (
            <GoldButton title={strings.spinAd(state.extraSpinsLeft)} onPress={() => spin('ad')} disabled={busy} />
          ) : (
            <Text style={styles.none}>{strings.noSpins}</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  won: { fontFamily: fonts.black, fontSize: 28, color: colors.goldLight, textAlign: 'center' },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
  none: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted, textAlign: 'center' },
  buttons: { gap: 10 },
});
