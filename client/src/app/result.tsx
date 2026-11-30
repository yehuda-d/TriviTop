import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { GoldButton } from '@/components/GoldButton';
import { startFreeWithAd, startQuizAndGo } from '@/quiz/startQuiz';
import { AdCancelledError, showInterstitial } from '@/ads/ads';
import { quizStore } from '@/quiz/store';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';

export default function ResultScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const entry = quizStore.get(sessionId);
  const result = entry?.result;
  const [scales] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needAd, setNeedAd] = useState(false);

  useEffect(() => {
    if (!result) { router.replace('/'); return; }
    Animated.stagger(250, scales.map(v => Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 4 }))).start();
  }, [result, scales]);

  if (!entry || !result) return null;

  const startMaster = async () => {
    if (!result.levelId) return;
    setBusy(true);
    setError(null);
    try {
      if (result.interstitial) await showInterstitial();
      await startQuizAndGo({ mode: 'master', levelId: result.levelId }, true);
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setBusy(false);
    }
  };
  const headline = result.mode === 'master'
    ? (result.masterPassed ? strings.masterPassed : strings.masterFailed)
    : result.failed ? strings.levelFailed
      : result.mode === 'free' && result.newRecord ? strings.newRecord : null;
  const endless = result.mode === 'free';
  const canTryMaster = result.mode === 'path' && !result.failed && result.stars >= 1 && !!result.levelId;

  const again = async () => {
    setBusy(true);
    setError(null);
    try {
      if (needAd && entry.body.mode === 'free') {
        await startFreeWithAd(entry.body, true);
        return;
      }
      if (result.interstitial) await showInterstitial();
      await startQuizAndGo(entry.body, true);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'free_limit') {
        setNeedAd(true);
        setError(strings.freeGamesDone);
      } else if (!(e instanceof AdCancelledError)) {
        setError(e instanceof ApiError ? e.userMessage : strings.adFailed);
      }
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      {headline ? <Text style={styles.headline}>{headline}</Text> : null}
      {endless ? (
        <>
          <Text style={styles.streakBig}>{strings.bestStreakResult(result.bestStreak ?? 0)}</Text>
          <Text style={styles.xp}>{strings.bestLabel(result.topicBest ?? 0)}</Text>
        </>
      ) : null}
      {result.mode !== 'master' && !endless ? (
      <View style={styles.stars}>
        {scales.map((v, i) => (
          <Animated.Text key={i} style={[styles.star, i >= result.stars && styles.starEmpty, { transform: [{ scale: v }] }]}>★</Animated.Text>
        ))}
      </View>
      ) : null}
      <Text style={styles.score}>{`${result.correct}/${result.total}`}</Text>
      <Text style={styles.reward}>{`+${result.diamondsEarned} 💎`}</Text>
      <Text style={styles.xp}>{strings.points(result.xpEarned)}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        <GoldButton
          title={strings.continue}
          onPress={async () => { if (result.interstitial) await showInterstitial(); router.replace('/'); }}
        />
        {canTryMaster ? <GoldButton title={strings.masterTry} onPress={startMaster} disabled={busy} /> : null}
        <GoldButton variant="outline" title={needAd ? strings.watchToPlay : strings.playAgain} onPress={again} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  stars: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  star: { fontSize: 64, color: colors.goldBorder, textShadowColor: colors.goldDark, textShadowRadius: 18 },
  starEmpty: { color: 'rgba(255,255,255,0.15)', textShadowRadius: 0 },
  headline: { fontFamily: fonts.black, fontSize: 24, color: colors.goldLight, textAlign: 'center' },
  streakBig: { fontFamily: fonts.black, fontSize: 28, color: colors.goldLight, textAlign: 'center' },
  score: { fontFamily: fonts.black, fontSize: 44, color: colors.white },
  reward: { fontFamily: fonts.black, fontSize: 26, color: colors.goldLight },
  xp: { fontFamily: fonts.bold, fontSize: 18, color: colors.textMuted },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
});
