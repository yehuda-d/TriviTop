import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '@/api/client';
import type { DailyStatus } from '@/api/types';
import { ErrorRetry } from '@/components/ErrorRetry';
import { GoldButton } from '@/components/GoldButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { startQuizAndGo } from '@/quiz/startQuiz';
import { strings } from '@/strings/he';
import { colors, fonts, radius } from '@/theme';

// Daily challenge: 10 questions from every topic, once a day, prizes by score and a streak bonus.
export default function Daily() {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<DailyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.dailyStatus().then(setStatus).catch(e => setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric));
  }, []);
  useFocusEffect(load);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await startQuizAndGo({ mode: 'daily' });
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  if (error && !status) return <ErrorRetry message={error} onRetry={() => { setError(null); load(); }} />;
  if (!status) return <View style={styles.center}><ActivityIndicator color={colors.goldBorder} size="large" /></View>;

  const r = status.rewards;
  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <ScreenHeader title={strings.dailyChallengeTitle} />
      <Text style={styles.streak}>{strings.dailyStreak(status.streak)}</Text>
      <Text style={styles.intro}>{strings.dailyIntro(status.questions, status.pass)}</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{strings.dailyPrizes}</Text>
        <Text style={styles.line}>{strings.dailyPrizePerfect(status.questions, r.perfect.diamonds, r.perfect.coins, r.perfect.points ?? 0)}</Text>
        <Text style={styles.line}>{strings.dailyPrizePass(status.pass, r.pass.diamonds, r.pass.coins, r.pass.points ?? 0)}</Text>
        <Text style={styles.line}>{strings.dailyPrizeFail(status.pass, r.fail.points ?? 0)}</Text>
        {Object.entries(status.streakBonus).map(([days, b]) => (
          <Text key={days} style={styles.bonus}>{strings.dailyStreakBonus(days, b.diamonds, b.coins)}</Text>
        ))}
      </View>

      {status.played ? (
        <>
          {status.result ? <Text style={styles.today}>{strings.dailyTodayScore(status.result.correct, status.result.total)}</Text> : null}
          <Text style={styles.intro}>{strings.dailyComeBack}</Text>
        </>
      ) : (
        <GoldButton title={strings.dailyStart} onPress={start} disabled={busy} />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: 16, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  streak: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight, textAlign: 'center' },
  intro: { fontFamily: fonts.bold, fontSize: 16, color: colors.text, textAlign: 'center' },
  card: { gap: 8, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: 'rgba(251,191,36,0.35)', backgroundColor: 'rgba(30,58,138,0.45)' },
  cardTitle: { fontFamily: fonts.black, fontSize: 18, color: colors.goldLight },
  line: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  bonus: { fontFamily: fonts.bold, fontSize: 14, color: colors.goldLight },
  today: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, textAlign: 'center' },
  error: { fontFamily: fonts.bold, color: colors.error, textAlign: 'center' },
});
