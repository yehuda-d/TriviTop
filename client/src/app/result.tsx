import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { GoldButton } from '@/components/GoldButton';
import { startFreeWithAd, startQuizAndGo } from '@/quiz/startQuiz';
import { AdCancelledError, adsAvailable, showInterstitial } from '@/ads/ads';
import { quizStore } from '@/quiz/store';
import { outcomeCue, rewardCue } from '@/sound/cues';
import { maybeAskForReview } from '@/review';
import { askNotificationsOnce } from '@/notifications';
import { shareView } from '@/share';
import { useWorldGradient } from '@/worldTheme';
import { strings } from '@/strings/he';
import { colors, fonts } from '@/theme';
import { requestSignInNudge } from '@/web/nudges';

export default function ResultScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const entry = quizStore.get(sessionId);
  const result = entry?.result;
  const [scales] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needAd, setNeedAd] = useState(false);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const gradient = useWorldGradient();

  useEffect(() => {
    if (!result) { router.replace('/'); return; }
    Animated.stagger(250, scales.map(v => Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 4 }))).start();
    const won = result.mode === 'master' ? !!result.masterPassed
      : result.mode === 'daily' ? result.daily?.tier !== 'fail'
        : result.mode === 'free' ? !!result.newRecord
          : !result.failed && result.stars >= 1;
    if (won || result.mode !== 'free') outcomeCue(won);
    // Prizes clink after the fanfare (free mode already clinked on each streak reward).
    const prize = result.diamondsEarned + (result.daily?.coinsEarned ?? 0);
    if (result.mode !== 'free' && prize > 0) rewardCue(won ? 1300 : 600);
    // A good moment to ask for a store rating (only after two weeks of play, see review.ts).
    if (won) maybeAskForReview();
    // After the first finished game the player knows the app: a fair moment to ask for notifications.
    else askNotificationsOnce();
    // On web, after a game is a good moment to suggest signing in (no-op in the app).
    requestSignInNudge('result');
  }, [result, scales]);

  if (!entry || !result) return null;

  // Starts another path quiz (the master of this level, or the next level) in place of this screen.
  const startLevel = async (body: { mode: 'path' | 'master'; levelId: number }) => {
    setBusy(true);
    setError(null);
    try {
      if (result.interstitial) await showInterstitial();
      await startQuizAndGo(body, true);
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setBusy(false);
    }
  };
  const startMaster = () => { if (result.levelId) void startLevel({ mode: 'master', levelId: result.levelId }); };
  const nextLevelId = result.nextLevelId;
  const startNext = () => { if (nextLevelId) void startLevel({ mode: 'path', levelId: nextLevelId }); };
  const daily = result.mode === 'daily' ? result.daily : undefined;
  const headline = daily ? strings.dailyHeadline[daily.tier] : result.mode === 'master'
    ? (result.masterPassed ? strings.masterPassed : strings.masterFailed)
    : result.failed ? strings.levelFailed
      : result.mode === 'free' && result.newRecord ? strings.newRecord : null;
  const endless = result.mode === 'free';
  const toPath = result.mode === 'path' || result.mode === 'master';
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
        setError(adsAvailable ? strings.freeGamesDone : strings.freeGamesDoneWeb);
      } else if (!(e instanceof AdCancelledError)) {
        setError(e instanceof ApiError ? e.userMessage : strings.adFailed);
      }
      setBusy(false);
    }
  };

  const shareText = `${headline ?? ''} ${result.correct}/${result.total}`.trim();

  return (
    <View style={styles.screen}>
      <View ref={cardRef} collapsable={false} style={styles.card}>
      <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />
      {headline ? <Text style={styles.headline}>{headline}</Text> : null}
      {endless ? (
        <>
          <Text style={styles.streakBig}>{strings.bestStreakResult(result.bestStreak ?? 0)}</Text>
          <Text style={styles.xp}>{strings.bestLabel(result.topicBest ?? 0)}</Text>
        </>
      ) : null}
      {daily && daily.streak > 0 ? <Text style={styles.xp}>{strings.dailyStreak(daily.streak)}</Text> : null}
      {result.mode !== 'master' && result.mode !== 'daily' && !endless ? (
      <View style={styles.stars}>
        {scales.map((v, i) => (
          <Animated.Text key={i} style={[styles.star, i >= result.stars && styles.starEmpty, { transform: [{ scale: v }] }]}>★</Animated.Text>
        ))}
      </View>
      ) : null}
      <Text style={styles.score}>{`${result.correct}/${result.total}`}</Text>
      <Text style={styles.reward}>{`+${result.diamondsEarned} 💎`}</Text>
      {daily && daily.coinsEarned > 0 ? <Text style={styles.reward}>{strings.coinsEarned(daily.coinsEarned)}</Text> : null}
      {daily?.bonus ? <Text style={styles.xp}>{strings.dailyBonusWon(daily.bonus.diamonds, daily.bonus.coins)}</Text> : null}
      <Text style={styles.xp}>{strings.points(result.xpEarned)}</Text>
      <Text style={styles.brand}>{`👑 ${strings.appName}`}</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        <GoldButton variant="outline" title={strings.shareResult} onPress={() => shareView(cardRef, shareText)} />
        {toPath && nextLevelId ? <GoldButton title={strings.nextLevel} onPress={startNext} disabled={busy} /> : null}
        <GoldButton
          title={toPath ? strings.toPath : strings.toHome}
          onPress={async () => { if (result.interstitial) await showInterstitial(); router.dismissTo(toPath ? '/path' : '/'); }}
        />
        {canTryMaster ? <GoldButton title={strings.masterTry} onPress={startMaster} disabled={busy} /> : null}
        {/* The daily challenge is once a day, so there is no "play again". */}
        {!daily && (adsAvailable || !needAd) ? <GoldButton variant="outline" title={needAd ? strings.watchToPlay : strings.playAgain} onPress={again} disabled={busy} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  card: { alignSelf: 'stretch', alignItems: 'center', gap: 12, paddingVertical: 20, paddingHorizontal: 12, borderRadius: 24, overflow: 'hidden' },
  brand: { fontFamily: fonts.black, fontSize: 16, color: colors.goldBorder, marginTop: 4 },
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
